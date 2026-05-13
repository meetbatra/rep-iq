'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type TTSStatus = 'idle' | 'loading' | 'ready' | 'error';

type WorkerIncoming =
  | { type: 'loading'; progress: number }
  | { type: 'ready' }
  | { type: 'audio'; audioData: Float32Array; sampleRate: number }
  | { type: 'error'; message: string };

type ReadyWaiter = {
  startedAt: number;
  resolve: (latencyMs: number) => void;
  reject: (error: Error) => void;
};

type SpeakWaiter = {
  startedAt: number;
  resolve: (result: { generationMs: number; audioDurationMs: number }) => void;
  reject: (error: Error) => void;
};

type BenchRun = {
  run: number;
  generationMs: number;
  audioDurationMs: number;
  rtf: number;
};

const DEFAULT_TEXT = 'Keep your chest up, knees out, and drive through your heels.';

export default function TTSBenchmarkPage() {
  const workerRef = useRef<Worker | null>(null);
  const statusRef = useRef<TTSStatus>('idle');
  const readyWaitersRef = useRef<ReadyWaiter[]>([]);
  const speakWaitersRef = useRef<SpeakWaiter[]>([]);

  const [text, setText] = useState(DEFAULT_TEXT);
  const [runsInput, setRunsInput] = useState('5');
  const [status, setStatus] = useState<TTSStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loadLatencyMs, setLoadLatencyMs] = useState<number | null>(null);
  const [rows, setRows] = useState<BenchRun[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const setStatusBoth = useCallback((next: TTSStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const rejectPending = useCallback((message: string) => {
    const err = new Error(message);
    readyWaitersRef.current.splice(0).forEach((waiter) => waiter.reject(err));
    speakWaitersRef.current.splice(0).forEach((waiter) => waiter.reject(err));
  }, []);

  const terminateWorker = useCallback(() => {
    const worker = workerRef.current;
    workerRef.current = null;
    worker?.terminate();
  }, []);

  const spawnWorker = useCallback(() => {
    terminateWorker();
    rejectPending('Worker restarted');

    setProgress(0);
    setError(null);
    setLoadLatencyMs(null);
    setRows([]);
    setStatusBoth('idle');

    const worker = new Worker(new URL('../../hooks/tts.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerIncoming>) => {
      const data = event.data;
      switch (data.type) {
        case 'loading':
          setStatusBoth('loading');
          setProgress(typeof data.progress === 'number' ? data.progress : 0);
          break;
        case 'ready': {
          setStatusBoth('ready');
          setProgress(100);
          const now = performance.now();
          readyWaitersRef.current.splice(0).forEach((waiter) => waiter.resolve(now - waiter.startedAt));
          break;
        }
        case 'audio': {
          const waiter = speakWaitersRef.current.shift();
          if (!waiter) break;
          const now = performance.now();
          const generationMs = now - waiter.startedAt;
          const audioDurationMs = (data.audioData.length / data.sampleRate) * 1000;
          waiter.resolve({ generationMs, audioDurationMs });
          break;
        }
        case 'error':
          setStatusBoth('error');
          setError(data.message ?? 'Unknown worker error');
          rejectPending(data.message ?? 'Unknown worker error');
          break;
      }
    };

    worker.onerror = (event) => {
      const message = event.message || 'Worker crashed';
      setStatusBoth('error');
      setError(message);
      rejectPending(message);
    };

    workerRef.current = worker;
  }, [rejectPending, setStatusBoth, terminateWorker]);

  useEffect(() => {
    spawnWorker();
    return () => {
      terminateWorker();
      rejectPending('Worker disposed');
    };
  }, [rejectPending, spawnWorker, terminateWorker]);

  const ensureReady = useCallback(async () => {
    if (statusRef.current === 'ready') {
      return 0;
    }

    const worker = workerRef.current;
    if (!worker) {
      throw new Error('Worker not initialized');
    }

    return new Promise<number>((resolve, reject) => {
      readyWaitersRef.current.push({
        startedAt: performance.now(),
        resolve,
        reject,
      });

      if (statusRef.current !== 'loading') {
        setStatusBoth('loading');
        setProgress(0);
      }

      worker.postMessage({ type: 'ensure-ready' });
    });
  }, [setStatusBoth]);

  const generateOne = useCallback(async (prompt: string) => {
    const worker = workerRef.current;
    if (!worker) {
      throw new Error('Worker not initialized');
    }

    return new Promise<{ generationMs: number; audioDurationMs: number }>((resolve, reject) => {
      speakWaitersRef.current.push({
        startedAt: performance.now(),
        resolve,
        reject,
      });
      worker.postMessage({ type: 'speak', text: prompt });
    });
  }, []);

  const runBenchmark = useCallback(async () => {
    const parsedRuns = Number.parseInt(runsInput, 10);
    if (!Number.isFinite(parsedRuns) || parsedRuns <= 0) {
      setError('Runs must be a positive integer.');
      return;
    }
    if (!text.trim()) {
      setError('Text cannot be empty.');
      return;
    }

    setError(null);
    setRows([]);
    setIsRunning(true);

    try {
      const loadMs = await ensureReady();
      setLoadLatencyMs(loadMs);

      const nextRows: BenchRun[] = [];
      for (let i = 0; i < parsedRuns; i += 1) {
        const result = await generateOne(text);
        const rtf = result.generationMs / result.audioDurationMs;
        const row: BenchRun = {
          run: i + 1,
          generationMs: result.generationMs,
          audioDurationMs: result.audioDurationMs,
          rtf,
        };
        nextRows.push(row);
        setRows([...nextRows]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRunning(false);
    }
  }, [ensureReady, generateOne, runsInput, text]);

  const resetWorker = useCallback(async () => {
    setIsResetting(true);
    try {
      spawnWorker();
    } finally {
      setIsResetting(false);
    }
  }, [spawnWorker]);

  const summary = useMemo(() => {
    if (rows.length === 0) return null;
    const ordered = [...rows].sort((a, b) => a.generationMs - b.generationMs);
    const avg = rows.reduce((sum, row) => sum + row.generationMs, 0) / rows.length;
    const p50 = ordered[Math.floor(ordered.length * 0.5)].generationMs;
    const p95 = ordered[Math.floor(ordered.length * 0.95)].generationMs;
    return {
      avg,
      p50,
      p95,
      min: ordered[0].generationMs,
      max: ordered[ordered.length - 1].generationMs,
    };
  }, [rows]);

  return (
    <div className="min-h-screen bg-background text-foreground px-6 py-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-headline font-bold">TTS Browser Benchmark</h1>
          <p className="text-on-surface-variant text-sm">
            Measures real browser latency using your current Kokoro worker integration.
          </p>
        </div>

        <div className="grid gap-4 bg-surface-container-low border border-outline-variant/30 rounded-2xl p-5">
          <div className="grid gap-2">
            <label className="text-sm font-label text-on-surface-variant">Benchmark Text</label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-high px-4 py-3 text-sm outline-none focus:border-primary/60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-4 items-end">
            <div className="space-y-2">
              <label className="text-sm font-label text-on-surface-variant">Runs</label>
              <Input value={runsInput} onChange={(e) => setRunsInput(e.target.value.replace(/\D/g, ''))} />
            </div>
            <div className="flex gap-3">
              <Button onClick={runBenchmark} disabled={isRunning || isResetting}>
                {isRunning ? 'Running...' : 'Run Benchmark'}
              </Button>
              <Button variant="secondary" onClick={resetWorker} disabled={isRunning || isResetting}>
                {isResetting ? 'Resetting...' : 'Reset Worker (Cold Start)'}
              </Button>
            </div>
          </div>
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-5 space-y-3">
          <div className="text-sm">
            <span className="text-on-surface-variant">Status:</span> <span className="font-semibold">{status}</span>
          </div>
          <div className="text-sm">
            <span className="text-on-surface-variant">WebGPU available:</span>{' '}
            <span className="font-semibold">{typeof navigator !== 'undefined' && 'gpu' in navigator ? 'yes' : 'no'}</span>
          </div>
          <div className="text-sm">
            <span className="text-on-surface-variant">Model load latency:</span>{' '}
            <span className="font-semibold">{loadLatencyMs === null ? '-' : `${loadLatencyMs.toFixed(1)} ms`}</span>
          </div>
          {status === 'loading' && (
            <div className="text-sm text-on-surface-variant">Loading model... {progress}%</div>
          )}
          {error && <div className="text-sm text-destructive">{error}</div>}
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-5 space-y-4">
          <h2 className="text-xl font-headline font-bold">Run Results</h2>
          {rows.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No runs yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-on-surface-variant border-b border-outline-variant/30">
                    <th className="py-2 pr-4">Run</th>
                    <th className="py-2 pr-4">Generation (ms)</th>
                    <th className="py-2 pr-4">Audio Duration (ms)</th>
                    <th className="py-2 pr-4">RTF</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.run} className="border-b border-outline-variant/20 last:border-b-0">
                      <td className="py-2 pr-4">{row.run}</td>
                      <td className="py-2 pr-4">{row.generationMs.toFixed(1)}</td>
                      <td className="py-2 pr-4">{row.audioDurationMs.toFixed(1)}</td>
                      <td className="py-2 pr-4">{row.rtf.toFixed(2)}x</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
              <div className="bg-surface-container-high rounded-lg p-3">
                <div className="text-on-surface-variant">avg</div>
                <div className="font-semibold">{summary.avg.toFixed(1)} ms</div>
              </div>
              <div className="bg-surface-container-high rounded-lg p-3">
                <div className="text-on-surface-variant">p50</div>
                <div className="font-semibold">{summary.p50.toFixed(1)} ms</div>
              </div>
              <div className="bg-surface-container-high rounded-lg p-3">
                <div className="text-on-surface-variant">p95</div>
                <div className="font-semibold">{summary.p95.toFixed(1)} ms</div>
              </div>
              <div className="bg-surface-container-high rounded-lg p-3">
                <div className="text-on-surface-variant">min</div>
                <div className="font-semibold">{summary.min.toFixed(1)} ms</div>
              </div>
              <div className="bg-surface-container-high rounded-lg p-3">
                <div className="text-on-surface-variant">max</div>
                <div className="font-semibold">{summary.max.toFixed(1)} ms</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
