'use client';

import { useRef, useState, useEffect } from 'react';
import { useKokoroTTS } from '@/hooks/useAudioQueue';
import { usePoseTracker, RepResult } from '@/hooks/usePoseTracker';
import { Button } from '@/components/ui/button';

interface SessionViewProps {
  exercise: string;
  targetReps: number;
  onSessionComplete: (results: RepResult[]) => void;
}

type BootState = 'preloading' | 'initializing' | 'ready' | 'countdown' | 'active';

export default function SessionView({ exercise, targetReps, onSessionComplete }: SessionViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [sessionState, setSessionState] = useState<BootState>('preloading');
  const [countdown, setCountdown] = useState(5);

  const { ttsStatus, loadingProgress, ttsError, ensureReady, unlockAudio, queueAudio } = useKokoroTTS();
  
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
    startDetection
  } = usePoseTracker({
    exercise,
    targetReps,
    videoRef,
    canvasRef,
    onSessionComplete,
    queueAudio
  });

  // Stage 1: preload voice model before opening camera.
  useEffect(() => {
    if (sessionState === 'preloading') {
      ensureReady();
    }
  }, [ensureReady, sessionState]);

  // Stage 2: once TTS is ready, start camera + pose initialization.
  useEffect(() => {
    if (sessionState === 'preloading' && ttsStatus === 'ready') {
      setSessionState('initializing');
      void initializeTracker();
    }
  }, [initializeTracker, sessionState, ttsStatus]);

  // Stage 3: camera + pose ready -> show final start dialog.
  useEffect(() => {
    if (isReadyToStart && sessionState === 'initializing') {
      setSessionState('ready');
    }
  }, [isReadyToStart, sessionState]);

  // Handle countdown logic
  useEffect(() => {
    if (sessionState !== 'countdown') return;

    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }

    setSessionState('active');
    startDetection();
  }, [sessionState, countdown, startDetection]);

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
      {/* Video */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`absolute inset-0 z-0 h-full w-full object-cover ${sessionState === 'preloading' ? 'opacity-0' : 'opacity-100'}`}
      />

      {/* Canvas overlay - only draw landmarks if not in initializing state */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 z-10 h-full w-full object-cover pointer-events-none ${sessionState === 'initializing' ? 'opacity-0' : 'opacity-100'}`}
      />

      {/* UI Overlays */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        
        {/* TTS Preloading State (before camera opens) */}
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
              <p className="text-on-surface-variant text-sm">
                Downloading once. Future sessions start instantly.
              </p>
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

        {/* Initializing State */}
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

        {/* Ready State - Glassmorphic Start Dialog */}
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

        {/* Countdown State */}
        {sessionState === 'countdown' && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/20 backdrop-blur-sm transition-all duration-300">
            <div className="relative flex items-center justify-center">
              <div className="absolute w-[300px] h-[300px] bg-primary/20 rounded-full blur-[100px] animate-pulse"></div>
              <span className="font-headline text-[15rem] font-black text-white drop-shadow-[0_0_40px_rgba(105,246,184,0.8)] relative z-10 select-none tracking-tighter">
                {ttsStatus === 'loading' && countdown <= 0 ? '0' : countdown}
              </span>
            </div>
            {/* TTS model download badge — only visible on first ever load */}
          </div>
        )}
        
        {poseError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-destructive/90 text-destructive-foreground px-6 py-3 rounded-full text-sm font-bold shadow-lg border border-destructive-foreground/20">
            <span className="material-symbols-outlined align-middle mr-2 text-lg">warning</span>
            {poseError}
          </div>
        )}

        {/* Active Session Overlays */}
        {sessionState === 'active' && (
          <>
            {/* Top left - exercise and remaining reps */}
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

            {/* Top right - rep counter */}
            <div className="absolute top-6 right-6 bg-surface-container-low/70 backdrop-blur-md rounded-2xl px-8 py-4 border border-outline-variant/30 shadow-xl flex flex-col items-end">
               <span className="text-on-surface-variant font-label text-xs uppercase tracking-widest font-bold mb-1">Target: {targetReps}</span>
               <div className="font-headline font-black text-5xl text-transparent bg-clip-text bg-gradient-to-b from-white to-slate-400 drop-shadow-md">
                 {repCount}
               </div>
            </div>

            {/* Bottom center - current angle */}
            <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 bg-surface-container-low/70 backdrop-blur-md rounded-full px-6 py-3 border border-outline-variant/30 shadow-xl flex items-center gap-3">
              <span className="material-symbols-outlined text-primary">straighten</span>
              <span className="text-on-surface font-headline font-bold text-lg">
                {angleName} Angle: <span className="text-primary">{currentAngle}°</span>
              </span>
            </div>

            {/* Center status badge (Waiting / In Progress / Analyzing) */}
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

            {/* Last result badge */}
            {lastResult && !isInRep && !isAnalyzing && (
              <div className="absolute top-[40%] left-1/2 transform -translate-x-1/2 animate-in fade-in zoom-in duration-300">
                <div className={`px-8 py-4 rounded-full font-headline font-bold text-2xl flex items-center gap-3 border shadow-2xl backdrop-blur-md ${
                  lastResult.prediction === 'correct'
                    ? 'bg-primary/20 text-primary border-primary/50 shadow-[0_0_40px_rgba(105,246,184,0.4)]'
                    : 'bg-destructive/20 text-destructive border-destructive/50 shadow-[0_0_40px_rgba(239,68,68,0.4)]'
                  }`}>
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
      </div>
    </div>
  );
}
