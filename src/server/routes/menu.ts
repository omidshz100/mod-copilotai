import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, reddit, redis } from '@devvit/web/server';
import { createPost } from '../core/post';

export const menu = new Hono();

const TTL_7D = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
const TTL_6H = () => new Date(Date.now() + 6 * 60 * 60 * 1000);

// Helper to read API key from Redis (set via the setup form)
async function getApiKey(): Promise<string | null> {
  return (await redis.get('ai-api-key')) ?? null;
}

menu.post('/open-dashboard', async (c) => {
  try {
    const dashboardId = await redis.get('dashboard-post-id');
    if (dashboardId) {
      return c.json<UiResponse>(
        { navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${dashboardId}` },
        200
      );
    }
    const post = await createPost();
    return c.json<UiResponse>(
      { navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}` },
      200
    );
  } catch (error) {
    console.error('Error opening dashboard:', error);
    return c.json<UiResponse>({ showToast: '❌ Failed to open dashboard' }, 400);
  }
});

menu.post('/analyze-post', async (c) => {
  const postId = context.postId;
  if (!postId) return c.json<UiResponse>({ showToast: '❌ No post context found' }, 400);

  try {
    // Queue the post for review in the dashboard
    await redis.zAdd('flagged-posts', { score: Date.now(), member: postId });
    await redis.zRemRangeByRank('flagged-posts', 0, -51);

    const dashboardId = await redis.get('dashboard-post-id');
    if (dashboardId) {
      return c.json<UiResponse>(
        { navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${dashboardId}` },
        200
      );
    }
    return c.json<UiResponse>({ showToast: '✅ Post queued — open Mod Copilot dashboard to analyze' }, 200);
  } catch (error) {
    console.error('Error queuing post:', error);
    return c.json<UiResponse>({ showToast: '❌ Failed to queue post' }, 400);
  }
});

menu.post('/setup-key', async (c) => {
  const currentKey = await getApiKey();
  return c.json<UiResponse>({
    showForm: {
      name: 'apiKeyForm',
      form: {
        title: '🔑 Mod Copilot Setup',
        description: 'Enter your Claude API key to enable AI moderation. Get yours free at console.anthropic.com',
        acceptLabel: 'Save',
        fields: [
          {
            type: 'string',
            name: 'apiKey',
            label: 'Claude API Key',
            helpText: 'Starts with sk-ant-api03-...',
            required: true,
            defaultValue: currentKey ? '(already set — paste new key to replace)' : '',
          },
          {
            type: 'string',
            name: 'threshold',
            label: 'Auto-flag threshold (0-100)',
            helpText: 'Posts with AI confidence above this score are flagged automatically. Default: 80',
            defaultValue: (await redis.get('confidence-threshold')) ?? '80',
          },
        ],
      },
    },
  }, 200);
});
