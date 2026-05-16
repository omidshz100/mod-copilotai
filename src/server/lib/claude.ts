import type { AnalysisResult, ModAction, PostFlavor } from '../../shared/api';

type PostInput = {
  id: string;
  title: string;
  body: string;
  author: string;
  subredditName: string;
};

export async function analyzePost(
  post: PostInput,
  rules: string,
  apiKey: string
): Promise<AnalysisResult> {
  const prompt = `You are a Reddit moderation assistant. Analyze the post below against the subreddit rules.

Subreddit: r/${post.subredditName}
Rules:
${rules || 'No specific rules — apply general Reddit content policy.'}

Post Title: ${post.title}
Post Author: u/${post.author}
Post Body: ${post.body || '(no text body — link or image post)'}

Respond ONLY with a valid JSON object. No markdown, no explanation, just the JSON:
{
  "violation": true or false,
  "ruleNumber": integer or null,
  "ruleName": "name of violated rule" or null,
  "confidence": integer 0-100,
  "reason": "one concise sentence",
  "suggestedAction": "remove" or "flag" or "approve",
  "flavor": "threatening" or "hateful" or "deceptive" or "spam" or "angry" or "invasive" or "clean"
}

Flavor guide:
- threatening: violence, harm, or intimidation
- hateful: discrimination, slurs, hate speech
- deceptive: misinformation, misleading claims, scams
- spam: self-promotion, selling, repetitive content
- angry: insults, personal attacks, hostile complaints
- invasive: doxxing, privacy violations, personal data
- clean: no issue, normal post

Rules:
- confidence 85-100: near-certain violation → "remove"
- confidence 55-84: possible violation → "flag" for human review
- confidence 0-54: probably fine → "approve"
- Be conservative. False positives hurt users more than false negatives.`;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      max_tokens: 300,
      temperature: 0.1,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    throw new Error(`OpenAI API returned ${res.status}: ${await res.text()}`);
  }

  const json = await res.json();
  const rawText: string = json.choices?.[0]?.message?.content ?? '';

  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error(`Could not parse AI response: ${rawText}`);

  const parsed = JSON.parse(jsonMatch[0]);

  const suggestedAction = (['remove', 'flag', 'approve'] as ModAction[]).includes(parsed.suggestedAction)
    ? (parsed.suggestedAction as ModAction)
    : 'approve';

  const validFlavors: PostFlavor[] = ['threatening', 'hateful', 'deceptive', 'spam', 'angry', 'invasive', 'clean'];
  const flavor: PostFlavor = validFlavors.includes(parsed.flavor) ? parsed.flavor : 'clean';

  return {
    violation: Boolean(parsed.violation),
    ruleNumber: parsed.ruleNumber != null ? Number(parsed.ruleNumber) : null,
    ruleName: parsed.ruleName ? String(parsed.ruleName) : null,
    confidence: Math.min(100, Math.max(0, Number(parsed.confidence) || 0)),
    reason: String(parsed.reason || 'No reason provided'),
    suggestedAction,
    flavor,
    analyzedAt: new Date().toISOString(),
  };
}
