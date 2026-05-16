import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { redis } from '@devvit/web/server';

type ApiKeyFormValues = {
  apiKey?: string;
  threshold?: string;
};

export const forms = new Hono();

forms.post('/api-key-submit', async (c) => {
  const { apiKey, threshold } = await c.req.json<ApiKeyFormValues>();

  const key = typeof apiKey === 'string' ? apiKey.trim() : '';
  if (!key || !key.startsWith('sk-')) {
    return c.json<UiResponse>(
      { showToast: '❌ Invalid key — OpenAI keys start with sk-' },
      200
    );
  }

  await redis.set('ai-api-key', key);

  const thresh = parseInt(threshold ?? '80', 10);
  if (!isNaN(thresh) && thresh >= 0 && thresh <= 100) {
    await redis.set('confidence-threshold', String(thresh));
  }

  return c.json<UiResponse>(
    { showToast: '✅ API key saved! Mod Copilot is ready.' },
    200
  );
});
