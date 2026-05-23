import { prisma } from '@/lib/server/prisma';

export async function assertSessionOwnership(sessionId: string, clerkUserId: string) {
  try {
    const data = await prisma.workoutSession.findFirst({
      where: {
        id: sessionId,
        clerkUserId,
      },
      select: { id: true },
    });

    return {
      exists: Boolean(data),
      error: null as string | null,
    };
  } catch (error) {
    return {
      exists: false,
      error: error instanceof Error ? error.message : 'Unknown ownership lookup error',
    };
  }
}
