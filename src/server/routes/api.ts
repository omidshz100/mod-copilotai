import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  InitResponse,
  AnalyzeRequest,
  AnalyzeResponse,
  ActionRequest,
  ActionResponse,
  ErrorResponse,
  PostSummary,
  SaveKeyRequest,
  SaveKeyResponse,
  SaveAnalysisRequest,
  SaveAnalysisResponse,
} from '../../shared/api';
import { analyzePost } from '../lib/claude';

export const api = new Hono();

const TTL_7D = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
const TTL_6H = () => new Date(Date.now() + 6 * 60 * 60 * 1000);

api.get('/init', async (c) => {
  const { postId, subredditName } = context;
  if (!postId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId missing from context' }, 400);
  }

  try {
    const [username, flaggedEntries, apiKeyRaw] = await Promise.all([
      reddit.getCurrentUsername(),
      // zRange with reverse:true gives highest scores (most recent) first
      redis.zRange('flagged-posts', 0, 19, { by: 'rank', reverse: true }),
      redis.get('ai-api-key'),
    ]);

    const recentFlags: PostSummary[] = [];
    for (const entry of flaggedEntries ?? []) {
      const id = typeof entry === 'string' ? entry : (entry as { member: string }).member;
      try {
        const post = await reddit.getPostById(id as `t3_${string}`);
        const analysisRaw = await redis.get(`analysis:${id}`);
        recentFlags.push({
          id: post.id,
          title: post.title,
          author: post.authorName,
          body: post.body ?? '',
          url: post.url,
          permalink: post.permalink,
          subredditName: post.subredditName,
          createdAt: new Date(post.createdAt).toISOString(),
          analysis: analysisRaw ? JSON.parse(analysisRaw) : null,
        });
      } catch {
        // post may be deleted — skip silently
      }
    }

    return c.json<InitResponse>({
      type: 'init',
      postId,
      subredditName: subredditName ?? '',
      username: username ?? 'anonymous',
      recentFlags,
      hasApiKey: !!apiKeyRaw,
      apiKey: apiKeyRaw ?? undefined,
    });
  } catch (error) {
    console.error('Init error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: String(error) }, 400);
  }
});

api.get('/rules', async (c) => {
  const subreddit = c.req.query('subreddit') ?? context.subredditName ?? '';
  if (!subreddit) return c.json({ rules: '' });
  const cacheKey = `rules:${subreddit}`;
  const cached = await redis.get(cacheKey);
  if (cached) return c.json({ rules: cached });
  try {
    const fetchedRules = await reddit.getRules(subreddit);
    const text = fetchedRules.map((r, i) => `${i + 1}. ${r.shortName}: ${r.description}`).join('\n');
    await redis.set(cacheKey, text, { expiration: TTL_6H() });
    return c.json({ rules: text });
  } catch {
    return c.json({ rules: '' });
  }
});

api.post('/analyze', async (c) => {
  const body = await c.req.json<AnalyzeRequest>();
  const { postId } = body;
  if (!postId) return c.json<ErrorResponse>({ status: 'error', message: 'postId required' }, 400);

  const apiKey = await redis.get('ai-api-key');
  if (!apiKey) {
    return c.json<ErrorResponse>({ status: 'error', message: 'No API key set. Use "Setup Mod Copilot API Key" from the subreddit menu.' }, 400);
  }

  try {
    const post = await reddit.getPostById(postId as `t3_${string}`);
    const cacheKey = `rules:${post.subredditName}`;
    let rules = await redis.get(cacheKey);
    if (!rules) {
      const fetchedRules = await reddit.getRules(post.subredditName);
      rules = fetchedRules.map((r, i) => `${i + 1}. ${r.shortName}: ${r.description}`).join('\n');
      await redis.set(cacheKey, rules, { expiration: TTL_6H() });
    }

    const analysis = await analyzePost(
      { id: post.id, title: post.title, body: post.body ?? '', author: post.authorName, subredditName: post.subredditName },
      rules,
      apiKey
    );

    await redis.set(`analysis:${postId}`, JSON.stringify(analysis), { expiration: TTL_7D() });

    return c.json<AnalyzeResponse>({ type: 'analyzed', postId, analysis });
  } catch (error) {
    console.error('Analyze error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: String(error) }, 400);
  }
});

api.post('/save-key', async (c) => {
  const { apiKey, threshold } = await c.req.json<SaveKeyRequest>();
  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key || !key.startsWith('sk-')) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid key — OpenAI keys start with sk-' }, 400);
  }
  await redis.set('ai-api-key', key);
  const thresh = parseInt(threshold ?? '80', 10);
  if (!isNaN(thresh) && thresh >= 0 && thresh <= 100) {
    await redis.set('confidence-threshold', String(thresh));
  }
  return c.json<SaveKeyResponse>({ type: 'key-saved' });
});

api.post('/save-analysis', async (c) => {
  const { postId, analysis } = await c.req.json<SaveAnalysisRequest>();
  if (!postId || !analysis) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId and analysis required' }, 400);
  }
  await redis.set(`analysis:${postId}`, JSON.stringify(analysis), { expiration: TTL_7D() });
  const threshRaw = await redis.get('confidence-threshold');
  const threshold = threshRaw ? parseInt(threshRaw, 10) : 80;
  if (analysis.violation && analysis.confidence >= threshold) {
    await redis.zAdd('flagged-posts', { score: Date.now(), member: postId });
    await redis.zRemRangeByRank('flagged-posts', 0, -51);
  }
  return c.json<SaveAnalysisResponse>({ type: 'analysis-saved' });
});

api.post('/action', async (c) => {
  const { postId, action } = await c.req.json<ActionRequest>();
  if (!postId || !action) {
    return c.json<ErrorResponse>({ status: 'error', message: 'postId and action required' }, 400);
  }

  try {
    const tid = postId as `t3_${string}`;
    if (action === 'approve') {
      await reddit.approve(tid);
    } else if (action === 'remove') {
      await reddit.remove(tid, false);
    } else if (action === 'flag') {
      await reddit.filter(tid, 'Flagged via Mod Copilot for review', true);
    }

    await redis.zRem('flagged-posts', [postId]);

    return c.json<ActionResponse>({ type: 'action-done', postId, action });
  } catch (error) {
    console.error('Action error:', error);
    return c.json<ErrorResponse>({ status: 'error', message: String(error) }, 400);
  }
});
