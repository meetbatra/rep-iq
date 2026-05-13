import { KokoroTTS } from 'kokoro-js';

let tts: KokoroTTS | null = null;
const workerScope = self as typeof globalThis;
let loadPromise: Promise<void> | null = null;
let primePromise: Promise<void> | null = null;

const MAX_CACHE_ENTRIES = 80;
const audioCache = new Map<string, { audioData: Float32Array; sampleRate: number }>();

const DEFAULT_SPEED = 1.1;

type WorkerRequest =
  | { type: 'ensure-ready' }
  | { type: 'speak'; text: string }
  | { type: 'prime'; cues: string[] };

function normalizeKey(text: string) {
  return text.trim().toLowerCase();
}

function setCache(text: string, audioData: Float32Array, sampleRate: number) {
  const key = normalizeKey(text);
  if (!key) return;

  if (audioCache.has(key)) {
    audioCache.delete(key);
  }

  audioCache.set(key, { audioData, sampleRate });

  if (audioCache.size > MAX_CACHE_ENTRIES) {
    const firstKey = audioCache.keys().next().value;
    if (firstKey) audioCache.delete(firstKey);
  }
}

async function synthesize(text: string) {
  if (!tts) {
    throw new Error('Model not available.');
  }

  const output = await tts.generate(text, { voice: 'af_bella', speed: DEFAULT_SPEED });
  const audioData = new Float32Array(output.audio);
  const sampleRate = output.sampling_rate;
  setCache(text, audioData, sampleRate);
  return { audioData, sampleRate };
}

async function ensureReady() {
  if (tts) {
    workerScope.postMessage({ type: 'ready' });
    return;
  }

  if (!loadPromise) {
    loadPromise = (async () => {
      const isWebGPUAvailable = typeof navigator !== 'undefined' && 'gpu' in navigator;

      const progress_callback = (info: { status?: string; loaded?: number; total?: number; progress?: number }) => {
        if (info.status === 'progress') {
          if (typeof info.progress === 'number') {
            workerScope.postMessage({ type: 'loading', progress: Math.round(info.progress) });
            return;
          }
          if (info.total && info.loaded) {
            const progress = Math.round((info.loaded / info.total) * 100);
            workerScope.postMessage({ type: 'loading', progress });
          }
        }
      };

      if (isWebGPUAvailable) {
        try {
          tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
            dtype: 'fp32',
            device: 'webgpu',
            progress_callback,
          });
          return;
        } catch {
          // Fall back to WASM below.
        }
      }

      tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback,
      });
    })();
  }

  try {
    await loadPromise;
    workerScope.postMessage({ type: 'ready' });
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    });
    loadPromise = null;
  }
}

async function speak(text: string) {
  if (!tts) {
    await ensureReady();
  }

  if (!tts) {
    workerScope.postMessage({ type: 'error', message: 'Model not available.' });
    return;
  }

  const cleaned = text.trim();
  if (!cleaned) {
    workerScope.postMessage({ type: 'error', message: 'Empty text.' });
    return;
  }

  const cached = audioCache.get(normalizeKey(cleaned));
  if (cached) {
    workerScope.postMessage({
      type: 'audio',
      audioData: new Float32Array(cached.audioData),
      sampleRate: cached.sampleRate,
    });
    return;
  }

  try {
    const { audioData, sampleRate } = await synthesize(cleaned);
    workerScope.postMessage({ type: 'audio', audioData, sampleRate });
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

async function prime(cues: string[]) {
  if (!cues.length) return;
  if (!tts) {
    await ensureReady();
  }
  if (!tts) return;

  if (primePromise) {
    await primePromise;
    return;
  }

  primePromise = (async () => {
    for (const cue of cues) {
      const cleaned = cue.trim();
      if (!cleaned) continue;
      if (audioCache.has(normalizeKey(cleaned))) continue;
      try {
        await synthesize(cleaned);
      } catch {
        // Priming failures should never block runtime cues.
      }
    }
  })();

  try {
    await primePromise;
  } finally {
    primePromise = null;
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  if (message.type === 'ensure-ready') {
    void ensureReady();
    return;
  }

  if (message.type === 'prime') {
    void prime(message.cues);
    return;
  }

  if (message.type === 'speak') {
    void speak(message.text);
  }
});
