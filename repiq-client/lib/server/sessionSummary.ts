import { computeSessionMetrics, type SessionAggregateMetrics } from '@/lib/server/sessionMetrics';
import { prisma } from '@/lib/server/prisma';
import type { SessionSummaryData } from '@/lib/workout/types';

function toMs(startedAt: Date, endedAt: Date | null) {
  if (!endedAt) return null;
  const delta = endedAt.getTime() - startedAt.getTime();
  if (!Number.isFinite(delta) || delta <= 0) return null;
  return delta;
}

function metricsFromAnalytics(
  analytics:
    | {
        correctReps: number;
        incorrectReps: number;
        unknownReps: number;
        totalAnalyzedReps: number;
        correctnessRate: number;
        avgConfidence: number;
        dominantErrorType: string | null;
        formScore: number;
      }
    | null,
  reps: Array<{ prediction: string; confidence: number | null; suggestion: string | null }>,
): SessionAggregateMetrics {
  if (!analytics) {
    return computeSessionMetrics(reps);
  }
  return {
    correctReps: analytics.correctReps,
    incorrectReps: analytics.incorrectReps,
    unknownReps: analytics.unknownReps,
    totalAnalyzedReps: analytics.totalAnalyzedReps,
    correctnessRate: Number(analytics.correctnessRate),
    avgConfidence: Number(analytics.avgConfidence),
    dominantErrorType: analytics.dominantErrorType,
    formScore: Number(analytics.formScore),
  };
}

export async function fetchSessionSummary(
  sessionId: string,
  clerkUserId: string,
): Promise<SessionSummaryData | null> {
  const session = await prisma.workoutSession.findFirst({
    where: {
      id: sessionId,
      clerkUserId,
    },
    select: {
      id: true,
      exerciseType: true,
      targetReps: true,
      status: true,
      startedAt: true,
      endedAt: true,
      aiSummaryText: true,
      sessionReps: {
        orderBy: { repIndex: 'asc' },
        select: {
          repIndex: true,
          prediction: true,
          confidence: true,
          suggestion: true,
          repDurationMs: true,
          primaryAngleMin: true,
          primaryAngleMax: true,
          secondaryAngleMin: true,
          secondaryAngleMax: true,
        },
      },
      coachingEvents: {
        orderBy: { createdAt: 'asc' },
        select: {
          repIndex: true,
          cueText: true,
          playedAtMs: true,
        },
      },
      repMediaAssets: {
        orderBy: { createdAt: 'asc' },
        select: {
          repIndex: true,
          secureUrl: true,
          durationMs: true,
          mimeType: true,
        },
      },
      sessionAnalytics: {
        select: {
          correctReps: true,
          incorrectReps: true,
          unknownReps: true,
          totalAnalyzedReps: true,
          correctnessRate: true,
          avgConfidence: true,
          dominantErrorType: true,
          formScore: true,
        },
      },
    },
  });

  if (!session) return null;

  const metrics = metricsFromAnalytics(
    session.sessionAnalytics,
    session.sessionReps.map((rep) => ({
      prediction: rep.prediction,
      confidence: rep.confidence,
      suggestion: rep.suggestion,
    })),
  );

  return {
    sessionId: session.id,
    exerciseType: session.exerciseType as 'squat' | 'pushup',
    targetReps: session.targetReps,
    status: session.status as 'in_progress' | 'completed' | 'abandoned' | 'failed',
    startedAt: session.startedAt.toISOString(),
    endedAt: session.endedAt ? session.endedAt.toISOString() : null,
    durationMs: toMs(session.startedAt, session.endedAt),
    correctReps: metrics.correctReps,
    incorrectReps: metrics.incorrectReps,
    unknownReps: metrics.unknownReps,
    totalAnalyzedReps: metrics.totalAnalyzedReps,
    correctnessRate: metrics.correctnessRate,
    avgConfidence: metrics.avgConfidence,
    formScore: metrics.formScore,
    dominantErrorType: metrics.dominantErrorType,
    aiSummaryText: session.aiSummaryText ?? '',
    reps: session.sessionReps.map((rep) => ({
      repIndex: rep.repIndex,
      prediction: rep.prediction as 'correct' | 'incorrect' | 'unknown',
      confidence: Number(rep.confidence ?? 0),
      suggestion: rep.suggestion,
      repDurationMs: rep.repDurationMs,
      primaryAngleMin: rep.primaryAngleMin,
      primaryAngleMax: rep.primaryAngleMax,
      secondaryAngleMin: rep.secondaryAngleMin,
      secondaryAngleMax: rep.secondaryAngleMax,
    })),
    cues: session.coachingEvents.map((cue) => ({
      repIndex: cue.repIndex,
      cueText: cue.cueText,
      playedAtMs: cue.playedAtMs,
    })),
    clips: session.repMediaAssets.map((clip) => ({
      repIndex: clip.repIndex,
      secureUrl: clip.secureUrl,
      durationMs: clip.durationMs,
      mimeType: clip.mimeType,
    })),
  };
}
