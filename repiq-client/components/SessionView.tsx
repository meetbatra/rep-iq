'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useKokoroTTS } from '@/hooks/useAudioQueue';
import { usePoseTracker, type CueEvent, type FrameMetric, type RepResult } from '@/hooks/usePoseTracker';
import { Button } from '@/components/ui/button';
import {
  completeWorkoutSession,
  pushClipBatch,
  pushCueBatch,
  pushFrameBatch,
  pushRepBatch,
  uploadClipToCloudinary,
} from '@/lib/workout/api';
import type { ClipBatchItem, CueBatchItem, FrameBatchItem, RepBatchItem, SessionSummaryData } from '@/lib/workout/types';

interface SessionViewProps {
  exercise: string;
  targetReps: number;
  sessionId: string;
  onSessionComplete: (summary: SessionSummaryData) => void;
}

type BootState = 'preloading' | 'initializing' | 'ready' | 'countdown' | 'active';

const FRAME_BATCH_SIZE = 50;
const CUE_BATCH_SIZE = 5;

function pickRecorderMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const preferred = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const type of preferred) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

export default function SessionView({ exercise, targetReps, sessionId, onSessionComplete }: SessionViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [sessionState, setSessionState] = useState<BootState>('preloading');
  const [countdown, setCountdown] = useState(5);
  const [persistError, setPersistError] = useState<string | null>(null);
  const [isFinalizing, setIsFinalizing] = useState(false);

  const repBufferRef = useRef<RepBatchItem[]>([]);
  const frameBufferRef = useRef<FrameBatchItem[]>([]);
  const cueBufferRef = useRef<CueBatchItem[]>([]);
  const pendingClipUploadsRef = useRef<Promise<void>[]>([]);

  const repFlushInFlightRef = useRef(false);
  const frameFlushInFlightRef = useRef(false);
  const cueFlushInFlightRef = useRef(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderMimeTypeRef = useRef<string>('video/webm');
  const recorderStartTsRef = useRef<number | null>(null);
  const mediaChunksRef = useRef<Array<{ offsetMs: number; blob: Blob }>>([]);

  const { ttsStatus, loadingProgress, ttsError, ensureReady, unlockAudio, queueAudio } = useKokoroTTS();

  const flushRepBatch = useCallback(async () => {
    if (repFlushInFlightRef.current || repBufferRef.current.length === 0) return;
    repFlushInFlightRef.current = true;
    const items = [...repBufferRef.current];
    repBufferRef.current = [];
    try {
      await pushRepBatch(sessionId, items);
    } catch {
      repBufferRef.current = [...items, ...repBufferRef.current];
      setPersistError('Could not save some rep data. Will retry automatically.');
    } finally {
      repFlushInFlightRef.current = false;
    }
  }, [sessionId]);

  const flushFrameBatch = useCallback(async () => {
    if (frameFlushInFlightRef.current || frameBufferRef.current.length === 0) return;
    frameFlushInFlightRef.current = true;
    const items = [...frameBufferRef.current];
    frameBufferRef.current = [];
    try {
      await pushFrameBatch(sessionId, items);
    } catch {
      frameBufferRef.current = [...items, ...frameBufferRef.current];
      setPersistError('Could not save some frame timeline data. Will retry automatically.');
    } finally {
      frameFlushInFlightRef.current = false;
    }
  }, [sessionId]);

  const flushCueBatch = useCallback(async () => {
    if (cueFlushInFlightRef.current || cueBufferRef.current.length === 0) return;
    cueFlushInFlightRef.current = true;
    const items = [...cueBufferRef.current];
    cueBufferRef.current = [];
    try {
      await pushCueBatch(sessionId, items);
    } catch {
      cueBufferRef.current = [...items, ...cueBufferRef.current];
      setPersistError('Could not save some coaching cue data. Will retry automatically.');
    } finally {
      cueFlushInFlightRef.current = false;
    }
  }, [sessionId]);

  const flushAllBuffers = useCallback(async () => {
    await flushRepBatch();
    await flushFrameBatch();
    await flushCueBatch();
  }, [flushCueBatch, flushFrameBatch, flushRepBatch]);

  const waitForPendingClipUploads = useCallback(async () => {
    if (pendingClipUploadsRef.current.length === 0) return;
    const tasks = [...pendingClipUploadsRef.current];
    pendingClipUploadsRef.current = [];
    await Promise.allSettled(tasks);
  }, []);

  const stopRecorder = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'inactive') {
      recorderRef.current = null;
      return;
    }
    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    recorderRef.current = null;
  }, []);

  const startRecorder = useCallback(() => {
    if (typeof MediaRecorder === 'undefined' || recorderRef.current) return;
    const video = videoRef.current;
    const stream = video?.srcObject;
    if (!(stream instanceof MediaStream)) return;

    const mimeType = pickRecorderMimeType();
    const options: MediaRecorderOptions = mimeType ? { mimeType } : {};
    try {
      const recorder = new MediaRecorder(stream, options);
      recorderMimeTypeRef.current = recorder.mimeType || mimeType || 'video/webm';
      recorderStartTsRef.current = performance.now();
      mediaChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (!event.data || event.data.size === 0) return;
        const startedAt = recorderStartTsRef.current ?? performance.now();
        const offsetMs = Math.round(performance.now() - startedAt);
        mediaChunksRef.current.push({ offsetMs, blob: event.data });
        const retentionMs = 15000;
        const cutoff = offsetMs - retentionMs;
        mediaChunksRef.current = mediaChunksRef.current.filter((chunk) => chunk.offsetMs >= cutoff);
      };
      recorder.start(1000);
      recorderRef.current = recorder;
    } catch {
      setPersistError('Clip recording is unavailable on this browser/device.');
    }
  }, []);

  const captureAndUploadRepClip = useCallback(
    async (rep: RepResult) => {
      const nowStart = recorderStartTsRef.current;
      if (nowStart === null) return;
      const nowOffset = Math.round(performance.now() - nowStart);
      const clipWindowMs = Math.max(2500, (rep.repDurationMs ?? 0) + 1200);
      const clipStart = Math.max(0, nowOffset - clipWindowMs);
      const clipChunks = mediaChunksRef.current.filter((chunk) => chunk.offsetMs >= clipStart);
      if (clipChunks.length === 0) return;

      const mimeType = recorderMimeTypeRef.current || 'video/webm';
      const clipBlob = new Blob(
        clipChunks.map((chunk) => chunk.blob),
        { type: mimeType },
      );
      if (clipBlob.size < 10_000) return;

      const upload = uploadClipToCloudinary({
        blob: clipBlob,
        folder: `repiq/${exercise}`,
        publicId: `${sessionId}_rep_${rep.repNumber}_${Date.now()}`,
      })
        .then(async (uploaded) => {
          if (!uploaded) return;
          const clipPayload: ClipBatchItem = {
            repIndex: rep.repNumber,
            provider: 'cloudinary',
            publicId: uploaded.public_id,
            secureUrl: uploaded.secure_url,
            durationMs: typeof uploaded.duration === 'number' ? Math.round(uploaded.duration * 1000) : null,
            bytes: uploaded.bytes ?? null,
            mimeType:
              uploaded.format && uploaded.resource_type
                ? `${uploaded.resource_type}/${uploaded.format}`
                : mimeType,
          };
          await pushClipBatch(sessionId, [clipPayload]);
        })
        .catch(() => {
          setPersistError('Could not upload one of the rep clips.');
        });

      pendingClipUploadsRef.current.push(upload);
    },
    [exercise, sessionId],
  );

  const handleRepAnalyzed = useCallback(
    (rep: RepResult) => {
      repBufferRef.current.push({
        repIndex: rep.repNumber,
        prediction: rep.prediction as RepBatchItem['prediction'],
        confidence: rep.confidence,
        suggestion: rep.suggestion,
        repDurationMs: rep.repDurationMs,
        primaryAngleMin: rep.primaryAngleMin,
        primaryAngleMax: rep.primaryAngleMax,
        secondaryAngleMin: rep.secondaryAngleMin,
        secondaryAngleMax: rep.secondaryAngleMax,
        featureVector: rep.featureVector,
      });
      void flushRepBatch();
      void captureAndUploadRepClip(rep);
    },
    [captureAndUploadRepClip, flushRepBatch],
  );

  const handleFrameMetric = useCallback(
    (metric: FrameMetric) => {
      frameBufferRef.current.push({
        repIndex: metric.repIndex,
        tsOffsetMs: metric.tsOffsetMs,
        primaryAngle: metric.primaryAngle,
        secondaryAngle: metric.secondaryAngle,
        phase: metric.phase,
        landmarkQuality: metric.landmarkQuality,
      });
      if (frameBufferRef.current.length >= FRAME_BATCH_SIZE) {
        void flushFrameBatch();
      }
    },
    [flushFrameBatch],
  );

  const handleCueEvent = useCallback(
    (cue: CueEvent) => {
      cueBufferRef.current.push({
        repIndex: cue.repIndex,
        cueText: cue.cueText,
        cueSource: cue.cueSource,
        ttsProvider: cue.ttsProvider,
        playedAtMs: cue.playedAtMs,
      });
      if (cueBufferRef.current.length >= CUE_BATCH_SIZE) {
        void flushCueBatch();
      }
    },
    [flushCueBatch],
  );

  const finalizeSession = useCallback(
    async (results: RepResult[]) => {
      if (isFinalizing) return;
      setIsFinalizing(true);
      try {
        if (results.length === 0) {
          setPersistError('No rep results were captured for this session.');
        }
        await stopRecorder();
        await flushAllBuffers();
        await waitForPendingClipUploads();
        await flushAllBuffers();
        const { summary } = await completeWorkoutSession(sessionId);
        onSessionComplete(summary);
      } catch {
        setPersistError('Failed to finalize session summary. Please retry.');
      } finally {
        setIsFinalizing(false);
      }
    },
    [flushAllBuffers, isFinalizing, onSessionComplete, sessionId, stopRecorder, waitForPendingClipUploads],
  );

  const {
    isInitializing,
    poseError,
    isReadyToStart,
    error,
    currentAngle,
    repCount,
    isInRep,
    isAnalyzing,
    lastResult,
    initializeTracker,
    forceStartCamera,
    startDetection,
  } = usePoseTracker({
    exercise,
    targetReps,
    videoRef,
    canvasRef,
    onSessionComplete: finalizeSession,
    queueAudio,
    onRepAnalyzed: handleRepAnalyzed,
    onFrameMetric: handleFrameMetric,
    onCueGenerated: handleCueEvent,
  });

  useEffect(() => {
    if (sessionState === 'preloading') {
      ensureReady();
    }
  }, [ensureReady, sessionState]);

  useEffect(() => {
    if (sessionState === 'preloading' && ttsStatus === 'ready') {
      setSessionState('initializing');
      void initializeTracker();
    }
  }, [initializeTracker, sessionState, ttsStatus]);

  useEffect(() => {
    if (isReadyToStart && sessionState === 'initializing') {
      setSessionState('ready');
    }
  }, [isReadyToStart, sessionState]);

  useEffect(() => {
    if (sessionState !== 'countdown') return;

    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }

    setSessionState('active');
    startDetection();
    startRecorder();
  }, [sessionState, countdown, startDetection, startRecorder]);

  useEffect(() => {
    if (sessionState !== 'active') return;
    const id = setInterval(() => {
      void flushFrameBatch();
      void flushCueBatch();
    }, 2500);
    return () => clearInterval(id);
  }, [flushCueBatch, flushFrameBatch, sessionState]);

  useEffect(() => {
    return () => {
      void stopRecorder();
    };
  }, [stopRecorder]);

  const handleStartClick = () => {
    void unlockAudio();
    setCountdown(5);
    setSessionState('countdown');
  };

  if (error) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-xl text-destructive font-headline">{error}</p>
          <Button onClick={() => window.location.reload()} variant="secondary">
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const remainingReps = targetReps - repCount;
  const angleName = exercise === 'squat' ? 'Knee' : 'Elbow';

  return (
    <div className="relative h-screen w-screen bg-background overflow-hidden font-body">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 z-0 h-full w-full object-cover ${sessionState === 'preloading' ? 'opacity-0' : 'opacity-100'}`}
      />

      <canvas
        ref={canvasRef}
        className={`absolute inset-0 z-10 h-full w-full object-cover pointer-events-none ${sessionState === 'initializing' ? 'opacity-0' : 'opacity-100'}`}
      />

      <div className="absolute inset-0 z-20 pointer-events-none">
        {persistError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-amber-500/90 text-black px-6 py-3 rounded-full text-sm font-bold shadow-lg border border-amber-300/50">
            <span className="material-symbols-outlined align-middle mr-2 text-lg">warning</span>
            {persistError}
          </div>
        )}

        {sessionState === 'preloading' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background pointer-events-auto transition-all duration-500">
            <div className="text-center space-y-6 max-w-sm px-6">
              <div className="relative w-20 h-20 mx-auto">
                <div className="absolute inset-0 rounded-full border-t-4 border-primary animate-spin"></div>
                <div className="absolute inset-2 rounded-full border-b-4 border-tertiary animate-spin shadow-[0_0_15px_rgba(105,246,184,0.3)]"></div>
              </div>
              <p className="text-2xl font-headline font-bold text-transparent bg-clip-text bg-gradient-to-r from-primary to-tertiary">
                Preparing Voice Model...
              </p>
              <p className="text-on-surface-variant text-sm">Downloading once. Future sessions start instantly.</p>
              {ttsStatus === 'loading' && (
                <div className="mx-auto max-w-xs bg-surface-container-low/80 border border-outline-variant/30 rounded-full px-5 py-2 text-sm text-on-surface-variant shadow-lg">
                  Loading voice model... {loadingProgress}%
                </div>
              )}
              {ttsStatus === 'error' && (
                <div className="mx-auto max-w-xs bg-destructive/85 text-destructive-foreground border border-destructive-foreground/20 rounded-xl px-4 py-3 text-xs shadow-lg">
                  Voice model failed to load.
                  {ttsError ? ` (${ttsError})` : ''}
                </div>
              )}
            </div>
          </div>
        )}

        {sessionState === 'initializing' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/80 backdrop-blur-md pointer-events-auto transition-all duration-500">
            <div className="text-center space-y-6">
              <div className="relative w-20 h-20 mx-auto">
                <div className="absolute inset-0 rounded-full border-t-4 border-primary animate-spin"></div>
                <div className="absolute inset-2 rounded-full border-b-4 border-tertiary animate-spin shadow-[0_0_15px_rgba(105,246,184,0.3)]"></div>
              </div>
              <p className="text-2xl font-headline font-bold text-transparent bg-clip-text bg-gradient-to-r from-primary to-tertiary">
                Calibrating AI...
              </p>
              {isInitializing && (
                <Button onClick={forceStartCamera} variant="default" className="mt-4 font-bold shadow-[0_0_15px_rgba(105,246,184,0.4)]">
                  Force Start Camera
                </Button>
              )}
            </div>
          </div>
        )}

        {sessionState === 'ready' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/40 backdrop-blur-sm pointer-events-auto">
            <div className="bg-surface-container-low/80 backdrop-blur-xl border border-outline-variant/30 rounded-[2rem] p-10 max-w-sm w-full text-center shadow-2xl relative overflow-hidden group">
              <div className="absolute -top-20 -right-20 w-40 h-40 bg-primary/20 rounded-full blur-3xl pointer-events-none"></div>
              <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-tertiary/20 rounded-full blur-3xl pointer-events-none"></div>

              <h2 className="font-headline text-3xl font-extrabold text-on-surface mb-2 relative z-10">AI Ready</h2>
              <p className="text-on-surface-variant mb-8 relative z-10 font-body text-sm">
                Position your full body in the frame. Click start when you are ready to begin your set.
              </p>

              <Button
                onClick={handleStartClick}
                size="lg"
                className="w-full bg-gradient-to-r from-primary to-primary-container text-on-primary-container font-headline font-bold text-xl h-16 rounded-full hover:shadow-[0_0_40px_rgba(105,246,184,0.6)] transition-all duration-300 relative z-10"
              >
                Start Set
              </Button>
            </div>
          </div>
        )}

        {sessionState === 'countdown' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/20 backdrop-blur-sm transition-all duration-300">
            <div className="relative flex items-center justify-center">
              <div className="absolute w-[300px] h-[300px] bg-primary/20 rounded-full blur-[100px] animate-pulse"></div>
              <span className="font-headline text-[15rem] font-black text-white drop-shadow-[0_0_40px_rgba(105,246,184,0.8)] relative z-10 select-none tracking-tighter">
                {ttsStatus === 'loading' && countdown <= 0 ? '0' : countdown}
              </span>
            </div>
          </div>
        )}

        {poseError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-destructive/90 text-destructive-foreground px-6 py-3 rounded-full text-sm font-bold shadow-lg border border-destructive-foreground/20">
            <span className="material-symbols-outlined align-middle mr-2 text-lg">warning</span>
            {poseError}
          </div>
        )}

        {sessionState === 'active' && (
          <>
            <div className="absolute top-6 left-6 bg-surface-container-low/70 backdrop-blur-md rounded-2xl px-6 py-3 border border-outline-variant/30 shadow-xl">
              <div className="flex flex-col">
                <span className="text-on-surface-variant font-label text-xs uppercase tracking-widest font-bold mb-1">Current Set</span>
                <span className="text-on-surface font-headline font-bold text-xl capitalize flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                  {exercise}
                </span>
                <span className="text-on-surface-variant text-sm mt-1">{remainingReps} reps remaining</span>
              </div>
            </div>

            <div className="absolute top-6 right-6 bg-surface-container-low/70 backdrop-blur-md rounded-2xl px-8 py-4 border border-outline-variant/30 shadow-xl flex flex-col items-end">
              <span className="text-on-surface-variant font-label text-xs uppercase tracking-widest font-bold mb-1">Target: {targetReps}</span>
              <div className="font-headline font-black text-5xl text-transparent bg-clip-text bg-gradient-to-b from-white to-slate-400 drop-shadow-md">
                {repCount}
              </div>
            </div>

            <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 bg-surface-container-low/70 backdrop-blur-md rounded-full px-6 py-3 border border-outline-variant/30 shadow-xl flex items-center gap-3">
              <span className="material-symbols-outlined text-primary">straighten</span>
              <span className="text-on-surface font-headline font-bold text-lg">
                {angleName} Angle: <span className="text-primary">{currentAngle}°</span>
              </span>
            </div>

            <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300">
              {isAnalyzing ? (
                <div className="bg-tertiary/20 backdrop-blur-md text-tertiary px-8 py-4 rounded-full font-headline font-bold text-xl border border-tertiary/40 shadow-[0_0_30px_rgba(110,211,255,0.3)] flex items-center gap-3">
                  <span className="material-symbols-outlined animate-spin">memory</span>
                  Analysing...
                </div>
              ) : isInRep ? (
                <div className="bg-yellow-500/20 backdrop-blur-md text-yellow-400 px-8 py-4 rounded-full font-headline font-bold text-xl border border-yellow-500/40 shadow-[0_0_30px_rgba(234,179,8,0.3)] flex items-center gap-3 scale-110 transition-transform">
                  <span className="material-symbols-outlined">directions_run</span>
                  Rep in progress
                </div>
              ) : null}
            </div>

            {lastResult && !isInRep && !isAnalyzing && (
              <div className="absolute top-[40%] left-1/2 transform -translate-x-1/2 animate-in fade-in zoom-in duration-300">
                <div
                  className={`px-8 py-4 rounded-full font-headline font-bold text-2xl flex items-center gap-3 border shadow-2xl backdrop-blur-md ${
                    lastResult.prediction === 'correct'
                      ? 'bg-primary/20 text-primary border-primary/50 shadow-[0_0_40px_rgba(105,246,184,0.4)]'
                      : 'bg-destructive/20 text-destructive border-destructive/50 shadow-[0_0_40px_rgba(239,68,68,0.4)]'
                  }`}
                >
                  {lastResult.prediction === 'correct' ? (
                    <span className="material-symbols-outlined font-black text-3xl">check_circle</span>
                  ) : (
                    <span className="material-symbols-outlined font-black text-3xl">error</span>
                  )}
                  {lastResult.prediction === 'correct' ? 'Perfect Rep!' : 'Form Break'}
                  <span className="opacity-70 text-lg ml-2">({Math.round(lastResult.confidence)}%)</span>
                </div>
              </div>
            )}
          </>
        )}

        {isFinalizing && (
          <div className="absolute inset-0 z-40 bg-background/60 backdrop-blur-sm flex items-center justify-center pointer-events-auto">
            <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl px-8 py-6 shadow-xl text-center">
              <p className="font-headline text-xl text-on-surface">Saving session and generating summary...</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
