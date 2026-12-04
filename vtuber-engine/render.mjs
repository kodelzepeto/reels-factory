import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const [projectDir, outMp4, fpsArg, modeArg] = process.argv.slice(2);
if (!projectDir || !outMp4) {
  console.error("Usage: node render.mjs <projectDir> <outMp4> [fps] [pip]");
  process.exit(1);
}

const isPip = modeArg === "pip" || process.env.VTUBER_MODE === "pip";
const W = isPip ? 640 : 720;
const H = isPip ? 760 : 1280;
const isWebm = outMp4.toLowerCase().endsWith(".webm");

const ENGINE_DIR = path.dirname(new URL(import.meta.url).pathname);
const fps = Number(fpsArg || 30);

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".vrm": "application/octet-stream",
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  let filePath = null;
  if (urlPath === "/spec_runtime.json") {
    filePath = path.join(projectDir, "spec_runtime.json");
  } else if (urlPath === "/model.vrm") {
    filePath = path.join(projectDir, "model.vrm");
  } else if (urlPath === "/" || urlPath === "/index.html") {
    filePath = path.join(ENGINE_DIR, "index.html");
  } else if (urlPath.startsWith("/node_modules/")) {
    filePath = path.join(ENGINE_DIR, urlPath);
  }
  if (!filePath || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "content-type": MIME[path.extname(filePath)] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
}).listen(0);

const port = server.address().port;

function resolveChrome() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROME_PATH,
    "/home/kodel/.cache/hyperframes/chrome/chrome-headless-shell/linux-158.0.8127.88/chrome-headless-shell-linux64/chrome-headless-shell",
    "/opt/google/chrome/chrome",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const exePath = resolveChrome();
const GL = process.env.GL === "swiftshader"
  ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  : ["--enable-gpu"];

const browser = await chromium.launch({
  ...(exePath ? { executablePath: exePath } : {}),
  args: [...GL, "--ignore-gpu-blocklist"],
});

const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on("pageerror", (e) => console.error("[vtuber-pageerror]", e.message));
await page.goto(`http://localhost:${port}/index.html${isPip ? "?mode=pip" : ""}`);
await page.waitForFunction(() => window.ready === true && typeof window.renderAt === "function", null, { timeout: 60000 });

const duration = await page.evaluate(() => window.DURATION);
const totalFrames = Math.max(1, Math.ceil(duration * fps));
console.log(`[vtuber-render] Rendering ${totalFrames} frames (${duration.toFixed(2)}s @ ${fps}fps, ${W}x${H})...`);

const ffArgs = isWebm
  ? [
      "-y", "-v", "error",
      "-f", "image2pipe", "-framerate", String(fps),
      "-c:v", "png", "-i", "-",
      "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
      "-b:v", "0", "-crf", "28", "-deadline", "realtime", "-cpu-used", "4",
      outMp4,
    ]
  : [
      "-y", "-v", "error",
      "-f", "image2pipe", "-framerate", String(fps),
      "-c:v", "png", "-i", "-",
      "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
      outMp4,
    ];

const ff = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "inherit", "inherit"] });

const t0 = Date.now();
for (let n = 0; n < totalFrames; n++) {
  await page.evaluate((t) => window.renderAt(t), n / fps);
  const buf = await page.screenshot({
    clip: { x: 0, y: 0, width: W, height: H },
    type: "png",
    omitBackground: isPip || isWebm,
  });
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  if (n % 30 === 0) {
    console.log(`frame ${n}/${totalFrames} (${((Date.now() - t0) / (n + 1)).toFixed(0)} ms/frame)`);
  }
}
ff.stdin.end();
await new Promise((r) => ff.on("close", r));
await browser.close();
server.close();
