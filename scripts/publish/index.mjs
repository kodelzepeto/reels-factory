import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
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
    content: 'episodes/ep01-knight-capital.json',
    targets: 'none',
    videoUrl: '',
    dryRun: false,
    publishOnly: false,
    runId: '',
    outputName: '',
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--video') args.video = argv[++i] || '';
    else if (arg === '--content') args.content = argv[++i] || '';
    else if (arg === '--targets') args.targets = argv[++i] || 'none';
    else if (arg === '--video-url') args.videoUrl = argv[++i] || '';
    else if (arg === '--run-id') args.runId = argv[++i] || '';
    else if (arg === '--output-name') args.outputName = (argv[++i] || '').replace(/\.mp4$/i, '');
    else if (arg === '--publish-only') args.publishOnly = true;
    else if (arg === '--dry-run') args.dryRun = true;
  }
  return args;
}

function findMp4Files(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...findMp4Files(full));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.mp4')) files.push(full);
  }
  return files;
}

function downloadLatestArtifact(runId, outputName) {
  const repo = 'kodelzepeto/reels-factory';
  if (!outputName) throw new Error('publish-only requires --output-name.');

  function listArtifacts(id) {
    const output = execFileSync(
      'gh',
      ['api', `repos/${repo}/actions/runs/${id}/artifacts`, '--jq', '.artifacts[] | select(.expired == false and .size_in_bytes > 0) | [.name,.size_in_bytes] | @tsv'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    return output.split(/\r?\n/).filter(Boolean).map((line) => {
      const [name, size] = line.split('\t');
      return { name, size: Number(size || 0) };
    });
  }

  let id = runId;
  let artifactName = '';
  const normalizedOutput = outputName.toLowerCase().replace(/\.mp4$/i, '');

  if (!id) {
    let runsOutput;
    try {
      runsOutput = execFileSync(
        'gh',
        ['run', 'list', '--workflow', 'render.yml', '--status', 'success', '--limit', '20', '--json', 'databaseId', '--repo', repo],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
      );
    } catch (err) {
      throw new Error(`Unable to query successful render.yml runs: ${err.stderr?.toString().trim() || err.message}`);
    }

    let runs;
    try {
      runs = JSON.parse(runsOutput);
    } catch {
      throw new Error('Unable to parse workflow run metadata while matching artifacts.');
    }

    for (const run of runs) {
      const candidateId = String(run.databaseId || '');
      if (!candidateId) continue;
      let artifacts;
      try {
        artifacts = listArtifacts(candidateId);
      } catch {
        continue;
      }
      const match = artifacts.find((artifact) =>
        artifact.name.toLowerCase().includes(normalizedOutput)
      );
      if (match) {
        id = candidateId;
        artifactName = match.name;
        break;
      }
    }
  } else {
    const artifacts = listArtifacts(id);
    const match = artifacts.find((artifact) =>
      artifact.name.toLowerCase().includes(normalizedOutput)
    );
    if (match) artifactName = match.name;
  }

  if (!id) {
    throw new Error(`No successful render.yml run has a matching, non-empty artifact for output name "${outputName}".`);
  }
  if (!artifactName) {
    throw new Error(`Workflow run ${id} has no matching artifact for output name "${outputName}".`);
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `reels-publish-${id}-`));
  try {
    execFileSync(
      'gh',
      ['run', 'download', id, '--repo', repo, '--name', artifactName, '--dir', tempDir],
      { stdio: 'inherit' }
    );
  } catch (err) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    throw new Error(`Unable to download matching artifact "${artifactName}" from workflow run ${id}: ${err.message}`);
  }

  const mp4s = findMp4Files(tempDir).filter((file) =>
    path.basename(file).toLowerCase().replace(/\.mp4$/i, '').includes(normalizedOutput)
  );
  if (!mp4s.length) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    throw new Error(`Downloaded artifact "${artifactName}" from run ${id} contains no .mp4 file for output name "${outputName}".`);
  }
  return { tempDir, video: mp4s[0], runId: id };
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

  let tempDir = '';
  let videoPath = args.video;
  if (!args.outputName && args.content) {
    args.outputName = path.basename(args.content, path.extname(args.content));
  }

  if (args.publishOnly && !args.dryRun && (!videoPath || !fs.existsSync(videoPath))) {
    console.log('[publish] --publish-only: downloading latest successful workflow artifact...');
    const downloaded = downloadLatestArtifact(args.runId, args.outputName);
    tempDir = downloaded.tempDir;
    videoPath = downloaded.video;
    console.log(`[publish] Using artifact from run ${downloaded.runId}: ${videoPath}`);
  }

  try {
    if (!args.dryRun && (!videoPath || !fs.existsSync(videoPath))) {
      console.error(`[publish] Video file not found: ${videoPath || '(missing --video)'}`);
      process.exitCode = 1;
      return;
    }

    if (!args.content || !fs.existsSync(args.content)) {
      console.error(`[publish] Content JSON not found: ${args.content}`);
      process.exitCode = 1;
      return;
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
            videoPath,
            content,
            dryRun: args.dryRun,
          })
        );
      } else if (target === 'tiktok') {
        results.push(
          await publishTikTokDraft({
            videoPath,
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
  } finally {
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error('[publish] Unexpected error:', err);
  process.exit(1);
});
