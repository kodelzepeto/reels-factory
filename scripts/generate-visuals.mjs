import fs from 'node:fs';
import path from 'node:path';

const MAX_RETRIES = 2; // up to 3 total attempts
const TIMEOUT_MS = 45_000;
const MIN_IMAGE_BYTES = 4096;

async function fetchImageWithRetry(prompt, destPath, sceneIndex) {
  const models = ['flux', 'turbo', ''];
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const model = models[Math.min(attempt, models.length - 1)];
    const modelParam = model ? `&model=${model}` : '';
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1080&height=1920${modelParam}&nologo=true&seed=${100 + sceneIndex}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'reels-factory/1.0' },
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType && !contentType.startsWith('image/')) {
        throw new Error(`Unexpected content-type: ${contentType}`);
      }
      const arrayBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      if (buf.length < MIN_IMAGE_BYTES) {
        throw new Error(`Image too small (${buf.length} bytes)`);
      }
      fs.writeFileSync(destPath, buf);
      return buf.length;
    } catch (err) {
      clearTimeout(timer);
      const isLast = attempt === MAX_RETRIES;
      console.warn(
        `[visuals:generate] Scene ${sceneIndex} attempt ${attempt + 1}/${MAX_RETRIES + 1} failed: ${err.message}${isLast ? ' (skipping)' : ' (retrying...)'}`
      );
      if (!isLast) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }
  return 0;
}

async function main() {
  const rootDir = process.cwd();
  const requestedContent = process.argv[2] || process.env.CONTENT_FILE || './content.json';
  const contentPath = path.isAbsolute(requestedContent)
    ? requestedContent
    : path.resolve(rootDir, requestedContent);

  if (!fs.existsSync(contentPath)) {
    console.warn(`[visuals:generate] ${requestedContent} not found, skipping.`);
    process.exit(0);
  }

  const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  const episodeId = path.basename(contentPath, path.extname(contentPath));
  const scenes = Array.isArray(content.scenes) ? content.scenes : [];
  const generatedRoot = path.join(rootDir, 'public', 'generated');
  const episodeDir = path.join(generatedRoot, episodeId);
  fs.mkdirSync(episodeDir, { recursive: true });

  const manifest = { episodeId, scenes: {} };
  let generatedCount = 0;

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const prompt = typeof scene?.animePrompt === 'string' ? scene.animePrompt.trim() : '';
    if (!prompt) continue;

    const relPath = `generated/${episodeId}/scene-${i}.jpg`;
    const destPath = path.join(rootDir, 'public', relPath);

    if (fs.existsSync(destPath) && fs.statSync(destPath).size >= MIN_IMAGE_BYTES) {
      console.log(`[visuals:generate] Scene ${i} cached: ${relPath}`);
      manifest.scenes[String(i)] = relPath;
      generatedCount++;
      continue;
    }

    console.log(`[visuals:generate] Generating Scene ${i} -> ${relPath}...`);
    const bytes = await fetchImageWithRetry(prompt, destPath, i);
    if (bytes > 0) {
      console.log(`[visuals:generate] Saved ${relPath} (${(bytes / 1024).toFixed(1)} KB)`);
      manifest.scenes[String(i)] = relPath;
      generatedCount++;
    }
  }

  fs.writeFileSync(
    path.join(generatedRoot, 'active-manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8'
  );
  console.log(`[visuals:generate] Done (${generatedCount}/${scenes.length} scene visuals ready).`);
}

main().catch((err) => {
  console.warn('[visuals:generate] Non-fatal error:', err.message);
  process.exit(0);
});
