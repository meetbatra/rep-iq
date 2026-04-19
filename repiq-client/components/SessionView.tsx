'use client';

import { useEffect, useRef, useState } from 'react';
import { PoseLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import { RepDetector } from '@/lib/repDetection';
import { computeAngles, computeFeatures } from '@/lib/angles';

export interface RepResult {
  repNumber: number;
  prediction: string;
  confidence: number;
  suggestion: string | null;
}

interface SessionViewProps {
  exercise: string;
  targetReps: number;
  onSessionComplete: (results: RepResult[]) => void;
}

export default function SessionView({ exercise, targetReps, onSessionComplete }: SessionViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const repDetectorRef = useRef<RepDetector | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const resultsRef = useRef<RepResult[]>([]);
  const cameraReadyRef = useRef(false);
  const poseReadyRef = useRef(false);
  const loopStartedRef = useRef(false);
  const lastTimestampRef = useRef(0);
  const isDetectingRef = useRef(false);

  const [isInitializing, setIsInitializing] = useState(true);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isPoseReady, setIsPoseReady] = useState(false);
  const [poseError, setPoseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentAngle, setCurrentAngle] = useState<number>(0);
  const [repCount, setRepCount] = useState(0);
  const [isInRep, setIsInRep] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState<{ prediction: string; confidence: number } | null>(null);

  const forceStartCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    video.play().then(() => {
      cameraReadyRef.current = true;
      setIsCameraReady(true);
      setIsInitializing(false);
      if (!loopStartedRef.current) {
        loopStartedRef.current = true;
        startDetectionLoop();
      }
    }).catch(() => {
      // User gesture required or autoplay blocked.
    });
  };

  useEffect(() => {
    let mounted = true;

    const maybeStart = () => {
      if (!mounted) return;
      if (!cameraReadyRef.current) return;
      if (loopStartedRef.current) return;
      loopStartedRef.current = true;
      setIsInitializing(false);
      startDetectionLoop();
    };

    const initializeMediaPipe = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );

        const poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numPoses: 1
        });

        if (mounted) {
          poseLandmarkerRef.current = poseLandmarker;
          repDetectorRef.current = new RepDetector(exercise);
          poseReadyRef.current = true;
          setIsPoseReady(true);
          maybeStart();
        }
      } catch (err) {
        if (mounted) {
          setPoseError('Pose detection unavailable. Camera will still display.');
          poseReadyRef.current = false;
        }
      }
    };

    const initializeCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 }
        });

        if (mounted && videoRef.current) {
          streamRef.current = stream;
          const video = videoRef.current;
          video.srcObject = stream;
          const markReady = () => {
            cameraReadyRef.current = true;
            setIsCameraReady(true);
            setIsInitializing(false);
            maybeStart();
          };
          video.onloadeddata = markReady;
          video.onplaying = markReady;
          video.play().then(markReady).catch(() => {
            // Autoplay may be blocked; wait for user interaction.
          });
          setIsInitializing(false);
        }
      } catch (err) {
        if (mounted) {
          setError('Camera access denied. Please allow camera access and refresh.');
        }
      }
    };

    Promise.all([initializeMediaPipe(), initializeCamera()]);

    return () => {
      mounted = false;
      cleanup();
    };
  }, [exercise]);

  const predictRep = async (features: number[]): Promise<{ prediction: string; confidence: number; suggestion?: string }> => {
    try {
      const response = await fetch('http://localhost:8000/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exercise,
          features
        })
      });

      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      console.error('Prediction failed:', error);
    }

    // Fallback if API fails
    return { prediction: 'unknown', confidence: 0 };
  };

  const startDetectionLoop = () => {
    const detectFrame = async () => {
      if (!poseLandmarkerRef.current || !videoRef.current || !canvasRef.current || !repDetectorRef.current) {
        animationFrameRef.current = requestAnimationFrame(detectFrame);
        return;
      }
      if (isDetectingRef.current) {
        animationFrameRef.current = requestAnimationFrame(detectFrame);
        return;
      }
      isDetectingRef.current = true;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      if (!ctx || video.readyState !== 4) {
        isDetectingRef.current = false;
        animationFrameRef.current = requestAnimationFrame(detectFrame);
        return;
      }

      // Set canvas size to match video
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      try {
        let timestampMs = Math.floor(video.currentTime * 1000);
        if (!Number.isFinite(timestampMs) || timestampMs <= 0) {
          timestampMs = Math.floor(performance.now());
        }
        if (timestampMs <= lastTimestampRef.current) {
          timestampMs = lastTimestampRef.current + 1;
        }
        lastTimestampRef.current = timestampMs;
        const result = poseLandmarkerRef.current.detectForVideo(video, timestampMs);

        if (result.landmarks && result.landmarks.length > 0) {
          const landmarks = result.landmarks[0];

          // Draw landmarks and connections
          const drawingUtils = new DrawingUtils(ctx);
          drawingUtils.drawLandmarks(landmarks, {
            color: '#10b981',
            lineWidth: 2,
            radius: 4
          });
          drawingUtils.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
            color: 'rgba(255, 255, 255, 0.5)',
            lineWidth: 2
          });

          // Compute angles
          const angles = computeAngles(landmarks, exercise);
          setCurrentAngle(Math.round(angles.primary));

          // Process rep detection
          const repResult = repDetectorRef.current.processFrame(angles.primary, angles.secondary);

          if (repResult?.repCompleted) {
            setIsAnalyzing(true);
            setIsInRep(false);

            // Compute features and predict
            const features = computeFeatures(repResult.buffer);
            const prediction = await predictRep(features);

            const result: RepResult = {
              repNumber: repDetectorRef.current.repCount,
              prediction: prediction.prediction,
              confidence: prediction.confidence,
              suggestion: prediction.suggestion || null
            };

            resultsRef.current.push(result);
            setRepCount(repDetectorRef.current.repCount);
            setLastResult({ prediction: prediction.prediction, confidence: prediction.confidence });
            setIsAnalyzing(false);

            // Hide result after 3 seconds
            setTimeout(() => setLastResult(null), 3000);

            // Check if session complete
            if (repDetectorRef.current.repCount >= targetReps) {
              onSessionComplete(resultsRef.current);
              return;
            }
          } else {
            // Update in-rep status
            const wasInRep = isInRep;
            const nowInRep = angles.primary < (exercise === 'squat' ? 160 : 155);
            if (wasInRep !== nowInRep) {
              setIsInRep(nowInRep);
            }
          }
        }
      } catch (error) {
        console.error('Detection error:', error);
      }

      isDetectingRef.current = false;
      animationFrameRef.current = requestAnimationFrame(detectFrame);
    };

    detectFrame();
  };

  const cleanup = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (poseLandmarkerRef.current) {
      poseLandmarkerRef.current.close();
    }
  };

  if (error) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-xl text-red-400">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-6 py-2 bg-slate-800 rounded-lg hover:bg-slate-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const remainingReps = targetReps - repCount;
  const angleName = exercise === 'squat' ? 'Knee' : 'Elbow';

  return (
    <div className="relative h-screen w-screen bg-slate-950 overflow-hidden">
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
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 pointer-events-auto">
            <div className="text-center space-y-4">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-400 mx-auto"></div>
              <p className="text-xl text-white">Initialising camera...</p>
              <button
                onClick={forceStartCamera}
                className="mt-2 rounded-lg bg-emerald-500 px-4 py-2 text-zinc-950 font-semibold"
              >
                Start camera
              </button>
            </div>
          </div>
        )}
        {poseError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-amber-500/90 text-black px-4 py-2 rounded-lg text-sm font-semibold">
            {poseError}
          </div>
        )}
        {!isPoseReady && !poseError && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-slate-800/80 text-white px-4 py-2 rounded-lg text-sm">
            Initialising pose detection...
          </div>
        )}
        {/* Top left - exercise and remaining reps */}
        <div className="absolute top-4 left-4 bg-black/50 rounded-lg px-4 py-2">
          <p className="text-white font-semibold capitalize">
            {exercise} — {remainingReps} reps remaining
          </p>
        </div>

        {/* Top right - rep counter */}
        <div className="absolute top-4 right-4 bg-black/50 rounded-lg px-4 py-2">
          <p className="text-white text-2xl font-bold">
            Rep {repCount} / {targetReps}
          </p>
        </div>

        {/* Bottom center - current angle */}
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-black/50 rounded-lg px-4 py-2">
          <p className="text-white font-mono text-lg">
            {angleName}: {currentAngle}°
          </p>
        </div>

        {/* Center status badge */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2">
          {isAnalyzing ? (
            <div className="bg-blue-500/80 text-white px-6 py-3 rounded-full font-semibold">
              Analysing...
            </div>
          ) : isInRep ? (
            <div className="bg-yellow-500/80 text-black px-6 py-3 rounded-full font-semibold">
              Rep in progress
            </div>
          ) : (
            <div className="bg-slate-500/80 text-white px-6 py-3 rounded-full font-semibold">
              Waiting...
            </div>
          )}
        </div>

        {/* Last result badge */}
        {lastResult && (
          <div className="absolute top-1/3 left-1/2 transform -translate-x-1/2">
            <div className={`px-6 py-3 rounded-full font-semibold ${lastResult.prediction === 'correct'
                ? 'bg-green-500/90 text-white'
                : 'bg-red-500/90 text-white'
              }`}>
              {lastResult.prediction === 'correct' ? '✅ Correct' : '❌ Incorrect'}
              {' '}({Math.round(lastResult.confidence)}%)
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
