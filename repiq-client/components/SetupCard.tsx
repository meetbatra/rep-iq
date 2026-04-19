'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

type Exercise = 'squat' | 'pushup';
const REP_OPTIONS = [5, 10, 15, 20];

const EXERCISES: Array<{
  label: string;
  value: Exercise;
  icon: string;
}> = [
    {
      label: 'Squat',
      value: 'squat',
      icon: '🏋️'
    },
    {
      label: 'Push-up',
      value: 'pushup',
      icon: '💪'
    },
  ];

export default function SetupCard() {
  const router = useRouter();

  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [repCount, setRepCount] = useState<number | null>(null);

  const canStart = useMemo(
    () => exercise !== null && repCount !== null,
    [exercise, repCount],
  );

  const handleStart = () => {
    if (exercise && repCount) {
      router.push(`/session?exercise=${exercise}&repCount=${repCount}`);
    }
  };

  return (
    <div
      className="rounded-2xl p-6 sm:p-8"
      style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}
    >
      {/* Step 1 - Exercise Selection */}
      <div className="space-y-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-zinc-400 mb-2">STEP 1</p>
          <h2 className="text-xl font-semibold text-white">Select Exercise</h2>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {EXERCISES.map((item) => {
            const isSelected = exercise === item.value;
            return (
              <button
                key={item.value}
                onClick={() => setExercise(item.value)}
                className={`p-6 rounded-xl border text-center transition-all duration-200 ${
                  isSelected
                    ? 'border-emerald-400 bg-emerald-500/10 text-emerald-100 shadow-[0_0_25px_rgba(16,185,129,0.35)]'
                    : 'border-zinc-700 bg-zinc-900/70 text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800/80'
                }`}
              >
                <div className="text-3xl mb-2">{item.icon}</div>
                <div className="font-semibold">{item.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2 - Rep Count Selection */}
      {exercise && (
        <div className="space-y-4 animate-in fade-in duration-300">
          <div>
            <p className="text-xs uppercase tracking-widest text-zinc-400 mb-2">STEP 2</p>
            <h2 className="text-xl font-semibold text-white">How many reps?</h2>
          </div>

          <div className="grid grid-cols-4 gap-3">
            {REP_OPTIONS.map((count) => {
              const isSelected = repCount === count;
              return (
                <button
                  key={count}
                  onClick={() => setRepCount(count)}
                  className={`py-5 rounded-xl border text-center font-bold transition-all duration-200 ${
                    isSelected
                      ? 'border-emerald-400 bg-emerald-500/10 text-emerald-100 shadow-[0_0_25px_rgba(16,185,129,0.35)]'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:bg-zinc-800/80'
                  }`}
                >
                  {count}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Start Button */}
      {canStart && (
        <div className="animate-in fade-in duration-300">
          <button
            onClick={handleStart}
            className="w-full py-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-extrabold text-base transition-all duration-200"
          >
            Start Session →
          </button>
        </div>
      )}
    </div>
  );
}
