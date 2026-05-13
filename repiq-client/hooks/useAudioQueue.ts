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

const PRIMED_CUES = [
  'Go deeper',
  'Core tight',
  'Knees out',
  'Back straight',
  'Drive up',
  'Drive through your heels',
  'Full extension',
  'Control the descent',
  'Elbows tucked',
  'Nice rep',
  'Slow down',
  'Keep breathing',
];

function normalizeCue(text: string): string {
  const raw = text.trim();
  if (!raw) return '';

  // Keep tiny cues unchanged.
  if (raw.length <= 28) return raw;

  const lower = raw.toLowerCase();

  if (lower.includes('deeper')) return 'Go deeper';
  if (lower.includes('core') || lower.includes('brace')) return 'Core tight';
  if (lower.includes('knee')) return 'Knees out';
  if (lower.includes('heel')) return 'Drive through your heels';
  if (lower.includes('back') || lower.includes('spine') || lower.includes('chest up')) return 'Back straight';
  if (lower.includes('elbow')) return 'Elbows tucked';
  if (lower.includes('full extension') || lower.includes('lockout')) return 'Full extension';
  if (lower.includes('slow') || lower.includes('tempo') || lower.includes('control')) return 'Control the descent';

  // Generic fallback: first short clause only.
  const firstClause = raw.split(/[.,;:!?]/)[0]?.trim() ?? raw;
  const words = firstClause.split(/\s+/).slice(0, 6);
  return words.join(' ');
}

export function useKokoroTTS(): UseKokoroTTSReturn {
  const workerRef = useRef<Worker | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const [ttsStatus, setTtsStatus] = useState<TTSStatus>('idle');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const ttsStatusRef = useRef<TTSStatus>('idle');

  // Queue of pending text strings, and a flag for whether audio is playing
  const audioQueueRef = useRef<string[]>([]);
  const isPlayingRef = useRef(false);
  const loadRequestedRef = useRef(false);
  const hasPrimedRef = useRef(false);

  const setStatus = useCallback((status: TTSStatus) => {
    ttsStatusRef.current = status;
    setTtsStatus(status);
  }, []);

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

  const primeFrequentCues = useCallback(() => {
    if (hasPrimedRef.current) return;
    hasPrimedRef.current = true;
    workerRef.current?.postMessage({ type: 'prime', cues: PRIMED_CUES });
  }, []);

  // ── Audio playback via Web Audio API ─────────────────────────────────────
  const playNextFromQueue = useCallback(() => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) return;
    if (!workerRef.current) return;

    const status = ttsStatusRef.current;
    if (status !== 'ready') {
      if (status === 'idle' || status === 'error') {
        postEnsureReady();
        setStatus('loading');
      }
      return;
    }

    const text = audioQueueRef.current.shift();
    if (!text) return;

    isPlayingRef.current = true;
    workerRef.current.postMessage({ type: 'speak', text });
  }, [postEnsureReady, setStatus]);

  const playAudioBuffer = useCallback((audioData: Float32Array, sampleRate: number) => {
    const ctx = getOrCreateAudioContext();

    // Create an AudioBuffer from raw PCM Float32 data.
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
          setStatus('loading');
          setLoadingProgress(data.progress);
          break;

        case 'ready':
          setTtsError(null);
          setStatus('ready');
          setLoadingProgress(100);
          primeFrequentCues();
          playNextFromQueue();
          break;

        case 'audio':
          // Worker synthesized audio — play it.
          playAudioBuffer(data.audioData, data.sampleRate);
          break;

        case 'error':
          console.error('[KokoroTTS Worker]', data.message);
          setTtsError(data.message ?? 'Unknown TTS error');
          setStatus('error');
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
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {
          // Ignore: context may already be closed by browser/runtime.
        });
      }
    };
  }, [playAudioBuffer, playNextFromQueue, primeFrequentCues, setStatus]);

  // ── Public API ────────────────────────────────────────────────────────────
  const ensureReady = useCallback(() => {
    const status = ttsStatusRef.current;
    if (status !== 'ready' && status !== 'loading') {
      setStatus('loading');
      setLoadingProgress(0);
      setTtsError(null);
    }
    if (status !== 'ready') {
      postEnsureReady();
    }
  }, [postEnsureReady, setStatus]);

  const queueAudio = useCallback((text: string) => {
    const normalized = normalizeCue(text);
    if (!normalized) return;
    audioQueueRef.current.push(normalized);
    playNextFromQueue();
  }, [playNextFromQueue]);

  return { ttsStatus, loadingProgress, ttsError, ensureReady, unlockAudio, queueAudio };
}
