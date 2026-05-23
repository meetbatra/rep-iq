import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/server/prisma';
import { requireUserId } from '@/lib/server/routeAuth';
import type { SessionStartRequest } from '@/lib/workout/types';

export async function POST(req: NextRequest) {
  const authState = await requireUserId();
  if (!authState.userId) {
    return authState.response!;
  }

  let body: SessionStartRequest;
  try {
    body = (await req.json()) as SessionStartRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.exerciseType || !['squat', 'pushup'].includes(body.exerciseType)) {
    return NextResponse.json({ error: 'exerciseType must be squat or pushup' }, { status: 400 });
  }
  if (!Number.isInteger(body.targetReps) || body.targetReps <= 0) {
    return NextResponse.json({ error: 'targetReps must be a positive integer' }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const now = new Date(nowIso);

  try {
    await prisma.usersProfile.upsert({
      where: { clerkUserId: authState.userId },
      create: {
        clerkUserId: authState.userId,
        updatedAt: now,
      },
      update: {
        updatedAt: now,
      },
    });

    const session = await prisma.workoutSession.create({
      data: {
        clerkUserId: authState.userId,
        exerciseType: body.exerciseType,
        targetReps: body.targetReps,
        startedAt: body.startedAt ? new Date(body.startedAt) : now,
        status: 'in_progress',
      },
      select: { id: true },
    });

    return NextResponse.json({ sessionId: session.id });
  } catch {
    return NextResponse.json({ error: 'Failed to start session' }, { status: 500 });
  }
}
