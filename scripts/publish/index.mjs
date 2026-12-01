import fs from 'node:fs';
import path from 'node:path';
import { publishInstagramPostzen } from './instagram-postzen.mjs';
import { publishYouTubeShorts } from './youtube-shorts.mjs';
import { publishTikTokDraft } from './tiktok-draft.mjs';

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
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

function parseArgs(argv) {
  const args = {
    video: '',
    content: '',
    targets: 'none',
    videoUrl: '',
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--video') args.video = argv[++i] || '';
    else if (arg === '--content') args.content = argv[++i] || '';
    else if (arg === '--targets') args.targets = argv[++i] || 'none';
    else if (arg === '--video-url') args.videoUrl = argv[++i] || '';
    else if (arg === '--dry-run') args.dryRun = true;
  }
  return args;
}

async function main() {
  loadDotEnv(path.join(process.cwd(), '.env'));
  const args = parseArgs(process.argv.slice(2));

  const rawTargets = (args.targets || '').trim().toLowerCase();
  if (!rawTargets || rawTargets === 'none') {
    console.log('[publish] targets=none. Skipping multi-platform publish.');
    process.exit(0);
  }

  const targetList =
    rawTargets === 'all'
      ? ['instagram', 'youtube', 'tiktok']
      : rawTargets
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

  if (!args.video || !fs.existsSync(args.video)) {
    console.error(`[publish] Video file not found: ${args.video}`);
    process.exit(1);
  }

  if (!args.content || !fs.existsSync(args.content)) {
    console.error(`[publish] Content JSON not found: ${args.content}`);
    process.exit(1);
  }

  const content = JSON.parse(fs.readFileSync(args.content, 'utf8'));
  const results = [];

  for (const target of targetList) {
    if (target === 'instagram') {
      results.push(
        await publishInstagramPostzen({
          content,
          videoUrl: args.videoUrl,
          dryRun: args.dryRun,
        })
      );
    } else if (target === 'youtube') {
      results.push(
        await publishYouTubeShorts({
          videoPath: args.video,
          content,
          dryRun: args.dryRun,
        })
      );
    } else if (target === 'tiktok') {
      results.push(
        await publishTikTokDraft({
          videoPath: args.video,
          content,
          dryRun: args.dryRun,
        })
      );
    } else {
      results.push({
        platform: target,
        status: 'skipped',
        detail: `Unknown target "${target}"`,
      });
    }
  }

  console.log('\n=== Multi-Platform Publish Summary ===');
  for (const r of results) {
    console.log(`- ${r.platform.padEnd(10)} | ${r.status.padEnd(9)} | ${r.detail}`);
  }
  console.log('======================================\n');

  const hasFailure = results.some((r) => r.status === 'failed');
  if (hasFailure) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[publish] Unexpected error:', err);
  process.exit(1);
});
