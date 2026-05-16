import { reddit, redis } from '@devvit/web/server';

export const createPost = async () => {
  const post = await reddit.submitCustomPost({
    title: '🤖 Mod Copilot — AI Moderation Dashboard',
  });
  // Remember the dashboard post ID so we can navigate back to it
  await redis.set('dashboard-post-id', post.id);
  return post;
};
