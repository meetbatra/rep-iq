/**
 * useKokoroTTS.ts
 *
 * React hook that manages the Kokoro TTS Web Worker and an audio queue.
 *
 * How it works:
 *  1. On mount, the hook spawns the tts.worker.ts Web Worker.
 *  2. Call `ensureReady()` during the session countdown to pre-warm Kokoro.
 *     Model assets are cached by Transformers.js browser cache after first download —
 *     subsequent loads are instant.
 *  3. Call `queueAudio(text)` whenever you want spoken coaching cues.
 *     Audio is generated locally — no network call, no API key needed.
 *
 * Audio playback uses the Web Audio API to render the raw Float32 PCM data
 * returned by the worker.
 */

import { useEffect, useRef, useCallback, useState } from 'react';

export type TTSStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface UseKokoroTTSReturn {
  /** Current state of the TTS engine */
  ttsStatus: TTSStatus;
  /** Download progress 0–100 (only meaningful while status === 'loading') */
  loadingProgress: number;
  /** Last worker/model error message */
  ttsError: string | null;
  /** Tell the worker to begin loading/warming the model */
  ensureReady: () => void;
  /** Resume/unlock Web Audio from a user gesture */
  unlockAudio: () => Promise<void>;
  /** Queue a short string to be spoken as soon as the previous cue finishes */
  queueAudio: (text: string) => void;
}

export function useKokoroTTS(): UseKokoroTTSReturn {
  const workerRef = useRef<Worker | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const [ttsStatus, setTtsStatus] = useState<TTSStatus>('idle');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [ttsError, setTtsError] = useState<string | null>(null);

  // Queue of pending text strings, and a flag for whether audio is playing
  const audioQueueRef = useRef<string[]>([]);
  const isPlayingRef = useRef(false);
  const loadRequestedRef = useRef(false);

  const getOrCreateAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    return audioContextRef.current;
  }, []);

  const unlockAudio = useCallback(async () => {
    const ctx = getOrCreateAudioContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }, [getOrCreateAudioContext]);

  const postEnsureReady = useCallback(() => {
    loadRequestedRef.current = true;
    workerRef.current?.postMessage({ type: 'ensure-ready' });
  }, []);

  // ── Audio playback via Web Audio API ─────────────────────────────────────
  const playNextFromQueue = useCallback(() => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) return;
    if (!workerRef.current) return;

    if (ttsStatus !== 'ready') {
      if (ttsStatus === 'idle' || ttsStatus === 'error') {
        postEnsureReady();
        setTtsStatus('loading');
      }
      return;
    }

    const text = audioQueueRef.current.shift();
    if (!text) return;

    isPlayingRef.current = true;
    workerRef.current.postMessage({ type: 'speak', text });
  }, [postEnsureReady, ttsStatus]);

  const playAudioBuffer = useCallback((audioData: Float32Array, sampleRate: number) => {
    const ctx = getOrCreateAudioContext();

    // Create an AudioBuffer from the raw PCM Float32Array from Kokoro
    const buffer = ctx.createBuffer(1, audioData.length, sampleRate);
    buffer.copyToChannel(Float32Array.from(audioData), 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    source.onended = () => {
      isPlayingRef.current = false;
      playNextFromQueue();
    };

    source.start();
  }, [getOrCreateAudioContext, playNextFromQueue]);

  // ── Worker lifecycle ──────────────────────────────────────────────────────
  useEffect(() => {
    // Spawn the worker using Next.js / Webpack 5 worker syntax
    const worker = new Worker(new URL('./tts.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event) => {
      const data = event.data;

      switch (data.type) {
        case 'loading':
          setTtsError(null);
          setTtsStatus('loading');
          setLoadingProgress(data.progress);
          break;

        case 'ready':
          setTtsError(null);
          setTtsStatus('ready');
          setLoadingProgress(100);
          playNextFromQueue();
          break;

        case 'audio':
          // Worker transferred the buffer — play it
          playAudioBuffer(data.audioData, data.sampleRate);
          break;

        case 'error':
          console.error('[KokoroTTS Worker]', data.message);
          setTtsError(data.message ?? 'Unknown TTS error');
          setTtsStatus('error');
          isPlayingRef.current = false;
          playNextFromQueue();
          break;
      }
    };

    workerRef.current = worker;
    if (loadRequestedRef.current) {
      worker.postMessage({ type: 'ensure-ready' });
    }

    return () => {
      worker.terminate();
      audioContextRef.current?.close();
    };
  }, [playAudioBuffer, playNextFromQueue]);

  // ── Public API ────────────────────────────────────────────────────────────
  const ensureReady = useCallback(() => {
    if (ttsStatus !== 'ready' && ttsStatus !== 'loading') {
      setTtsStatus('loading');
      setLoadingProgress(0);
      setTtsError(null);
    }
    if (ttsStatus !== 'ready') {
      postEnsureReady();
    }
  }, [postEnsureReady, ttsStatus]);

  const queueAudio = useCallback((text: string) => {
    audioQueueRef.current.push(text);
    playNextFromQueue();
  }, [playNextFromQueue]);

  return { ttsStatus, loadingProgress, ttsError, ensureReady, unlockAudio, queueAudio };
}
