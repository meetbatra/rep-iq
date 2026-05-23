import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireUserId } from '@/lib/server/routeAuth';
import { assertSessionOwnership } from '@/lib/server/sessionOwnership';
import type { ClipBatchItem } from '@/lib/workout/types';

type RequestBody = {
  items: ClipBatchItem[];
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

  const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

  const rows = body.items
    .filter((item) => item.provider === 'cloudinary' && item.publicId && item.secureUrl)
    .map((item) => ({
      session_id: sessionId,
      clerk_user_id: authState.userId,
      rep_index: item.repIndex,
      provider: item.provider,
      public_id: item.publicId,
      secure_url: item.secureUrl,
      duration_ms: item.durationMs,
      bytes: item.bytes,
      mime_type: item.mimeType,
      expires_at: expiresAt,
      created_at: item.createdAt ?? new Date().toISOString(),
    }));

  if (rows.length === 0) {
    return NextResponse.json({ error: 'No valid clip rows provided' }, { status: 400 });
  }

  try {
    await prisma.repMediaAsset.createMany({
      data: rows.map((row) => ({
        sessionId: row.session_id,
        clerkUserId: row.clerk_user_id,
        repIndex: row.rep_index,
        provider: row.provider,
        publicId: row.public_id,
        secureUrl: row.secure_url,
        durationMs: row.duration_ms,
        bytes: row.bytes,
        mimeType: row.mime_type,
        expiresAt: new Date(row.expires_at),
        createdAt: new Date(row.created_at),
      })),
    });
  } catch {
    return NextResponse.json({ error: 'Failed to persist clip metadata' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, persisted: rows.length });
}
