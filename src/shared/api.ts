export type ModAction = 'approve' | 'remove' | 'flag';

export type PostFlavor = 'threatening' | 'hateful' | 'deceptive' | 'spam' | 'angry' | 'invasive' | 'clean';

export type AnalysisResult = {
  violation: boolean;
  ruleNumber: number | null;
  ruleName: string | null;
  confidence: number;
  reason: string;
  suggestedAction: ModAction;
  flavor: PostFlavor;
  analyzedAt: string;
};

export type PostSummary = {
  id: string;
  title: string;
  author: string;
  body: string;
  url: string;
  permalink: string;
  subredditName: string;
  createdAt: string;
  analysis: AnalysisResult | null;
};

export type InitResponse = {
  type: 'init';
  postId: string;
  subredditName: string;
  username: string;
  recentFlags: PostSummary[];
  hasApiKey: boolean;
  apiKey?: string;
};

export type SaveKeyRequest = { apiKey: string; threshold?: string };
export type SaveKeyResponse = { type: 'key-saved' };

export type SaveAnalysisRequest = { postId: string; analysis: AnalysisResult };
export type SaveAnalysisResponse = { type: 'analysis-saved' };

export type AnalyzeRequest = { postId: string };
export type AnalyzeResponse = {
  type: 'analyzed';
  postId: string;
  analysis: AnalysisResult;
};

export type ActionRequest = { postId: string; action: ModAction };
export type ActionResponse = {
  type: 'action-done';
  postId: string;
  action: ModAction;
};

export type ErrorResponse = { status: 'error'; message: string };
