import './index.css';

import { StrictMode, useEffect, useState, useCallback, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { navigateTo } from '@devvit/web/client';
import type { InitResponse, PostSummary, ModAction, PostFlavor } from '../shared/api';

// ─── Flavor badge ─────────────────────────────────────────────────────────────
const flavorConfig: Record<PostFlavor, { label: string; className: string }> = {
  threatening: { label: '⚠️ Threatening',  className: 'bg-red-900/50 text-red-300 border-red-500/40' },
  hateful:     { label: '🚫 Hateful',       className: 'bg-red-900/50 text-red-300 border-red-500/40' },
  deceptive:   { label: '🎭 Deceptive',     className: 'bg-orange-900/50 text-orange-300 border-orange-500/40' },
  spam:        { label: '📢 Spam',          className: 'bg-orange-900/50 text-orange-300 border-orange-500/40' },
  angry:       { label: '😡 Angry',         className: 'bg-yellow-900/50 text-yellow-300 border-yellow-500/40' },
  invasive:    { label: '🔍 Invasive',      className: 'bg-purple-900/50 text-purple-300 border-purple-500/40' },
  clean:       { label: '✅ Clean',         className: 'bg-green-900/40 text-green-300 border-green-500/30' },
};

const FlavorBadge = ({ flavor }: { flavor: PostFlavor }) => {
  const cfg = flavorConfig[flavor] ?? flavorConfig.clean;
  return (
    <span className={`inline-block text-xs font-medium border rounded-full px-2.5 py-0.5 ${cfg.className}`}>
      {cfg.label}
    </span>
  );
};

// ─── Confidence bar ───────────────────────────────────────────────────────────
const ConfidenceBar = ({ value }: { value: number }) => {
  const color = value >= 80 ? 'bg-red-500' : value >= 55 ? 'bg-yellow-500' : 'bg-green-500';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs text-gray-400">
        <span>AI Confidence</span>
        <span className="font-semibold text-white">{value}%</span>
      </div>
      <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
};

// ─── API Key Setup Panel ──────────────────────────────────────────────────────
const SetupPanel = ({ onSaved }: { onSaved: () => void }) => {
  const [apiKey, setApiKey] = useState('');
  const [threshold, setThreshold] = useState('80');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const handleSave = async () => {
    if (!apiKey.startsWith('sk-')) {
      setErr('OpenAI keys start with sk-');
      return;
    }
    setSaving(true);
    setErr('');
    try {
      const res = await fetch('/api/save-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey, threshold }),
      });
      if (res.ok) {
        onSaved();
      } else {
        const data = await res.json();
        setErr(data.message ?? 'Failed to save key');
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-950 p-6">
      <div className="w-full max-w-sm bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-5">
        <div className="text-center space-y-1">
          <span className="text-4xl">🔑</span>
          <h2 className="text-white font-bold text-lg">Setup Required</h2>
          <p className="text-gray-400 text-sm">Enter your OpenAI API key to enable AI moderation.</p>
          <button
            className="text-orange-400 text-xs underline"
            onClick={() => navigateTo('https://platform.openai.com/api-keys')}
          >
            Get your key at platform.openai.com →
          </button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 font-medium">OpenAI API Key</label>
            <input
              type="password"
              placeholder="sk-..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-orange-500 transition-colors"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-gray-400 font-medium">Auto-flag threshold (0–100)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-orange-500 transition-colors"
            />
            <p className="text-xs text-gray-600">Posts above this confidence score are auto-flagged. Default: 80</p>
          </div>
        </div>

        {err && <p className="text-red-400 text-xs">{err}</p>}

        <button
          onClick={handleSave}
          disabled={saving || !apiKey}
          className="w-full py-2.5 rounded-xl text-sm font-bold bg-orange-500 hover:bg-orange-400 text-white disabled:opacity-40 transition-colors"
        >
          {saving ? 'Saving…' : 'Save & Activate'}
        </button>
      </div>
    </div>
  );
};

// ─── Single post card ─────────────────────────────────────────────────────────
const PostCard = ({
  post,
  onAction,
  onAnalyze,
  actioning,
  analyzing,
}: {
  post: PostSummary;
  onAction: (postId: string, action: ModAction) => void;
  onAnalyze: (postId: string) => void;
  actioning: string | null;
  analyzing: string | null;
}) => {
  const a = post.analysis;
  const isActioning = actioning === post.id;
  const isAnalyzing = analyzing === post.id;

  const verdictColor = !a
    ? 'border-gray-700'
    : a.suggestedAction === 'remove'
      ? 'border-red-500/50'
      : a.suggestedAction === 'flag'
        ? 'border-yellow-500/50'
        : 'border-green-500/30';

  return (
    <div className={`bg-gray-900 rounded-xl border ${verdictColor} p-4 space-y-3`}>
      <div className="space-y-1">
        <p className="text-xs text-gray-500">u/{post.author}</p>
        <button
          className="text-sm font-semibold text-white text-left leading-snug line-clamp-2 hover:text-orange-400 transition-colors"
          onClick={() => navigateTo(`https://reddit.com${post.permalink}`)}
        >
          {post.title}
        </button>
        {post.body && (
          <p className="text-xs text-gray-400 line-clamp-2">{post.body}</p>
        )}
      </div>

      {isAnalyzing ? (
        <div className="flex items-center gap-2 py-1">
          <div className="w-3 h-3 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-gray-400">Analyzing with AI…</p>
        </div>
      ) : a ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {a.flavor && <FlavorBadge flavor={a.flavor} />}
            {a.violation && a.ruleName && (
              <span className="inline-block text-xs font-medium bg-red-900/40 text-red-300 border border-red-500/30 rounded-full px-2.5 py-0.5">
                Rule {a.ruleNumber}: {a.ruleName}
              </span>
            )}
          </div>
          <p className="text-xs text-gray-300 leading-relaxed">{a.reason}</p>
          <ConfidenceBar value={a.confidence} />
        </div>
      ) : (
        <p className="text-xs text-gray-500 italic">Not yet analyzed</p>
      )}

      <div className="flex gap-2 pt-1">
        <button
          disabled={isActioning}
          onClick={() => onAction(post.id, 'approve')}
          className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-green-800/40 text-green-300 border border-green-600/30 hover:bg-green-700/50 disabled:opacity-40 transition-colors"
        >
          ✅ Approve
        </button>
        <button
          disabled={isActioning}
          onClick={() => onAction(post.id, 'flag')}
          className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-yellow-800/30 text-yellow-300 border border-yellow-600/30 hover:bg-yellow-700/40 disabled:opacity-40 transition-colors"
        >
          🚩 Flag
        </button>
        <button
          disabled={isActioning}
          onClick={() => onAction(post.id, 'remove')}
          className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-red-900/40 text-red-300 border border-red-600/30 hover:bg-red-800/50 disabled:opacity-40 transition-colors"
        >
          🗑️ Remove
        </button>
      </div>

      <button
        onClick={() => onAnalyze(post.id)}
        disabled={isAnalyzing}
        className="text-xs text-gray-500 hover:text-gray-300 transition-colors disabled:opacity-40"
      >
        {isAnalyzing ? '⏳ Analyzing…' : a ? '🔄 Re-analyze' : '🔍 Analyze'}
      </button>
    </div>
  );
};

// ─── Main App ─────────────────────────────────────────────────────────────────
const App = () => {
  const [initData, setInitData] = useState<InitResponse | null>(null);
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actioning, setActioning] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const loadInit = useCallback(() => {
    setLoading(true);
    fetch('/api/init')
      .then((r) => r.json())
      .then((data: InitResponse) => {
        setInitData(data);
        setPosts(data.recentFlags);
        setLoading(false);
      })
      .catch((e) => {
        setError(String(e));
        setLoading(false);
      });
  }, []);

  useEffect(() => { loadInit(); }, [loadInit]);

  // Auto-analyze unanalyzed posts on load via server-side AI
  const didAutoAnalyze = useRef(false);
  useEffect(() => {
    if (didAutoAnalyze.current || !initData?.hasApiKey) return;
    const unanalyzed = posts.filter((p) => !p.analysis);
    if (unanalyzed.length === 0) return;
    didAutoAnalyze.current = true;
    (async () => {
      for (const post of unanalyzed) {
        setAnalyzing(post.id);
        try {
          const res = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ postId: post.id }),
          });
          if (res.ok) {
            const data = await res.json();
            setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, analysis: data.analysis } : p)));
          }
        } catch (e) {
          console.error('Auto-analyze failed:', e);
        } finally {
          setAnalyzing(null);
        }
      }
    })();
  }, [initData?.hasApiKey, posts]);

  const handleAction = useCallback(async (postId: string, action: ModAction) => {
    setActioning(postId);
    try {
      const res = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId, action }),
      });
      if (res.ok) setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (e) {
      console.error('Action failed:', e);
    } finally {
      setActioning(null);
    }
  }, []);

  const handleAnalyze = useCallback(async (postId: string) => {
    setAnalyzing(postId);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId }),
      });
      if (res.ok) {
        const data = await res.json();
        setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, analysis: data.analysis } : p)));
      }
    } catch (e) {
      console.error('Analyze failed:', e);
    } finally {
      setAnalyzing(null);
    }
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-950">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400 text-sm">Loading Mod Copilot…</p>
        </div>
      </div>
    );
  }

  if (!initData?.hasApiKey || showSettings) {
    return (
      <SetupPanel onSaved={() => { setShowSettings(false); loadInit(); }} />
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col">
      <header className="sticky top-0 z-10 bg-gray-900 border-b border-gray-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl">🤖</span>
          <div>
            <h1 className="text-orange-400 font-bold text-sm leading-tight">Mod Copilot</h1>
            {initData && <p className="text-gray-500 text-xs">r/{initData.subredditName}</p>}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {posts.length > 0 && (
            <span className="bg-red-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
              {posts.length}
            </span>
          )}
          <button
            onClick={() => setShowSettings(true)}
            className="text-gray-500 hover:text-gray-300 transition-colors text-sm"
            title="Settings"
          >
            ⚙️
          </button>
          <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
        </div>
      </header>

      <main className="flex-1 p-4 space-y-3 max-w-xl mx-auto w-full">
        {error && (
          <div className="bg-red-900/30 border border-red-500/40 rounded-xl p-4 text-red-300 text-sm">
            {error}
          </div>
        )}

        {posts.length === 0 && !error ? (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
            <span className="text-5xl">✅</span>
            <h2 className="text-lg font-semibold text-white">Queue is clear</h2>
            <p className="text-gray-400 text-sm max-w-xs">
              No flagged posts right now. New posts are analyzed automatically when submitted.
            </p>
            <p className="text-gray-600 text-xs">
              Right-click any post → "Analyze with Mod Copilot" for on-demand analysis.
            </p>
          </div>
        ) : (
          <>
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">
              {posts.length} post{posts.length !== 1 ? 's' : ''} flagged for review
            </p>
            {posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onAction={handleAction}
                onAnalyze={handleAnalyze}
                actioning={actioning}
                analyzing={analyzing}
              />
            ))}
          </>
        )}
      </main>

      <footer className="text-center py-3 text-gray-600 text-xs border-t border-gray-800">
        Mod Copilot · Powered by OpenAI
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
