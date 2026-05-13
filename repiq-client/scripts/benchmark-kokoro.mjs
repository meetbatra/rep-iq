import { performance } from 'node:perf_hooks';
import { KokoroTTS } from 'kokoro-js';

const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const VOICE = 'af_bella';
const RUNS = Number.parseInt(process.argv[2] ?? '5', 10);
const TEXT =
  process.argv.slice(3).join(' ').trim() ||
  'Keep your chest up, knees out, and drive through your heels.';

if (!Number.isFinite(RUNS) || RUNS <= 0) {
  console.error('Usage: node scripts/benchmark-kokoro.mjs <runs> [text]');
  process.exit(1);
}

const timingsMs = [];
const now = () => performance.now();

console.log(`Model: ${MODEL_ID}`);
console.log(`Voice: ${VOICE}`);
console.log(`Runs: ${RUNS}`);
console.log(`Text: "${TEXT}"`);

const loadStart = now();
const tts = await KokoroTTS.from_pretrained(MODEL_ID, {
  device: 'cpu',
  dtype: 'q8',
  progress_callback: (p) => {
    if (p?.status === 'progress' && p.total && p.loaded) {
      const percent = Math.round((p.loaded / p.total) * 100);
      process.stdout.write(`\rLoading model... ${percent}%`);
    }
  },
});
const loadEnd = now();
process.stdout.write('\n');

console.log(`Cold load time: ${(loadEnd - loadStart).toFixed(1)} ms`);

for (let i = 0; i < RUNS; i += 1) {
  const start = now();
  const output = await tts.generate(TEXT, { voice: VOICE });
  const end = now();
  const elapsed = end - start;
  timingsMs.push(elapsed);

  const audioDurationSec = output.audio.length / output.sampling_rate;
  const rtf = elapsed / (audioDurationSec * 1000);
  console.log(
    `Run ${i + 1}: ${elapsed.toFixed(1)} ms (audio ${audioDurationSec.toFixed(2)}s, RTF ${rtf.toFixed(2)}x)`,
  );
}

const sorted = [...timingsMs].sort((a, b) => a - b);
const avg = timingsMs.reduce((s, x) => s + x, 0) / timingsMs.length;
const p50 = sorted[Math.floor(sorted.length * 0.5)];
const p95 = sorted[Math.floor(sorted.length * 0.95)];
const min = sorted[0];
const max = sorted[sorted.length - 1];

console.log('\nWarm generation summary');
console.log(`avg: ${avg.toFixed(1)} ms`);
console.log(`p50: ${p50.toFixed(1)} ms`);
console.log(`p95: ${p95.toFixed(1)} ms`);
console.log(`min: ${min.toFixed(1)} ms`);
console.log(`max: ${max.toFixed(1)} ms`);
