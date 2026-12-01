import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MODEL_ID = 'eleven_multilingual_v2';
const DEFAULT_VOICE_ID = 'TX3LPaxmHKxFdv7VOQHJ';
const DEFAULT_VOICE_SETTINGS = {
  stability: 0.45,
  similarity_boost: 0.78,
  style: 0.2,
  use_speaker_boost: true,
};

function loadDotEnv(envPath) {
  if (process.env.ELEVENLABS_API_KEY || !fs.existsSync(envPath)) {
    return;
  }
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  const rootDir = process.cwd();
  loadDotEnv(path.join(rootDir, '.env'));

  const contentPath = path.join(rootDir, 'content.json');
  if (!fs.existsSync(contentPath)) {
    console.warn('[voice:generate] content.json not found, skipping voiceover.');
    process.exit(0);
  }

  const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  const voiceoverScript = (content.voiceoverScript || '').trim();
  const voiceId = (content.voiceId || DEFAULT_VOICE_ID).trim();
  const voiceSettings = content.voiceSettings || DEFAULT_VOICE_SETTINGS;
  const apiKey = process.env.ELEVENLABS_API_KEY;

  if (!voiceoverScript) {
    console.warn('[voice:generate] voiceoverScript is empty, skipping voiceover.');
    process.exit(0);
  }

  if (!apiKey) {
    console.warn('[voice:generate] ELEVENLABS_API_KEY is not set, skipping voiceover.');
    process.exit(0);
  }

  const publicDir = path.join(rootDir, 'public');
  const audioPath = path.join(publicDir, 'voiceover.mp3');
  const hashPath = path.join(publicDir, '.voice-hash');

  const hash = crypto
    .createHash('sha256')
    .update(`${voiceoverScript}|${voiceId}|${MODEL_ID}`)
    .digest('hex');

  if (
    fs.existsSync(audioPath) &&
    fs.existsSync(hashPath) &&
    fs.readFileSync(hashPath, 'utf8').trim() === hash
  ) {
    console.log('[voice:generate] Cache hit (.voice-hash matches). Skipping API call.');
    process.exit(0);
  }

  console.log(`[voice:generate] Generating voiceover via ElevenLabs (voiceId=${voiceId})...`);
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        model_id: MODEL_ID,
        text: voiceoverScript,
        voice_settings: voiceSettings,
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    console.error(`[voice:generate] ElevenLabs API error (${response.status}): ${errText}`);
    process.exit(1);
  }

  const arrayBuffer = await response.arrayBuffer();
  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(audioPath, Buffer.from(arrayBuffer));
  fs.writeFileSync(hashPath, `${hash}\n`);

  const sizeKb = ( fs.statSync(audioPath).size / 1024 ).toFixed(1);
  console.log(`[voice:generate] Saved public/voiceover.mp3 (${sizeKb} KB) and updated public/.voice-hash.`);
}

main().catch((err) => {
  console.error('[voice:generate] Unexpected error:', err);
  process.exit(1);
});
