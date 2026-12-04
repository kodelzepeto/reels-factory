#!/usr/bin/env node
/**
 * build_vtuber.mjs — 3D VTuber (Three.js + @pixiv/three-vrm) + ElevenLabs Indonesian TTS & Lip-Sync.
 *
 * Usage:
 *   node build_vtuber.mjs <spec.json>
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const ENGINE_DIR = path.dirname(new URL(import.meta.url).pathname);
const REELS_FACTORY_DIR = path.resolve(ENGINE_DIR, "..");
const DEFAULT_VRM = path.join(REELS_FACTORY_DIR, "public", "assets", "vtuber", "anime.vrm");
const OUTPUT_ROOT = "/home/kodel/claude-animation-skills/output";
const ANIM_PY = "/home/kodel/claude-animation-skills/kit/anim.py";

const DEFAULT_VOICE_ID = "FGY2WhTYpPnrIDTdsKH5";
const DEFAULT_VOICE_SETTINGS = { stability: 0.35, similarity_boost: 0.8, style: 0.65 };
const SMALL_WORDS = new Set([
  "di", "ke", "dari", "dan", "atau", "yang", "untuk", "pada", "ini", "itu",
  "dengan", "saat", "jika", "tapi", "namun", "akan", "bisa", "dalam", "oleh",
]);

function loadElevenLabsKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  for (const envPath of [path.join(REELS_FACTORY_DIR, ".env"), path.join(process.env.HOME || "/home/kodel", ".env")]) {
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*ELEVENLABS_API_KEY\s*=\s*(.+)\s*$/);
      if (m) return m[1].replace(/^["']|["']$/g, "").trim();
    }
  }
  throw new Error("ELEVENLABS_API_KEY not found in env or /home/kodel/reels-factory/.env");
}

function charToViseme(ch) {
  const c = ch.toLowerCase();
  if (c === "a") return "aa";
  if (c === "i" || c === "y") return "ih";
  if (c === "u" || c === "w") return "ou";
  if (c === "e") return "ee";
  if (c === "o") return "oh";
  if (/[bmp]/.test(c)) return null; // bilabial closure
  if (/[a-z0-9]/.test(c)) return "aa"; // subtle consonant jaw motion
  return null;
}

function parseAlignment(alignment) {
  const chars = alignment?.characters || [];
  const starts = alignment?.character_start_times_seconds || [];
  const ends = alignment?.character_end_times_seconds || [];

  const charTimings = [];
  const words = [];
  let cur = "";
  let wStart = null;
  let wEnd = null;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const s = starts[i] ?? 0;
    const e = ends[i] ?? s;
    const v = charToViseme(ch);
    if (v) charTimings.push({ s: Number(s.toFixed(3)), e: Number(e.toFixed(3)), v });

    if (/\s/.test(ch)) {
      if (cur) {
        words.push({ w: cur, s: wStart, e: wEnd });
        cur = "";
        wStart = null;
        wEnd = null;
      }
    } else {
      if (wStart === null) wStart = s;
      wEnd = e;
      cur += ch;
    }
  }
  if (cur) words.push({ w: cur, s: wStart, e: wEnd });
  return { charTimings, words };
}

function buildCaptions(words, maxW = 3, maxC = 18) {
  const groups = [];
  let cur = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    const text = cur.map((x) => x.w).join(" ");
    const stop = /[.,?!;:]$/.test(w.w);
    const dangling = SMALL_WORDS.has(w.w.toLowerCase().replace(/[.,?!;:]+$/, "")) &&
      i + 1 < words.length &&
      cur.length < maxW + 1;
    if (stop || ((cur.length >= maxW || text.length >= maxC) && !dangling)) {
      groups.push(cur);
      cur = [];
    }
  }
  if (cur.length) groups.push(cur);

  return groups.map((g, idx) => {
    const text = g.map((x) => x.w).join(" ").replace(/[.,;:]+$/, "");
    const s = Number(g[0].s.toFixed(2));
    const nextStart = idx + 1 < groups.length ? groups[idx + 1][0].s : g[g.length - 1].e + 0.35;
    const e = Number(Math.min(nextStart, g[g.length - 1].e + 0.35).toFixed(2));
    return { s, e, text };
  });
}

function buildScenesTiming(rawScenes, voiceoverText, totalDuration) {
  const list = Array.isArray(rawScenes) && rawScenes.length > 0
    ? rawScenes
    : [{ text: voiceoverText, expression: "happy" }];
  const weights = list.map((s) => Math.max(1, String(s.text || "").trim().split(/\s+/).length));
  const totalW = weights.reduce((a, b) => a + b, 0);
  let cursor = 0;
  return list.map((s, idx) => {
    const dur = (weights[idx] / totalW) * totalDuration;
    const start = Number(cursor.toFixed(2));
    const end = idx === list.length - 1 ? Number((totalDuration + 1).toFixed(2)) : Number((cursor + dur).toFixed(2));
    cursor += dur;
    return {
      start,
      end,
      expression: s.expression || "neutral",
      overlayBadge: s.overlayBadge || "CORE DEV GROUP",
      overlayTitle: s.overlayTitle || "",
      overlayCode: s.overlayCode || "",
    };
  });
}

async function synthesizeElevenLabs(text, voiceId, voiceSettings, apiKey) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", voice_settings: voiceSettings }),
  });
  if (!res.ok) {
    throw new Error(`ElevenLabs API error (${res.status}): ${(await res.text()).slice(0, 400)}`);
  }
  return res.json();
}

async function main() {
  const specArg = process.argv[2];
  if (!specArg) {
    console.error("Usage: node build_vtuber.mjs <spec.json>");
    process.exit(1);
  }
  const specPath = path.resolve(specArg);
  const spec = JSON.parse(fs.readFileSync(specPath, "utf8"));
  const rawName = String(spec.outputName || path.basename(specPath, ".json")).trim();
  const safeName = rawName.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/^-+|-+$/g, "") || "vtuber-render";

  const scenesInput = Array.isArray(spec.scenes) ? spec.scenes : [];
  const voiceoverText = String(
    spec.voiceoverText || scenesInput.map((s) => s.text || "").join(" ").trim()
  ).trim();
  if (!voiceoverText) throw new Error("spec.voiceoverText or scenes[].text is required");

  const vrmPath = spec.vrmPath && fs.existsSync(spec.vrmPath) ? spec.vrmPath : DEFAULT_VRM;
  if (!fs.existsSync(vrmPath)) throw new Error(`VRM model not found: ${vrmPath}`);

  const voiceId = String(spec.voiceId || DEFAULT_VOICE_ID).trim();
  const voiceSettings = { ...DEFAULT_VOICE_SETTINGS, ...(spec.voiceSettings || {}) };
  const apiKey = loadElevenLabsKey();

  fs.mkdirSync(OUTPUT_ROOT, { recursive: true });
  const workDir = path.join(OUTPUT_ROOT, `${safeName}-vtuber3d`);
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  fs.symlinkSync(vrmPath, path.join(workDir, "model.vrm"));

  console.log(`[vtuber-3d] Synthesizing ElevenLabs (${voiceId}, eleven_multilingual_v2)...`);
  const tts = await synthesizeElevenLabs(voiceoverText, voiceId, voiceSettings, apiKey);
  const mp3Path = path.join(workDir, "vo.mp3");
  const wavPath = path.join(workDir, "vo.wav");
  fs.writeFileSync(mp3Path, Buffer.from(tts.audio_base64, "base64"));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", mp3Path, "-ac", "1", "-ar", "44100", wavPath]);

  const { charTimings, words } = parseAlignment(tts.alignment);
  if (!words.length) throw new Error("ElevenLabs alignment returned 0 words");
  const captions = buildCaptions(words);
  const duration = Number((words[words.length - 1].e + 0.5).toFixed(2));
  const scenes = buildScenesTiming(scenesInput, voiceoverText, duration);

  fs.writeFileSync(
    path.join(workDir, "spec_runtime.json"),
    JSON.stringify({ duration, charTimings, captions, scenes }, null, 2),
    "utf8"
  );

  const silentMp4 = path.join(workDir, "silent.mp4");
  const fps = Number(spec.fps || 30);
  const tStart = Date.now();
  let r = spawnSync("node", [path.join(ENGINE_DIR, "render.mjs"), workDir, silentMp4, String(fps)], {
    cwd: ENGINE_DIR,
    env: process.env,
    stdio: "inherit",
  });
  if ((r.status !== 0 || !fs.existsSync(silentMp4)) && !process.env.GL) {
    console.log("[vtuber-3d] GPU render failed, retrying with GL=swiftshader...");
    r = spawnSync("node", [path.join(ENGINE_DIR, "render.mjs"), workDir, silentMp4, String(fps)], {
      cwd: ENGINE_DIR,
      env: { ...process.env, GL: "swiftshader" },
      stdio: "inherit",
    });
  }
  if (r.status !== 0 || !fs.existsSync(silentMp4)) {
    throw new Error(`vtuber render.mjs failed with status ${r.status}`);
  }

  const finalMp4 = path.join(OUTPUT_ROOT, `${safeName}.vtuber-3d.mp4`);
  const sheetJpg = path.join(OUTPUT_ROOT, `${safeName}.vtuber-3d.sheet.jpg`);
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", silentMp4,
    "-i", wavPath,
    "-map", "0:v", "-map", "1:a",
    "-vf", "scale=1080:1920:flags=lanczos",
    "-c:v", "libx264", "-crf", "17", "-pix_fmt", "yuv420p",
    "-af", "apad,loudnorm=I=-14:TP=-1.5",
    "-c:a", "aac", "-b:a", "192k", "-shortest",
    finalMp4,
  ]);
  execFileSync("python3", [ANIM_PY, "sheet", finalMp4, sheetJpg]);

  const elapsed = ((Date.now() - tStart) / 1000).toFixed(1);
  console.log(`done: ${finalMp4} (${elapsed}s)`);
  console.log(`sheet: ${sheetJpg}`);
}

main().catch((err) => {
  console.error("[vtuber-3d] ERROR:", err?.message || err);
  process.exit(1);
});
