import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireUserId } from '@/lib/server/routeAuth';
import { assertSessionOwnership } from '@/lib/server/sessionOwnership';
import { buildFallbackSummary, computeSessionMetrics } from '@/lib/server/sessionMetrics';
import { generateAiSessionSummary } from '@/lib/server/openaiSummary';
import { fetchSessionSummary } from '@/lib/server/sessionSummary';
import type { SessionCompleteRequest } from '@/lib/workout/types';

type RepRow = {
  repIndex: number;
  prediction: 'correct' | 'incorrect' | 'unknown';
  confidence: number | null;
  suggestion: string | null;
  repDurationMs: number | null;
  primaryAngleMin: number | null;
  primaryAngleMax: number | null;
  secondaryAngleMin: number | null;
  secondaryAngleMax: number | null;
};

type SessionRow = {
  exerciseType: 'squat' | 'pushup';
  targetReps: number;
  startedAt: Date;
};

function getTopSuggestions(reps: RepRow[]) {
  const counts = new Map<string, number>();
  for (const rep of reps) {
    if (rep.prediction !== 'incorrect' || !rep.suggestion) continue;
    const key = rep.suggestion.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label]) => label);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  const authState = await requireUserId();
  if (!authState.userId) return authState.response!;

  const { sessionId } = await context.params;
  if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });

  let body: SessionCompleteRequest = {};
  try {
    body = (await req.json()) as SessionCompleteRequest;
  } catch {
    // Body is optional; keep default empty object.
  }

  const ownership = await assertSessionOwnership(sessionId, authState.userId);
  if (ownership.error) {
    return NextResponse.json({ error: 'Failed to verify session ownership' }, { status: 500 });
  }
  if (!ownership.exists) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const [session, reps] = await Promise.all([
    prisma.workoutSession.findFirst({
      where: {
        id: sessionId,
        clerkUserId: authState.userId,
      },
      select: {
        exerciseType: true,
        targetReps: true,
        startedAt: true,
      },
    }) as Promise<SessionRow | null>,
    prisma.sessionRep.findMany({
      where: {
        sessionId,
      },
      orderBy: {
        repIndex: 'asc',
      },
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
    }) as Promise<RepRow[]>,
  ]);

  if (!session) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const repRows = reps;
  const metrics = computeSessionMetrics(repRows);
  const endedAt = body.endedAt ?? new Date().toISOString();

  const durationMs = Math.max(
    0,
    new Date(endedAt).getTime() - session.startedAt.getTime(),
  );

  const topSuggestions = getTopSuggestions(repRows);
  const fallbackSummary = buildFallbackSummary({
    exerciseType: session.exerciseType,
    targetReps: session.targetReps,
    metrics,
  });

  const aiSummary = await generateAiSessionSummary({
    exerciseType: session.exerciseType,
    targetReps: session.targetReps,
    metrics,
    topSuggestions,
    durationMs,
  });
  const aiSummaryText = aiSummary.text ?? fallbackSummary;

  try {
    await Promise.all([
      prisma.workoutSession.update({
        where: {
          id: sessionId,
        },
        data: {
          status: body.status ?? 'completed',
          endedAt: new Date(endedAt),
          aiSummaryText,
          aiSummaryModel: aiSummary.model,
          aiSummaryGeneratedAt: new Date(),
          aiSummaryInputVersion: 'v1',
          summaryCache: {
            correctReps: metrics.correctReps,
            incorrectReps: metrics.incorrectReps,
            unknownReps: metrics.unknownReps,
          totalAnalyzedReps: metrics.totalAnalyzedReps,
          correctnessRate: metrics.correctnessRate,
          avgConfidence: metrics.avgConfidence,
            formScore: metrics.formScore,
            dominantErrorType: metrics.dominantErrorType,
          },
        },
      }),
      prisma.sessionAnalytics.upsert({
        where: {
          sessionId,
        },
        create: {
          sessionId,
          clerkUserId: authState.userId,
          correctReps: metrics.correctReps,
          incorrectReps: metrics.incorrectReps,
          unknownReps: metrics.unknownReps,
          totalAnalyzedReps: metrics.totalAnalyzedReps,
          correctnessRate: metrics.correctnessRate,
          avgConfidence: metrics.avgConfidence,
          dominantErrorType: metrics.dominantErrorType,
          formScore: metrics.formScore,
          updatedAt: new Date(),
        },
        update: {
          correctReps: metrics.correctReps,
          incorrectReps: metrics.incorrectReps,
          unknownReps: metrics.unknownReps,
          totalAnalyzedReps: metrics.totalAnalyzedReps,
          correctnessRate: metrics.correctnessRate,
          avgConfidence: metrics.avgConfidence,
          dominantErrorType: metrics.dominantErrorType,
          formScore: metrics.formScore,
          updatedAt: new Date(),
        },
      }),
    ]);
  } catch {
    return NextResponse.json({ error: 'Failed to finalize session' }, { status: 500 });
  }

  const summary = await fetchSessionSummary(sessionId, authState.userId);
  if (!summary) {
    return NextResponse.json({ error: 'Failed to build summary' }, { status: 500 });
  }

  if (!summary.aiSummaryText) {
    summary.aiSummaryText = aiSummaryText;
  }

  return NextResponse.json({ ok: true, summary });
}
