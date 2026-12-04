#!/usr/bin/env node
/**
 * build_pip.mjs — Renders 460x540 VTuber 3D PiP video synced with public/voiceover.mp3 + alignment.json.
 * Output: public/generated/vtuber-pip.mp4
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const ENGINE_DIR = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(ENGINE_DIR, "..");
const DEFAULT_VRM = path.join(ROOT, "public", "assets", "vtuber", "anime.vrm");

function charToViseme(ch) {
  const c = ch.toLowerCase();
  if (c === "a") return "aa";
  if (c === "i" || c === "y") return "ih";
  if (c === "u" || c === "w") return "ou";
  if (c === "e") return "ee";
  if (c === "o") return "oh";
  if (/[bmp]/.test(c)) return null;
  if (/[a-z0-9]/.test(c)) return "aa";
  return null;
}

function alignmentToCharTimings(alignment) {
  const chars = alignment?.characters || [];
  const starts = alignment?.character_start_times_seconds || [];
  const ends = alignment?.character_end_times_seconds || [];
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    const v = charToViseme(chars[i]);
    if (v) out.push({ s: Number((starts[i] ?? 0).toFixed(3)), e: Number((ends[i] ?? starts[i] ?? 0).toFixed(3)), v });
  }
  return out;
}

function wordsToCharTimings(words) {
  const out = [];
  for (const w of words) {
    const text = String(w.word || "");
    if (!text) continue;
    const step = (w.end - w.start) / text.length;
    for (let i = 0; i < text.length; i++) {
      const v = charToViseme(text[i]);
      if (v) {
        const s = w.start + i * step;
        out.push({ s: Number(s.toFixed(3)), e: Number((s + step).toFixed(3)), v });
      }
    }
  }
  return out;
}

function getAudioDurationSec(mp3Path) {
  try {
    const out = execFileSync("ffprobe", [
      "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3Path,
    ], { encoding: "utf8" }).trim();
    return Number(out) || 25;
  } catch {
    return 25;
  }
}

function buildScenes(episode, totalDuration) {
  const list = Array.isArray(episode.scenes) && episode.scenes.length > 0
    ? episode.scenes
    : [{ weight: 1, expression: "happy" }];
  const weights = list.map((s) => (Number(s.weight) > 0 ? Number(s.weight) : 1));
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
      expression: s.expression || (idx === 0 ? "happy" : idx === list.length - 1 ? "relaxed" : "neutral"),
    };
  });
}

async function main() {
  const contentArg = process.argv[2] || process.env.CONTENT_FILE || "episodes/ep06-apa-itu-coredev.json";
  const contentPath = path.isAbsolute(contentArg) ? contentArg : path.resolve(ROOT, contentArg);
  const episode = fs.existsSync(contentPath) ? JSON.parse(fs.readFileSync(contentPath, "utf8")) : {};

  const publicDir = path.join(ROOT, "public");
  const mp3Path = path.join(publicDir, "voiceover.mp3");
  const alignPath = path.join(publicDir, "alignment.json");
  const subPath = path.join(publicDir, "subtitles.json");

  let charTimings = [];
  if (fs.existsSync(alignPath)) {
    charTimings = alignmentToCharTimings(JSON.parse(fs.readFileSync(alignPath, "utf8")));
  } else if (fs.existsSync(subPath)) {
    charTimings = wordsToCharTimings(JSON.parse(fs.readFileSync(subPath, "utf8")));
  }

  const duration = fs.existsSync(mp3Path) ? getAudioDurationSec(mp3Path) + 0.8 : 25;
  const scenes = buildScenes(episode, duration);

  const generatedDir = path.join(publicDir, "generated");
  const workDir = path.join(generatedDir, ".vtuber-pip-work");
  fs.rmSync(workDir, { recursive: true, force: true });
  fs.mkdirSync(workDir, { recursive: true });
  fs.symlinkSync(DEFAULT_VRM, path.join(workDir, "model.vrm"));
  fs.writeFileSync(path.join(workDir, "spec_runtime.json"), JSON.stringify({ duration, charTimings, captions: [], scenes }), "utf8");

  const outWebm = path.join(generatedDir, "vtuber-pip.webm");
  const env = { ...process.env };
  if (!env.GL) env.GL = "swiftshader";

  console.log(`[vtuber-pip] Rendering 640x760 transparent VTuber PiP (${duration.toFixed(2)}s @ 30fps)...`);
  const r = spawnSync("node", [path.join(ENGINE_DIR, "render.mjs"), workDir, outWebm, "30", "pip"], {
    cwd: ENGINE_DIR,
    env,
    stdio: "inherit",
  });
  if (r.status !== 0 || !fs.existsSync(outWebm)) {
    throw new Error(`vtuber-pip render failed with status ${r.status}`);
  }
  console.log(`[vtuber-pip] Saved ${outWebm}`);
}

main().catch((err) => {
  console.error("[vtuber-pip] ERROR:", err?.message || err);
  process.exit(1);
});
