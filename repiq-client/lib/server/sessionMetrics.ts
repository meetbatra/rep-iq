import type { RepBatchItem, SessionSummaryData } from '@/lib/workout/types';

type SessionRepRow = {
  prediction: string;
  confidence: number | null;
  suggestion: string | null;
};

export type SessionAggregateMetrics = {
  correctReps: number;
  incorrectReps: number;
  unknownReps: number;
  totalAnalyzedReps: number;
  correctnessRate: number;
  avgConfidence: number;
  dominantErrorType: string | null;
  formScore: number;
};

function toNumber(value: number | null | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 0;
  }
  return value;
}

export function deriveDominantErrorType(reps: Array<Pick<RepBatchItem, 'prediction' | 'suggestion'>>): string | null {
  const counts = new Map<string, number>();
  for (const rep of reps) {
    if (rep.prediction !== 'incorrect') continue;
    const key = (rep.suggestion ?? 'General form correction').trim() || 'General form correction';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let winner: string | null = null;
  let winnerCount = 0;
  for (const [label, count] of counts.entries()) {
    if (count > winnerCount) {
      winner = label;
      winnerCount = count;
    }
  }
  return winner;
}

export function computeSessionMetrics(reps: SessionRepRow[]): SessionAggregateMetrics {
  const totalAnalyzedReps = reps.length;
  let correctReps = 0;
  let incorrectReps = 0;
  let unknownReps = 0;
  let confidenceSum = 0;
  let confidenceCount = 0;

  for (const rep of reps) {
    const prediction = rep.prediction.toLowerCase();
    if (prediction === 'correct') correctReps += 1;
    else if (prediction === 'incorrect') incorrectReps += 1;
    else unknownReps += 1;

    if (typeof rep.confidence === 'number') {
      confidenceSum += rep.confidence;
      confidenceCount += 1;
    }
  }

  const correctnessRate = totalAnalyzedReps > 0 ? correctReps / totalAnalyzedReps : 0;
  const avgConfidence = confidenceCount > 0 ? confidenceSum / confidenceCount : 0;
  const dominantErrorType = deriveDominantErrorType(
    reps.map((rep) => ({
      prediction: rep.prediction as RepBatchItem['prediction'],
      suggestion: rep.suggestion,
    })),
  );

  const formScoreRaw = correctnessRate * 70 + (avgConfidence / 100) * 30;
  const formScore = Math.max(0, Math.min(100, Math.round(formScoreRaw * 100) / 100));

  return {
    correctReps,
    incorrectReps,
    unknownReps,
    totalAnalyzedReps,
    correctnessRate,
    avgConfidence: Math.round(avgConfidence * 100) / 100,
    dominantErrorType,
    formScore,
  };
}

export function buildFallbackSummary(params: {
  exerciseType: string;
  targetReps: number;
  metrics: SessionAggregateMetrics;
}) {
  const { exerciseType, targetReps, metrics } = params;
  const accuracyPct = Math.round(metrics.correctnessRate * 100);
  const targetStatus =
    metrics.correctReps >= targetReps
      ? `You completed your target with ${metrics.correctReps} correct reps.`
      : `You finished with ${metrics.correctReps}/${targetReps} correct reps.`;

  const dominantErrorLine = metrics.dominantErrorType
    ? `The most frequent correction was "${metrics.dominantErrorType}".`
    : 'Your form errors were limited and not dominated by one pattern.';

  return `${targetStatus} Your ${exerciseType} form accuracy was ${accuracyPct}% with an average model confidence of ${metrics.avgConfidence.toFixed(
    1,
  )}%. ${dominantErrorLine}`;
}

export function normalizeSummaryRow(
  row: SessionSummaryData,
  defaultSummary: string,
): SessionSummaryData {
  return {
    ...row,
    correctnessRate: toNumber(row.correctnessRate),
    avgConfidence: toNumber(row.avgConfidence),
    formScore: toNumber(row.formScore),
    aiSummaryText: row.aiSummaryText || defaultSummary,
  };
}
