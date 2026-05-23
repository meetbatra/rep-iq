import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/server/routeAuth';
import { fetchSessionSummary } from '@/lib/server/sessionSummary';

export async function GET(
  _req: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  const authState = await requireUserId();
  if (!authState.userId) return authState.response!;

  const { sessionId } = await context.params;
  if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });

  const summary = await fetchSessionSummary(sessionId, authState.userId);
  if (!summary) {
    return NextResponse.json({ error: 'Summary not found' }, { status: 404 });
  }

  return NextResponse.json({ summary });
}
