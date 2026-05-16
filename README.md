# Mod Copilot AI

AI-powered moderation dashboard for Reddit, built on Devvit.

Every new post is automatically analyzed against subreddit rules using OpenAI GPT-4o-mini. Violations are scored by confidence, classified by tone, and surfaced in a real-time moderator dashboard — where mods can approve, flag, or remove with one tap.

## Features

- Auto-analysis on every new post via `onPostSubmit` trigger
- Confidence score (0–100%) with color-coded bar
- Tone classification: threatening, hateful, deceptive, spam, angry, invasive, clean
- One-tap mod actions: approve / flag / remove
- Configurable auto-flag threshold
- Persistent flagged post queue (Redis sorted sets, 7-day TTL)

## Tech Stack

- [Devvit](https://developers.reddit.com/) — Reddit's developer platform
- [React](https://react.dev/) + [Tailwind CSS](https://tailwindcss.com/) — Moderator dashboard UI
- [Hono](https://hono.dev/) — Server-side API routes
- [OpenAI GPT-4o-mini](https://platform.openai.com/) — AI analysis engine
- [TypeScript](https://www.typescriptlang.org/) — Type safety

## Setup

1. Install the app on your subreddit
2. Go to subreddit menu → **Setup Mod Copilot API Key**
3. Enter your OpenAI API key (get one at platform.openai.com/api-keys)
4. Open the Mod Copilot dashboard from the subreddit menu

## Commands

- `npm run build` — Build client and server
- `devvit playtest <subreddit>` — Live development on Reddit
- `devvit upload` — Upload to Reddit production
