import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const MODEL_ID = 'eleven_multilingual_v2';
const DEFAULT_VOICE_ID = 'TX3LPaxmHKxFdv7VOQHJ';
const DEFAULT_VOICE_SETTINGS = {
  stability: 0.55,
  similarity_boost: 0.78,
  style: 0.12,
  use_speaker_boost: true,
  speed: 0.94,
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

function alignmentToWords(alignment) {
  if (
    !alignment ||
    !Array.isArray(alignment.characters) ||
    !Array.isArray(alignment.character_start_times_seconds) ||
    !Array.isArray(alignment.character_end_times_seconds)
  ) {
    return [];
  }

  const {
    characters,
    character_start_times_seconds: starts,
    character_end_times_seconds: ends,
  } = alignment;

  const words = [];
  let currentWord = '';
  let wordStart = null;
  let wordEnd = null;

  for (let i = 0; i < characters.length; i++) {
    const ch = characters[i];
    const start = starts[i];
    const end = ends[i];

    if (ch === ' ' || ch === '\n' || ch === '\r' || ch === '\t') {
      if (currentWord.length > 0 && wordStart !== null && wordEnd !== null) {
        words.push({
          word: currentWord,
          start: Number(wordStart.toFixed(3)),
          end: Number(wordEnd.toFixed(3)),
        });
      }
      currentWord = '';
      wordStart = null;
      wordEnd = null;
    } else {
      if (currentWord.length === 0) {
        wordStart = start;
      }
      currentWord += ch;
      wordEnd = end;
    }
  }

  if (currentWord.length > 0 && wordStart !== null && wordEnd !== null) {
    words.push({
      word: currentWord,
      start: Number(wordStart.toFixed(3)),
      end: Number(wordEnd.toFixed(3)),
    });
  }

  return words;
}

function getAudioDurationSec(audioPath) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audioPath],
      { encoding: 'utf8' }
    ).trim();
    const sec = Number(out);
    return Number.isFinite(sec) && sec > 0 ? sec : 60;
  } catch {
    return 60;
  }
}

function buildLocalTimingFromScript(scriptText, totalDurationSec) {
  const tokens = String(scriptText || '').trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { words: [], alignment: { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] } };
  }

  const startOffset = 0.25;
  const usableDur = Math.max(1, totalDurationSec - 0.65);
  const weights = tokens.map((w) => {
    const base = Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length);
    const pause = /[.?!]$/.test(w) ? 4.5 : /[,;:]$/.test(w) ? 2.2 : 0.6;
    return base + pause;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const words = [];
  const characters = [];
  const character_start_times_seconds = [];
  const character_end_times_seconds = [];

  let cursor = startOffset;
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    const slotDur = (weights[i] / totalWeight) * usableDur;
    const pauseTail = /[.?!]$/.test(w) ? 0.22 : /[,;:]$/.test(w) ? 0.10 : 0.04;
    const speakDur = Math.max(0.08, slotDur - Math.min(pauseTail, slotDur * 0.35));
    const wStart = cursor;
    const wEnd = cursor + speakDur;

    words.push({
      word: w,
      start: Number(wStart.toFixed(3)),
      end: Number(wEnd.toFixed(3)),
    });

    const charStep = speakDur / Math.max(1, w.length);
    for (let j = 0; j < w.length; j++) {
      const cs = wStart + j * charStep;
      const ce = cs + charStep;
      characters.push(w[j]);
      character_start_times_seconds.push(Number(cs.toFixed(3)));
      character_end_times_seconds.push(Number(ce.toFixed(3)));
    }
    if (i < tokens.length - 1) {
      characters.push(' ');
      character_start_times_seconds.push(Number(wEnd.toFixed(3)));
      character_end_times_seconds.push(Number((cursor + slotDur).toFixed(3)));
    }

    cursor += slotDur;
  }

  return {
    words,
    alignment: { characters, character_start_times_seconds, character_end_times_seconds },
  };
}

async function main() {
  const rootDir = process.cwd();
  loadDotEnv(path.join(rootDir, '.env'));

  const requestedContent = process.argv[2] || process.env.CONTENT_FILE || './content.json';
  const contentPath = path.isAbsolute(requestedContent)
    ? requestedContent
    : path.resolve(rootDir, requestedContent);
  if (!fs.existsSync(contentPath)) {
    console.warn(`[voice:generate] ${requestedContent} not found, skipping voiceover.`);
    process.exit(0);
  }

  const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  const voiceoverScript = (content.voiceoverScript || '').trim();
  const voiceId = (content.voiceId || DEFAULT_VOICE_ID).trim();
  const voiceSettings = {
    ...DEFAULT_VOICE_SETTINGS,
    ...(content.voiceSettings && typeof content.voiceSettings === 'object'
      ? content.voiceSettings
      : {}),
  };
  const apiKey = process.env.ELEVENLABS_API_KEY;

  const publicDir = path.join(rootDir, 'public');
  const audioPath = path.join(publicDir, 'voiceover.mp3');
  const subtitlesPath = path.join(publicDir, 'subtitles.json');
  const alignmentPath = path.join(publicDir, 'alignment.json');
  const hashPath = path.join(publicDir, '.voice-hash');

  const localVoiceRel = typeof content.voiceFile === 'string' ? content.voiceFile.trim() : '';
  const localVoicePath = localVoiceRel ? path.join(publicDir, localVoiceRel) : '';
  const useExisting = process.env.USE_EXISTING_VOICE === 'true' || (localVoicePath && fs.existsSync(localVoicePath));

  if (useExisting) {
    fs.mkdirSync(publicDir, { recursive: true });
    if (localVoicePath && fs.existsSync(localVoicePath)) {
      fs.copyFileSync(localVoicePath, audioPath);
    }
    if (!fs.existsSync(audioPath)) {
      console.error('[voice:generate] USE_EXISTING_VOICE is active but public/voiceover.mp3 is missing.');
      process.exit(1);
    }
    const durationSec = getAudioDurationSec(audioPath);
    const { words, alignment } = buildLocalTimingFromScript(voiceoverScript, durationSec);
    fs.writeFileSync(subtitlesPath, `${JSON.stringify(words, null, 2)}\n`);
    fs.writeFileSync(alignmentPath, `${JSON.stringify(alignment)}\n`);
    console.log(
      `[voice:generate] Using local audio (${durationSec.toFixed(2)}s); generated subtitles.json (${words.length} words) & alignment.json without calling ElevenLabs API.`
    );
    process.exit(0);
  }

  if (!voiceoverScript) {
    console.warn('[voice:generate] voiceoverScript is empty, skipping voiceover.');
    process.exit(0);
  }

  if (!apiKey) {
    console.warn('[voice:generate] ELEVENLABS_API_KEY is not set, skipping voiceover.');
    process.exit(0);
  }

  const hash = crypto
    .createHash('sha256')
    .update(`v4-story-timestamps:${voiceoverScript}|${voiceId}|${MODEL_ID}|${JSON.stringify(voiceSettings)}`)
    .digest('hex');

  if (
    fs.existsSync(audioPath) &&
    fs.existsSync(subtitlesPath) &&
    fs.existsSync(alignmentPath) &&
    fs.existsSync(hashPath) &&
    fs.readFileSync(hashPath, 'utf8').trim() === hash
  ) {
    console.log('[voice:generate] Cache hit (.voice-hash matches). Skipping API call.');
    process.exit(0);
  }

  console.log(
    `[voice:generate] Generating voiceover + timestamps via ElevenLabs (voiceId=${voiceId})...`
  );

  async function requestVoice(settings) {
    return fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model_id: MODEL_ID,
          text: voiceoverScript,
          voice_settings: settings,
        }),
      }
    );
  }

  let response = await requestVoice(voiceSettings);
  if (!response.ok && (response.status === 400 || response.status === 422) && 'speed' in voiceSettings) {
    console.warn('[voice:generate] ElevenLabs rejected voice setting speed; retrying once without speed.');
    const { speed: _speed, ...fallbackSettings } = voiceSettings;
    response = await requestVoice(fallbackSettings);
  }

  if (!response.ok) {
    const errText = await response.text();
    console.error(`[voice:generate] ElevenLabs API error (${response.status}): ${errText}`);
    process.exit(1);
  }

  const data = await response.json();
  if (!data.audio_base64) {
    console.error('[voice:generate] Missing audio_base64 in ElevenLabs response.');
    process.exit(1);
  }

  const audioBuffer = Buffer.from(data.audio_base64, 'base64');
  const alignment = data.alignment || data.normalized_alignment;
  const words = alignmentToWords(alignment);

  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(audioPath, audioBuffer);
  fs.writeFileSync(subtitlesPath, `${JSON.stringify(words, null, 2)}\n`);
  fs.writeFileSync(alignmentPath, `${JSON.stringify(alignment || {})}\n`);
  fs.writeFileSync(hashPath, `${hash}\n`);

  const sizeKb = (fs.statSync(audioPath).size / 1024).toFixed(1);
  console.log(
    `[voice:generate] Saved public/voiceover.mp3 (${sizeKb} KB) and public/subtitles.json (${words.length} words).`
  );
}

main().catch((err) => {
  console.error('[voice:generate] Unexpected error:', err);
  process.exit(1);
});
