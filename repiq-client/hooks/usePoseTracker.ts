import { useCallback, useEffect, useRef, useState, RefObject } from 'react';
import { PoseLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import { RepDetector } from '@/lib/repDetection';
import { computeAngles, computeFeatures } from '@/lib/angles';

export interface RepResult {
  repNumber: number;
  prediction: string;
  confidence: number;
  suggestion: string | null;
  repDurationMs: number | null;
  primaryAngleMin: number | null;
  primaryAngleMax: number | null;
  secondaryAngleMin: number | null;
  secondaryAngleMax: number | null;
  featureVector: number[];
}

export interface FrameMetric {
  repIndex: number | null;
  tsOffsetMs: number;
  primaryAngle: number;
  secondaryAngle: number;
  phase: 'eccentric' | 'bottom' | 'concentric' | 'lockout' | 'unknown';
  landmarkQuality: number | null;
}

export interface CueEvent {
  repIndex: number | null;
  cueText: string;
  cueSource: 'model' | 'heuristic' | 'manual';
  ttsProvider: 'kokoro_local' | 'murf_api';
  playedAtMs: number | null;
}

interface UsePoseTrackerProps {
  exercise: string;
  targetReps: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onSessionComplete: (results: RepResult[]) => void;
  queueAudio: (text: string) => void;
  onRepAnalyzed?: (rep: RepResult) => void;
  onFrameMetric?: (metric: FrameMetric) => void;
  onCueGenerated?: (cue: CueEvent) => void;
}

export function usePoseTracker({
  exercise,
  targetReps,
  videoRef,
  canvasRef,
  onSessionComplete,
  queueAudio,
  onRepAnalyzed,
  onFrameMetric,
  onCueGenerated,
}: UsePoseTrackerProps) {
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
  const initStartedRef = useRef(false);
  const unmountedRef = useRef(false);
  const sessionStartTsRef = useRef<number | null>(null);
  const repStartTsRef = useRef<number | null>(null);
  const lastFrameEmitTsRef = useRef(0);

  const [isInitializing, setIsInitializing] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isPoseReady, setIsPoseReady] = useState(false);
  const [isReadyToStart, setIsReadyToStart] = useState(false);
  const [poseError, setPoseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentAngle, setCurrentAngle] = useState<number>(0);
  const [repCount, setRepCount] = useState(0);
  const [isInRep, setIsInRep] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState<{ prediction: string; confidence: number } | null>(null);
  const correctRepCountRef = useRef(0);

  const forceStartCamera = () => {
    if (!initStartedRef.current) {
      return;
    }

    const video = videoRef.current;
    if (!video) return;
    video.play().then(() => {
      cameraReadyRef.current = true;
      setIsCameraReady(true);
      if (poseReadyRef.current) {
        setIsReadyToStart(true);
        setIsInitializing(false);
      }
    }).catch(() => {
      // User gesture required or autoplay blocked.
    });
  };

  const startDetection = () => {
    if (!loopStartedRef.current && cameraReadyRef.current && poseReadyRef.current) {
      loopStartedRef.current = true;
      sessionStartTsRef.current = null;
      repStartTsRef.current = null;
      lastFrameEmitTsRef.current = 0;
      startDetectionLoop();
    }
  };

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
    return { prediction: 'unknown', confidence: 0 };
  };

  const isCorrectPrediction = (prediction: string) => prediction.toLowerCase() === 'correct';

  const computePhase = (primaryAngle: number): FrameMetric['phase'] => {
    const depthThreshold = exercise === 'squat' ? 95 : 90;
    const lockoutThreshold = exercise === 'squat' ? 160 : 155;
    if (primaryAngle >= lockoutThreshold) return 'lockout';
    if (primaryAngle <= depthThreshold) return 'bottom';
    if (isInRep) return 'concentric';
    return 'eccentric';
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

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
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
        if (sessionStartTsRef.current === null) {
          sessionStartTsRef.current = timestampMs;
        }
        const result = poseLandmarkerRef.current.detectForVideo(video, timestampMs);

        if (result.landmarks && result.landmarks.length > 0) {
          const landmarks = result.landmarks[0];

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

          const angles = computeAngles(landmarks, exercise);
          setCurrentAngle(Math.round(angles.primary));

          if (onFrameMetric && timestampMs - lastFrameEmitTsRef.current >= 120) {
            const sessionStart = sessionStartTsRef.current ?? timestampMs;
            onFrameMetric({
              repIndex: isInRep ? repDetectorRef.current.repCount + 1 : null,
              tsOffsetMs: Math.max(0, timestampMs - sessionStart),
              primaryAngle: Math.round(angles.primary * 100) / 100,
              secondaryAngle: Math.round(angles.secondary * 100) / 100,
              phase: computePhase(angles.primary),
              landmarkQuality: 1,
            });
            lastFrameEmitTsRef.current = timestampMs;
          }

          const repResult = repDetectorRef.current.processFrame(angles.primary, angles.secondary);

          if (repResult?.repCompleted) {
            setIsAnalyzing(true);
            setIsInRep(false);

            const features = computeFeatures(repResult.buffer);
            const prediction = await predictRep(features);
            const primaryAngles = repResult.buffer.map((sample) => sample.primary);
            const secondaryAngles = repResult.buffer.map((sample) => sample.secondary);
            const repStartTs = repStartTsRef.current;
            const repDurationMs =
              repStartTs !== null && timestampMs > repStartTs ? timestampMs - repStartTs : null;
            repStartTsRef.current = null;

            const resultObj: RepResult = {
              repNumber: repDetectorRef.current.repCount,
              prediction: prediction.prediction,
              confidence: prediction.confidence,
              suggestion: prediction.suggestion || null,
              repDurationMs,
              primaryAngleMin: primaryAngles.length ? Math.min(...primaryAngles) : null,
              primaryAngleMax: primaryAngles.length ? Math.max(...primaryAngles) : null,
              secondaryAngleMin: secondaryAngles.length ? Math.min(...secondaryAngles) : null,
              secondaryAngleMax: secondaryAngles.length ? Math.max(...secondaryAngles) : null,
              featureVector: features,
            };

            if (prediction.suggestion) {
              queueAudio(prediction.suggestion);
              if (onCueGenerated) {
                onCueGenerated({
                  repIndex: resultObj.repNumber,
                  cueText: prediction.suggestion,
                  cueSource: 'model',
                  ttsProvider: 'kokoro_local',
                  playedAtMs:
                    sessionStartTsRef.current !== null
                      ? Math.max(0, timestampMs - sessionStartTsRef.current)
                      : null,
                });
              }
            }

            resultsRef.current.push(resultObj);
            if (onRepAnalyzed) {
              onRepAnalyzed(resultObj);
            }
            setLastResult({ prediction: prediction.prediction, confidence: prediction.confidence });
            setIsAnalyzing(false);

            if (isCorrectPrediction(prediction.prediction)) {
              correctRepCountRef.current += 1;
              setRepCount(correctRepCountRef.current);
            }

            setTimeout(() => setLastResult(null), 3000);

            if (correctRepCountRef.current >= targetReps) {
              onSessionComplete(resultsRef.current);
              return;
            }
          } else {
            const wasInRep = isInRep;
            const nowInRep = angles.primary < (exercise === 'squat' ? 160 : 155);
            if (wasInRep !== nowInRep) {
              setIsInRep(nowInRep);
              if (nowInRep) {
                repStartTsRef.current = timestampMs;
              }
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

  const initializeTracker = useCallback(async () => {
    if (initStartedRef.current || unmountedRef.current) {
      return;
    }

    initStartedRef.current = true;
    setIsInitializing(true);
    setPoseError(null);
    setError(null);

    const maybeReady = () => {
      if (unmountedRef.current) return;
      if (cameraReadyRef.current && poseReadyRef.current) {
        setIsReadyToStart(true);
        setIsInitializing(false);
      }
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

        if (!unmountedRef.current) {
          poseLandmarkerRef.current = poseLandmarker;
          repDetectorRef.current = new RepDetector(exercise);
          poseReadyRef.current = true;
          setIsPoseReady(true);
          maybeReady();
        }
      } catch {
        if (!unmountedRef.current) {
          setPoseError('Pose detection unavailable. Camera will still display.');
          poseReadyRef.current = false;
          setIsInitializing(false);
        }
      }
    };

    const initializeCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 }
        });

        if (!unmountedRef.current && videoRef.current) {
          streamRef.current = stream;
          const video = videoRef.current;
          video.srcObject = stream;
          const markReady = () => {
            if (unmountedRef.current) return;
            cameraReadyRef.current = true;
            setIsCameraReady(true);
            maybeReady();
          };
          video.onloadeddata = markReady;
          video.onplaying = markReady;
          video.play().then(markReady).catch(() => {
            // Autoplay may be blocked; wait for user interaction.
          });
        }
      } catch {
        if (!unmountedRef.current) {
          setError('Camera access denied. Please allow camera access and refresh.');
          setIsInitializing(false);
        }
      }
    };

    await Promise.all([initializeMediaPipe(), initializeCamera()]);
  }, [exercise, videoRef]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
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
  }, []);

  return {
    initializeTracker,
    isInitializing,
    isCameraReady,
    isPoseReady,
    isReadyToStart,
    poseError,
    error,
    currentAngle,
    repCount,
    isInRep,
    isAnalyzing,
    lastResult,
    forceStartCamera,
    startDetection
  };
}
