import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { InitResponse } from '../shared/api';

const Splash = () => {
  const [flagCount, setFlagCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/init')
      .then((r) => r.json())
      .then((data: InitResponse) => {
        setFlagCount(data.recentFlags.length);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const hasFlagged = !loading && flagCount !== null && flagCount > 0;

  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-5 bg-gray-950 text-white px-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <span className="text-4xl">🤖</span>
        <div>
          <h1 className="text-xl font-bold text-orange-400 leading-tight">Mod Copilot</h1>
          <p className="text-xs text-gray-400">AI-powered moderation for r/{context.subredditName}</p>
        </div>
      </div>

      {/* Status badge */}
      {loading ? (
        <div className="flex items-center gap-2 bg-gray-800 rounded-full px-4 py-2">
          <div className="w-3 h-3 rounded-full bg-gray-500 animate-pulse" />
          <span className="text-sm text-gray-400">Loading…</span>
        </div>
      ) : hasFlagged ? (
        <div className="flex items-center gap-2 bg-red-900/40 border border-red-500/40 rounded-full px-4 py-2">
          <div className="w-3 h-3 rounded-full bg-red-400 animate-pulse" />
          <span className="text-sm text-red-300 font-medium">{flagCount} post{flagCount !== 1 ? 's' : ''} need review</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 bg-green-900/30 border border-green-500/30 rounded-full px-4 py-2">
          <div className="w-3 h-3 rounded-full bg-green-400" />
          <span className="text-sm text-green-300 font-medium">Queue is clear</span>
        </div>
      )}

      {/* Open button */}
      <button
        className="bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white font-semibold px-6 py-3 rounded-xl transition-colors"
        onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
      >
        Open Dashboard
      </button>

      <p className="text-xs text-gray-600">Powered by Claude AI · Mod Copilot</p>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
