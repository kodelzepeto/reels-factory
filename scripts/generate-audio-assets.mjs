import fs from 'node:fs';
import path from 'node:path';

const SAMPLE_RATE = 44100;

function writeWav16BitMono(filePath, samples) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

function triangleWave(phase) {
  const t = phase - Math.floor(phase);
  return 4 * Math.abs(t - 0.5) - 1;
}

function generateBgmSamples() {
  const durationSec = 20;
  const totalSamples = SAMPLE_RATE * durationSec;
  const samples = new Float32Array(totalSamples);

  // Warm lo-fi/tech 4-chord progression (5s each = 20s seamless loop):
  // Am9 -> Fmaj7 -> Cmaj7 -> G6
  const chords = [
    { bass: 110.0, notes: [220.0, 261.63, 329.63, 392.0, 493.88] },
    { bass: 87.31, notes: [174.61, 220.0, 261.63, 329.63] },
    { bass: 130.81, notes: [261.63, 329.63, 392.0, 493.88] },
    { bass: 98.0, notes: [196.0, 246.94, 293.66, 329.63] },
  ];

  const chordDuration = 5;
  const chordSamples = SAMPLE_RATE * chordDuration;
  const fadeSamples = Math.floor(SAMPLE_RATE * 0.6);

  for (let i = 0; i < totalSamples; i++) {
    const chordIdx = Math.min(chords.length - 1, Math.floor(i / chordSamples));
    const localIdx = i % chordSamples;
    const chord = chords[chordIdx];

    let env = 1;
    if (localIdx < fadeSamples) {
      env = localIdx / fadeSamples;
    } else if (localIdx > chordSamples - fadeSamples) {
      env = (chordSamples - localIdx) / fadeSamples;
    }

    const t = i / SAMPLE_RATE;
    let pad = 0;
    for (const freq of chord.notes) {
      const sine = Math.sin(2 * Math.PI * freq * t);
      const tri = triangleWave(freq * t);
      pad += sine * 0.7 + tri * 0.3;
    }
    pad /= chord.notes.length;

    const subBass = Math.sin(2 * Math.PI * chord.bass * t) * 0.35;
    samples[i] = (pad * 0.65 + subBass) * env;
  }

  // Gentle single-pole low-pass smoothing
  let prev = 0;
  const alpha = 0.18;
  for (let i = 0; i < totalSamples; i++) {
    prev = prev + alpha * (samples[i] - prev);
    samples[i] = prev;
  }

  // Normalize peak to -6 dB (~0.501)
  let maxAbs = 0;
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.abs(samples[i]);
    if (a > maxAbs) maxAbs = a;
  }
  const targetPeak = 0.501;
  if (maxAbs > 0) {
    const gain = targetPeak / maxAbs;
    for (let i = 0; i < totalSamples; i++) {
      samples[i] *= gain;
    }
  }

  return samples;
}

function generateWhooshSamples() {
  const durationSec = 0.28;
  const totalSamples = Math.floor(SAMPLE_RATE * durationSec);
  const samples = new Float32Array(totalSamples);

  // Deterministic pseudo-random noise
  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  let lp = 0;
  for (let i = 0; i < totalSamples; i++) {
    const progress = i / totalSamples;
    // Fast fade-in, natural fade-out
    const env =
      progress < 0.18
        ? progress / 0.18
        : Math.pow(1 - (progress - 0.18) / 0.82, 1.8);

    // Sweeping low-pass filter
    const alpha = 0.04 + 0.28 * Math.sin(Math.PI * progress);
    lp = lp + alpha * (nextRand() - lp);
    samples[i] = lp * env * 0.7;
  }

  return samples;
}

function main() {
  const force = process.argv.includes('--force');
  const audioDir = path.join(process.cwd(), 'public', 'audio');
  const bgmPath = path.join(audioDir, 'bgm-default.wav');
  const whooshPath = path.join(audioDir, 'whoosh.wav');

  if (force || !fs.existsSync(bgmPath)) {
    writeWav16BitMono(bgmPath, generateBgmSamples());
    const kb = (fs.statSync(bgmPath).size / 1024).toFixed(1);
    console.log(`[audio:assets] Generated public/audio/bgm-default.wav (${kb} KB)`);
  } else {
    console.log('[audio:assets] public/audio/bgm-default.wav exists, skipping.');
  }

  if (force || !fs.existsSync(whooshPath)) {
    writeWav16BitMono(whooshPath, generateWhooshSamples());
    const kb = (fs.statSync(whooshPath).size / 1024).toFixed(1);
    console.log(`[audio:assets] Generated public/audio/whoosh.wav (${kb} KB)`);
  } else {
    console.log('[audio:assets] public/audio/whoosh.wav exists, skipping.');
  }
}

main();
