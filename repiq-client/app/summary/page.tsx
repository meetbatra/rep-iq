'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { fetchWorkoutSummary } from '@/lib/workout/api';
import type { SessionSummaryData } from '@/lib/workout/types';

function formatDuration(durationMs: number | null) {
  if (!durationMs || durationMs <= 0) return '—';
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

function pct(value: number) {
  return `${Math.round(value * 100)}%`;
}

function SummaryContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('sessionId');

  const [summary, setSummary] = useState<SessionSummaryData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!sessionId) {
        setError('Missing session ID.');
        setLoading(false);
        return;
      }

      try {
        const cached = sessionStorage.getItem(`repiq_summary_${sessionId}`);
        if (cached) {
          const parsed = JSON.parse(cached) as SessionSummaryData;
          if (!cancelled) {
            setSummary(parsed);
            setLoading(false);
          }
          return;
        }

        const data = await fetchWorkoutSummary(sessionId);
        if (!cancelled) {
          setSummary(data);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load workout summary.');
          setLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const clipByRepIndex = useMemo(() => {
    const map = new Map<number, SessionSummaryData['clips'][number]>();
    if (!summary) return map;
    for (const clip of summary.clips) {
      if (typeof clip.repIndex === 'number' && !map.has(clip.repIndex)) {
        map.set(clip.repIndex, clip);
      }
    }
    return map;
  }, [summary]);

  if (loading) {
    return (
      <main className="min-h-screen bg-zinc-950 text-white flex items-center justify-center">
        <p className="text-lg">Loading summary...</p>
      </main>
    );
  }

  if (error || !summary) {
    return (
      <main className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-red-300">{error ?? 'Summary unavailable.'}</p>
        <Link href="/" className="text-emerald-300 underline">
          Back to Home
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-white px-6 py-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight capitalize">
            {summary.exerciseType} Summary
          </h1>
          <Link href="/" className="text-emerald-300 underline">
            Back to Home
          </Link>
        </div>

        <section className="rounded-2xl bg-zinc-900/80 border border-zinc-700 p-6">
          <h2 className="text-xl font-semibold mb-3">Coach Summary</h2>
          <p className="text-zinc-200 leading-relaxed">{summary.aiSummaryText}</p>
        </section>

        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-4">
            <p className="text-zinc-400 text-xs uppercase tracking-wide">Correct Reps</p>
            <p className="text-2xl font-bold text-emerald-300">{summary.correctReps}</p>
          </div>
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-4">
            <p className="text-zinc-400 text-xs uppercase tracking-wide">Incorrect Reps</p>
            <p className="text-2xl font-bold text-rose-300">{summary.incorrectReps}</p>
          </div>
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-4">
            <p className="text-zinc-400 text-xs uppercase tracking-wide">Accuracy</p>
            <p className="text-2xl font-bold">{pct(summary.correctnessRate)}</p>
          </div>
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-4">
            <p className="text-zinc-400 text-xs uppercase tracking-wide">Duration</p>
            <p className="text-2xl font-bold">{formatDuration(summary.durationMs)}</p>
          </div>
        </section>

        <section className="rounded-2xl bg-zinc-900/80 border border-zinc-700 p-6">
          <h2 className="text-xl font-semibold mb-4">Session Breakdown</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="rounded-lg border border-zinc-700 bg-zinc-900 p-4">
              <p className="text-zinc-400 uppercase text-xs">Target Reps</p>
              <p className="text-lg font-semibold">{summary.targetReps}</p>
            </div>
            <div className="rounded-lg border border-zinc-700 bg-zinc-900 p-4">
              <p className="text-zinc-400 uppercase text-xs">Form Score</p>
              <p className="text-lg font-semibold">{summary.formScore.toFixed(1)}</p>
            </div>
            <div className="rounded-lg border border-zinc-700 bg-zinc-900 p-4">
              <p className="text-zinc-400 uppercase text-xs">Average Confidence</p>
              <p className="text-lg font-semibold">{summary.avgConfidence.toFixed(1)}%</p>
            </div>
          </div>
          {summary.dominantErrorType ? (
            <p className="mt-4 text-zinc-300">
              Most frequent correction: <span className="font-semibold">{summary.dominantErrorType}</span>
            </p>
          ) : null}
        </section>

        <section className="rounded-2xl bg-zinc-900/80 border border-zinc-700 p-6">
          <h2 className="text-xl font-semibold mb-4">Rep-by-Rep Analysis</h2>
          <div className="space-y-4">
            {summary.reps.map((rep) => {
              const clip = clipByRepIndex.get(rep.repIndex);
              return (
                <article key={rep.repIndex} className="rounded-xl border border-zinc-700 bg-zinc-950/60 p-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <p className="font-semibold">Rep {rep.repIndex}</p>
                    <span
                      className={`text-xs px-2 py-1 rounded-full border ${
                        rep.prediction === 'correct'
                          ? 'text-emerald-300 border-emerald-700'
                          : rep.prediction === 'incorrect'
                            ? 'text-rose-300 border-rose-700'
                            : 'text-zinc-300 border-zinc-600'
                      }`}
                    >
                      {rep.prediction.toUpperCase()}
                    </span>
                  </div>

                  <div className="mt-3 text-sm text-zinc-300 grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <p className="text-zinc-500 text-xs">Confidence</p>
                      <p>{rep.confidence.toFixed(1)}%</p>
                    </div>
                    <div>
                      <p className="text-zinc-500 text-xs">Rep Duration</p>
                      <p>{rep.repDurationMs ? `${Math.round(rep.repDurationMs)} ms` : '—'}</p>
                    </div>
                    <div>
                      <p className="text-zinc-500 text-xs">Primary Angle Range</p>
                      <p>
                        {rep.primaryAngleMin !== null ? rep.primaryAngleMin.toFixed(1) : '—'}° to{' '}
                        {rep.primaryAngleMax !== null ? rep.primaryAngleMax.toFixed(1) : '—'}°
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500 text-xs">Secondary Angle Range</p>
                      <p>
                        {rep.secondaryAngleMin !== null ? rep.secondaryAngleMin.toFixed(1) : '—'}° to{' '}
                        {rep.secondaryAngleMax !== null ? rep.secondaryAngleMax.toFixed(1) : '—'}°
                      </p>
                    </div>
                  </div>

                  {rep.suggestion ? (
                    <p className="mt-3 text-sm text-amber-200">Cue: {rep.suggestion}</p>
                  ) : null}

                  {clip ? (
                    <div className="mt-4">
                      <p className="text-xs text-zinc-500 mb-2">Rep Clip</p>
                      <video controls preload="metadata" className="w-full rounded-lg border border-zinc-700 bg-black">
                        <source src={clip.secureUrl} type={clip.mimeType ?? 'video/mp4'} />
                      </video>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>

        {summary.cues.length > 0 && (
          <section className="rounded-2xl bg-zinc-900/80 border border-zinc-700 p-6">
            <h2 className="text-xl font-semibold mb-4">Cue Timeline</h2>
            <div className="space-y-2 text-sm text-zinc-300">
              {summary.cues.map((cue, index) => (
                <div key={`${cue.repIndex ?? 'na'}-${index}`} className="flex items-center justify-between">
                  <span>
                    Rep {cue.repIndex ?? '—'}: {cue.cueText}
                  </span>
                  <span className="text-zinc-500">{cue.playedAtMs !== null ? `${cue.playedAtMs} ms` : '—'}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

export default function SummaryPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-zinc-950 text-white flex items-center justify-center">
          <p className="text-lg">Loading summary...</p>
        </main>
      }
    >
      <SummaryContent />
    </Suspense>
  );
}
