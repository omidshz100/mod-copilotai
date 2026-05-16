import { Hono } from 'hono';
import type { OnAppInstallRequest, OnPostSubmitRequest, TriggerResponse } from '@devvit/web/shared';
import { reddit, redis } from '@devvit/web/server';
import { createPost } from '../core/post';
import { analyzePost } from '../lib/claude';

export const triggers = new Hono();

const TTL_7D = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
const TTL_6H = () => new Date(Date.now() + 6 * 60 * 60 * 1000);

triggers.post('/on-app-install', async (c) => {
  try {
    const post = await createPost();
    const input = await c.req.json<OnAppInstallRequest>();
    return c.json<TriggerResponse>(
      { status: 'success', message: `Dashboard post created: ${post.id} (trigger: ${input.type})` },
      200
    );
  } catch (error) {
    console.error('Error creating dashboard post:', error);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create dashboard post' }, 400);
  }
});

triggers.post('/on-post-submit', async (c) => {
  try {
    const input = await c.req.json<OnPostSubmitRequest>();
    const postId = input.post?.id as `t3_${string}` | undefined;
    if (!postId) return c.json<TriggerResponse>({ status: 'error', message: 'No postId in event' }, 400);

    const apiKey = await redis.get('ai-api-key');
    if (!apiKey) {
      // No key yet — still queue the post for manual review
      await redis.zAdd('flagged-posts', { score: Date.now(), member: postId });
      await redis.zRemRangeByRank('flagged-posts', 0, -51);
      return c.json<TriggerResponse>({ status: 'success', message: 'Queued for review (no API key set)' }, 200);
    }

    const post = await reddit.getPostById(postId);
    const rules = await getCachedRules(post.subredditName);

    const analysis = await analyzePost(
      { id: post.id, title: post.title, body: post.body ?? '', author: post.authorName, subredditName: post.subredditName },
      rules,
      apiKey
    );

    await redis.set(`analysis:${postId}`, JSON.stringify(analysis), { expiration: TTL_7D() });

    const threshRaw = await redis.get('confidence-threshold');
    const threshold = threshRaw ? parseInt(threshRaw, 10) : 80;
    if (analysis.violation && analysis.confidence >= threshold) {
      await redis.zAdd('flagged-posts', { score: Date.now(), member: postId });
      await redis.zRemRangeByRank('flagged-posts', 0, -51);
      await reddit.filter(postId, `[Mod Copilot] Rule ${analysis.ruleNumber ?? '?'} — ${analysis.reason}`, true);
    }

    return c.json<TriggerResponse>({ status: 'success', message: `Analyzed post ${postId}` }, 200);
  } catch (error) {
    console.error('Error analyzing post:', error);
    return c.json<TriggerResponse>({ status: 'error', message: String(error) }, 400);
  }
});

async function getCachedRules(subredditName: string): Promise<string> {
  const cacheKey = `rules:${subredditName}`;
  const cached = await redis.get(cacheKey);
  if (cached) return cached;
  try {
    const rules = await reddit.getRules(subredditName);
    const text = rules.map((r, i) => `${i + 1}. ${r.shortName}: ${r.description}`).join('\n');
    await redis.set(cacheKey, text, { expiration: TTL_6H() });
    return text;
  } catch {
    return 'No rules available — use general Reddit content policy.';
  }
}
