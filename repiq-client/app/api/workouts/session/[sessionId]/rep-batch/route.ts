import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireUserId } from '@/lib/server/routeAuth';
import { assertSessionOwnership } from '@/lib/server/sessionOwnership';
import type { RepBatchItem } from '@/lib/workout/types';

type RequestBody = {
  items: RepBatchItem[];
};

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  const authState = await requireUserId();
  if (!authState.userId) return authState.response!;

  const { sessionId } = await context.params;
  if (!sessionId) {
    return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
  }

  let body: RequestBody;
  try {
    body = (await req.json()) as RequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: 'items must be a non-empty array' }, { status: 400 });
  }

  const ownership = await assertSessionOwnership(sessionId, authState.userId);
  if (ownership.error) {
    return NextResponse.json({ error: 'Failed to verify session ownership' }, { status: 500 });
  }
  if (!ownership.exists) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  }

  const rows = body.items
    .filter((item) => Number.isInteger(item.repIndex) && item.repIndex > 0)
    .map((item) => ({
      session_id: sessionId,
      clerk_user_id: authState.userId,
      rep_index: item.repIndex,
      prediction: item.prediction,
      confidence: item.confidence,
      suggestion: item.suggestion,
      rep_duration_ms: item.repDurationMs,
      primary_angle_min: item.primaryAngleMin,
      primary_angle_max: item.primaryAngleMax,
      secondary_angle_min: item.secondaryAngleMin,
      secondary_angle_max: item.secondaryAngleMax,
      feature_vector: item.featureVector,
    }));

  if (rows.length === 0) {
    return NextResponse.json({ error: 'No valid rep rows provided' }, { status: 400 });
  }

  try {
    for (const row of rows) {
      await prisma.sessionRep.upsert({
        where: {
          sessionId_repIndex: {
            sessionId: row.session_id,
            repIndex: row.rep_index,
          },
        },
        update: {
          prediction: row.prediction,
          confidence: row.confidence,
          suggestion: row.suggestion,
          repDurationMs: row.rep_duration_ms,
          primaryAngleMin: row.primary_angle_min,
          primaryAngleMax: row.primary_angle_max,
          secondaryAngleMin: row.secondary_angle_min,
          secondaryAngleMax: row.secondary_angle_max,
          featureVector: row.feature_vector ?? [],
        },
        create: {
          sessionId: row.session_id,
          clerkUserId: row.clerk_user_id,
          repIndex: row.rep_index,
          prediction: row.prediction,
          confidence: row.confidence,
          suggestion: row.suggestion,
          repDurationMs: row.rep_duration_ms,
          primaryAngleMin: row.primary_angle_min,
          primaryAngleMax: row.primary_angle_max,
          secondaryAngleMin: row.secondary_angle_min,
          secondaryAngleMax: row.secondary_angle_max,
          featureVector: row.feature_vector ?? [],
        },
      });
    }
  } catch {
    return NextResponse.json({ error: 'Failed to persist reps' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, persisted: rows.length });
}
