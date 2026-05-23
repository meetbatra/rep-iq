import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireUserId } from '@/lib/server/routeAuth';
import { assertSessionOwnership } from '@/lib/server/sessionOwnership';
import type { CueBatchItem } from '@/lib/workout/types';

type RequestBody = {
  items: CueBatchItem[];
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

  const rows = body.items
    .filter((item) => typeof item.cueText === 'string' && item.cueText.trim().length > 0)
    .map((item) => ({
      session_id: sessionId,
      clerk_user_id: authState.userId,
      rep_index: item.repIndex,
      cue_text: item.cueText.trim(),
      cue_source: item.cueSource,
      tts_provider: item.ttsProvider,
      played_at_ms: item.playedAtMs,
    }));

  if (rows.length === 0) {
    return NextResponse.json({ error: 'No valid cue rows provided' }, { status: 400 });
  }

  try {
    await prisma.coachingEvent.createMany({
      data: rows.map((row) => ({
        sessionId: row.session_id,
        clerkUserId: row.clerk_user_id,
        repIndex: row.rep_index,
        cueText: row.cue_text,
        cueSource: row.cue_source,
        ttsProvider: row.tts_provider,
        playedAtMs: row.played_at_ms,
      })),
    });
  } catch {
    return NextResponse.json({ error: 'Failed to persist cues' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, persisted: rows.length });
}
