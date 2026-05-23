import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireUserId } from '@/lib/server/routeAuth';
import { assertSessionOwnership } from '@/lib/server/sessionOwnership';
import type { FrameBatchItem } from '@/lib/workout/types';

type RequestBody = {
  items: FrameBatchItem[];
};

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  const authState = await requireUserId();
  if (!authState.userId) return authState.response!;

  const { sessionId } = await context.params;
  if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });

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

  const validPhases = new Set(['eccentric', 'bottom', 'concentric', 'lockout', 'unknown']);
  const rows = body.items
    .filter((item) => Number.isFinite(item.tsOffsetMs) && item.tsOffsetMs >= 0)
    .map((item) => ({
      session_id: sessionId,
      clerk_user_id: authState.userId,
      rep_index: item.repIndex,
      ts_offset_ms: Math.round(item.tsOffsetMs),
      primary_angle: item.primaryAngle,
      secondary_angle: item.secondaryAngle,
      phase: validPhases.has(item.phase) ? item.phase : 'unknown',
      landmark_quality: item.landmarkQuality,
    }));

  if (rows.length === 0) {
    return NextResponse.json({ error: 'No valid frame rows provided' }, { status: 400 });
  }

  try {
    await prisma.repFrameMetric.createMany({
      data: rows.map((row) => ({
        sessionId: row.session_id,
        clerkUserId: row.clerk_user_id,
        repIndex: row.rep_index,
        tsOffsetMs: row.ts_offset_ms,
        primaryAngle: row.primary_angle,
        secondaryAngle: row.secondary_angle,
        phase: row.phase,
        landmarkQuality: row.landmark_quality,
      })),
      skipDuplicates: true,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to persist frame metrics' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, persisted: rows.length });
}
