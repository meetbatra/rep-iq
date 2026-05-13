'use client';

import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import SessionView from '@/components/SessionView';
import type { RepResult } from '@/hooks/usePoseTracker';

function SessionContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  
  const exercise = searchParams.get('exercise');
  const repCountStr = searchParams.get('repCount');
  const repCount = repCountStr ? parseInt(repCountStr, 10) : null;

  if (!exercise || !repCount || !['squat', 'pushup'].includes(exercise)) {
    router.push('/');
    return null;
  }

  const handleSessionComplete = (results: RepResult[]) => {
    localStorage.setItem('repiq_session_results', JSON.stringify(results));
    router.push('/summary');
  };

  return (
    <SessionView 
      exercise={exercise}
      targetReps={repCount}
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