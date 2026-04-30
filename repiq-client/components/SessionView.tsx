'use client';

import { useRef } from 'react';
import { useAudioQueue } from '@/hooks/useAudioQueue';
import { usePoseTracker, RepResult } from '@/hooks/usePoseTracker';
import { Button } from '@/components/ui/button';

interface SessionViewProps {
  exercise: string;
  targetReps: number;
  onSessionComplete: (results: RepResult[]) => void;
}

export default function SessionView({ exercise, targetReps, onSessionComplete }: SessionViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { queueAudio } = useAudioQueue();
  
  const {
    isInitializing,
    poseError,
    isPoseReady,
    error,
    currentAngle,
    repCount,
    isInRep,
    isAnalyzing,
    lastResult,
    forceStartCamera
  } = usePoseTracker({
    exercise,
    targetReps,
    videoRef,
    canvasRef,
    onSessionComplete,
    queueAudio
  });

  if (error) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-xl text-destructive">{error}</p>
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
    <div className="relative h-screen w-screen bg-background overflow-hidden">
      {/* Video */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="absolute inset-0 z-0 h-full w-full object-cover"
      />

      {/* Canvas overlay */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 z-10 h-full w-full object-cover pointer-events-none"
      />

      {/* UI Overlays */}
      <div className="absolute inset-0 z-20 pointer-events-none">
        {isInitializing && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/70 pointer-events-auto">
            <div className="text-center space-y-4">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
              <p className="text-xl text-foreground">Initialising camera...</p>
              <Button onClick={forceStartCamera} variant="default" className="mt-2 font-semibold">
                Start camera
              </Button>
            </div>
          </div>
        )}
        
        {poseError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-amber-500/90 text-black px-4 py-2 rounded-lg text-sm font-semibold">
            {poseError}
          </div>
        )}
        
        {!isPoseReady && !poseError && !isInitializing && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-secondary/80 text-foreground px-4 py-2 rounded-lg text-sm">
            Initialising pose detection...
          </div>
        )}

        {/* Top left - exercise and remaining reps */}
        <div className="absolute top-4 left-4 bg-background/50 rounded-lg px-4 py-2 border border-border">
          <p className="text-foreground font-semibold capitalize">
            {exercise} — {remainingReps} reps remaining
          </p>
        </div>

        {/* Top right - rep counter */}
        <div className="absolute top-4 right-4 bg-background/50 rounded-lg px-4 py-2 border border-border">
          <p className="text-foreground text-2xl font-bold">
            Rep {repCount} / {targetReps}
          </p>
        </div>

        {/* Bottom center - current angle */}
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-background/50 rounded-lg px-4 py-2 border border-border">
          <p className="text-foreground font-mono text-lg">
            {angleName}: {currentAngle}°
          </p>
        </div>

        {/* Center status badge */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
          {isAnalyzing ? (
            <div className="bg-blue-500/80 text-white px-6 py-3 rounded-full font-semibold border border-blue-400">
              Analysing...
            </div>
          ) : isInRep ? (
            <div className="bg-yellow-500/80 text-black px-6 py-3 rounded-full font-semibold border border-yellow-400">
              Rep in progress
            </div>
          ) : (
            <div className="bg-secondary/80 text-foreground px-6 py-3 rounded-full font-semibold border border-border">
              Waiting...
            </div>
          )}
        </div>

        {/* Last result badge */}
        {lastResult && (
          <div className="absolute top-1/3 left-1/2 transform -translate-x-1/2">
            <div className={`px-6 py-3 rounded-full font-semibold flex items-center gap-2 border ${
              lastResult.prediction === 'correct'
                ? 'bg-primary/90 text-primary-foreground border-primary'
                : 'bg-destructive/90 text-destructive-foreground border-destructive'
              }`}>
              {lastResult.prediction === 'correct' ? (
                <span className="material-symbols-outlined font-bold">check_circle</span>
              ) : (
                <span className="material-symbols-outlined font-bold">error</span>
              )}
              {lastResult.prediction === 'correct' ? 'Correct' : 'Incorrect'}
              {' '}({Math.round(lastResult.confidence)}%)
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
