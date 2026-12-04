import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const VTUBER_PLAYWRIGHT = path.join(ROOT, 'vtuber-engine', 'node_modules', 'playwright');
const { chromium } = require(fs.existsSync(VTUBER_PLAYWRIGHT) ? VTUBER_PLAYWRIGHT : 'playwright');

const SITES = [
  { key: 'coredev', title: 'Core Dev Group', url: 'https://kodelz.vercel.app' },
  { key: 'coretrace', title: 'CoreTrace', url: 'https://core-trace.vercel.app' },
  { key: 'corecod', title: 'CoreCOD', url: 'https://core-cod.vercel.app' },
  { key: 'corepos', title: 'CorePOS', url: 'https://core-dev-pos.vercel.app' },
  { key: 'logikode', title: 'LogiKode', url: 'https://logi-kode.vercel.app' },
  { key: 'evspecs', title: 'EV-Specs', url: 'https://ev-specs.vercel.app' },
];

const OUT_DIR = path.join(ROOT, 'public', 'generated', 'web-demos');
const LOCAL_ASSETS_DIR = path.join(ROOT, 'public', 'assets', 'web-demos');
const TMP_VIDEO_DIR = path.join(OUT_DIR, '.tmp-videos');

const CF_MARKERS = [
  'performing security verification',
  'just a moment',
  'verify you are human',
  'checking your browser',
];

async function isCloudflareChallenge(page) {
  try {
    const title = (await page.title()).toLowerCase();
    const text = (await page.evaluate(() => document.body?.innerText || '')).toLowerCase();
    return CF_MARKERS.some((m) => title.includes(m) || text.includes(m));
  } catch {
    return false;
  }
}

function findLocalDemoAsset(key) {
  for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
    const p = path.join(LOCAL_ASSETS_DIR, `${key}${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function resolveChrome() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROME_PATH,
    '/home/kodel/.cache/hyperframes/chrome/chrome-headless-shell/linux-158.0.8127.88/chrome-headless-shell-linux64/chrome-headless-shell',
    '/opt/google/chrome/chrome',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

async function captureSite(browser, site) {
  const pngPath = path.join(OUT_DIR, `${site.key}.png`);
  const mp4Path = path.join(OUT_DIR, `${site.key}.mp4`);
  const context = await browser.newContext({
    viewport: { width: 1080, height: 1100 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    recordVideo: { dir: TMP_VIDEO_DIR, size: { width: 1080, height: 1100 } },
  });
  const tRecStart = Date.now();
  const page = await context.newPage();
  let ok = false;
  let trimSec = 0;

  try {
    console.log(`[web-demos] Capturing ${site.title} (${site.url})...`);
    await page.setContent('<html><body style="margin:0;background:#0b1120;"></body></html>');
    try {
      await page.goto(site.url, { waitUntil: 'networkidle', timeout: 22000 });
    } catch {
      await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    }
    await page.evaluate(() => document.fonts?.ready).catch(() => {});
    await page.waitForTimeout(2500);

    if (await isCloudflareChallenge(page)) {
      throw new Error('Cloudflare challenge blocked live capture');
    }

    const textLen = await page.evaluate(() => (document.body?.innerText || '').trim().length).catch(() => 0);
    if (textLen <= 20) {
      throw new Error(`Page content too short (${textLen} chars)`);
    }

    await page.screenshot({ path: pngPath });
    trimSec = Math.max(0, (Date.now() - tRecStart) / 1000);

    // Smooth scroll down for a ~3.8-second live web demo clip
    for (let step = 1; step <= 6; step++) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'smooth' }), step * 260);
      await page.waitForTimeout(600);
    }
    ok = true;
  } catch (err) {
    console.warn(`[web-demos] Fallback triggered for ${site.url}: ${err?.message || err}`);
    const localAsset = findLocalDemoAsset(site.key);
    if (localAsset) {
      fs.copyFileSync(localAsset, pngPath);
    } else {
      try {
        await page.setContent(`
          <html><body style="margin:0;width:1080px;height:1100px;background:radial-gradient(circle at 30% 20%,#1e293b 0%,#0b1120 55%,#050811 100%);color:#f8fafc;font-family:system-ui;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;">
            <div style="font-size:28px;color:#38bdf8;font-weight:700;letter-spacing:3px;">CORE DEV GROUP</div>
            <div style="font-size:64px;font-weight:900;margin-top:16px;">${site.title}</div>
            <div style="font-size:28px;color:#94a3b8;margin-top:12px;">${site.url}</div>
          </body></html>
        `);
        await page.screenshot({ path: pngPath });
      } catch {
        // ignore
      }
    }
  }

  const video = page.video();
  await context.close();

  if (video && ok) {
    try {
      const webmPath = await video.path();
      if (webmPath && fs.existsSync(webmPath)) {
        execFileSync('ffmpeg', [
          '-y', '-v', 'error',
          '-ss', trimSec.toFixed(2),
          '-i', webmPath,
          '-r', '30',
          '-vf', 'scale=1080:1100:force_original_aspect_ratio=decrease,pad=1080:1100:(ow-iw)/2:(oh-ih)/2:color=#0b1120',
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p',
          '-an',
          mp4Path,
        ]);
        fs.rmSync(webmPath, { force: true });
      }
    } catch (err) {
      console.warn(`[web-demos] ffmpeg convert skipped for ${site.key}:`, err?.message || err);
    }
  }

  return {
    key: site.key,
    title: site.title,
    url: site.url,
    ok,
    image: fs.existsSync(pngPath) ? `generated/web-demos/${site.key}.png` : '',
    video: fs.existsSync(mp4Path) ? `generated/web-demos/${site.key}.mp4` : '',
  };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(TMP_VIDEO_DIR, { recursive: true });

  const exePath = resolveChrome();
  const browser = await chromium.launch({
    ...(exePath ? { executablePath: exePath } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const manifest = {};
  try {
    for (const site of SITES) {
      const entry = await captureSite(browser, site);
      manifest[site.key] = entry;
    }
  } finally {
    await browser.close();
    fs.rmSync(TMP_VIDEO_DIR, { recursive: true, force: true });
  }

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`[web-demos] Wrote ${path.join(OUT_DIR, 'manifest.json')}`);
}

main().catch((err) => {
  console.error('[web-demos] ERROR:', err);
  process.exit(1);
});
