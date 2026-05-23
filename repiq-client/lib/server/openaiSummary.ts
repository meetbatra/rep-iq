import type { SessionAggregateMetrics } from '@/lib/server/sessionMetrics';

type SummaryInput = {
  exerciseType: string;
  targetReps: number;
  metrics: SessionAggregateMetrics;
  topSuggestions: string[];
  durationMs: number | null;
};

function requireApiKey() {
  return process.env.OPENAI_API_KEY ?? null;
}

function asText(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const maybe = response as {
    output_text?: unknown;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  };

  if (typeof maybe.output_text === 'string' && maybe.output_text.trim()) {
    return maybe.output_text.trim();
  }

  if (Array.isArray(maybe.output)) {
    const textParts: string[] = [];
    for (const item of maybe.output) {
      if (!Array.isArray(item?.content)) continue;
      for (const content of item.content) {
        if (content?.type === 'output_text' && typeof content.text === 'string') {
          textParts.push(content.text);
        }
      }
    }
    const merged = textParts.join(' ').trim();
    return merged || null;
  }

  return null;
}

export async function generateAiSessionSummary(input: SummaryInput): Promise<{
  text: string | null;
  model: string | null;
}> {
  const apiKey = requireApiKey();
  if (!apiKey) {
    return { text: null, model: null };
  }

  const payload = {
    model: process.env.OPENAI_SUMMARY_MODEL || 'gpt-5-mini',
    input: [
      {
        role: 'system',
        content:
          'You are a concise workout coach. Return 2-4 practical sentences. Be specific, encouraging, and actionable. No medical claims.',
      },
      {
        role: 'user',
        content: JSON.stringify({
          exerciseType: input.exerciseType,
          targetReps: input.targetReps,
          correctReps: input.metrics.correctReps,
          incorrectReps: input.metrics.incorrectReps,
          unknownReps: input.metrics.unknownReps,
          totalAnalyzedReps: input.metrics.totalAnalyzedReps,
          correctnessRate: input.metrics.correctnessRate,
          avgConfidence: input.metrics.avgConfidence,
          formScore: input.metrics.formScore,
          dominantErrorType: input.metrics.dominantErrorType,
          topSuggestions: input.topSuggestions,
          durationMs: input.durationMs,
        }),
      },
    ],
    max_output_tokens: 180,
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return { text: null, model: payload.model };
    }

    const data = await response.json();
    return { text: asText(data), model: payload.model };
  } catch {
    return { text: null, model: payload.model };
  }
}
