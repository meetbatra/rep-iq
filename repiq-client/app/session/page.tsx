'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import SessionView from '@/components/SessionView';
import { startWorkoutSession } from '@/lib/workout/api';
import type { ExerciseType, SessionSummaryData } from '@/lib/workout/types';

function SessionContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  
  const exercise = searchParams.get('exercise');
  const repCountStr = searchParams.get('repCount');
  const repCount = repCountStr ? parseInt(repCountStr, 10) : null;
  const exerciseType = exercise as ExerciseType;
  const isInvalidRequest = !exercise || !repCount || !['squat', 'pushup'].includes(exercise);

  useEffect(() => {
    if (isInvalidRequest) {
      router.push('/');
      return;
    }

    let cancelled = false;

    const run = async () => {
      try {
        const started = await startWorkoutSession({
          exerciseType,
          targetReps: repCount,
        });
        if (!cancelled) {
          setSessionId(started.sessionId);
          setSessionError(null);
        }
      } catch {
        if (!cancelled) {
          setSessionError('Could not start a workout session in the database.');
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [exerciseType, isInvalidRequest, repCount, router]);

  if (isInvalidRequest) {
    return null;
  }

  const handleSessionComplete = (summary: SessionSummaryData) => {
    sessionStorage.setItem(`repiq_summary_${summary.sessionId}`, JSON.stringify(summary));
    router.push(`/summary?sessionId=${summary.sessionId}`);
  };

  if (sessionError) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <p className="text-red-400 font-semibold">{sessionError}</p>
          <button className="px-4 py-2 rounded bg-slate-800 border border-slate-600" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!sessionId) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <p>Starting workout session...</p>
      </div>
    );
  }

  return (
    <SessionView 
      exercise={exercise}
      targetReps={repCount}
      sessionId={sessionId}
      onSessionComplete={handleSessionComplete}
    />
  );
}

export default function SessionPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <p>Loading session...</p>
      </div>
    }>
      <SessionContent />
    </Suspense>
  );
}
