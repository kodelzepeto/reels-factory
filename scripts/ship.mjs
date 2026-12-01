import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REPO = 'kodelzepeto/reels-factory';

function parseArgs(argv) {
  const args = {
    episode: '',
    composition: 'TechStoryTemplate',
    outputName: '',
    targets: 'youtube,tiktok,instagram',
    publishOnly: false,
    dryRun: false,
    scheduleAt: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--episode') args.episode = argv[++i] || '';
    else if (arg === '--composition') args.composition = argv[++i] || 'TechStoryTemplate';
    else if (arg === '--output-name') args.outputName = argv[++i] || '';
    else if (arg === '--targets') args.targets = argv[++i] || '';
    else if (arg === '--schedule-at') args.scheduleAt = argv[++i] || '';
    else if (arg === '--publish-only') args.publishOnly = true;
    else if (arg === '--dry-run') args.dryRun = true;
  }
  if (!args.episode) args.episode = 'episodes/ep01-knight-capital.json';
  if (!args.outputName) {
    args.outputName = path.basename(args.episode, path.extname(args.episode));
  }
  return args;
}

function findMatchingMp4(dir, outputName) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...findMatchingMp4(full, outputName));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.mp4')) files.push(full);
  }
  return files.find((file) => path.basename(file).toLowerCase().replace(/\.mp4$/i, '').includes(outputName.toLowerCase())) || '';
}

function runGh(args, options = {}) {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    stdio: options.stdio || ['ignore', 'pipe', 'pipe'],
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const episodePath = path.resolve(process.cwd(), args.episode);
  if (!fs.existsSync(episodePath)) throw new Error(`Episode JSON not found: ${args.episode}`);
  const episode = JSON.parse(fs.readFileSync(episodePath, 'utf8'));
  const targets = args.targets.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean);
  const workflowTargets = targets.filter((target) => ['all', 'youtube', 'tiktok', 'instagram', 'youtube,tiktok'].includes(target));

  if (args.dryRun) {
    const instagram = episode.social?.instagram;
    const hashtags = Array.isArray(instagram?.hashtags) ? instagram.hashtags.join(' ') : '';
    const caption = `${instagram?.caption || episode.hookTitle || ''}${instagram?.commentTrigger ? `\n\nKomen "${instagram.commentTrigger}"` : ''}${hashtags ? `\n\n${hashtags}` : ''}`.trim();
    console.log('=== Ship dry-run ===');
    console.log(`episode=${args.episode}`);
    console.log(`composition=${args.composition}`);
    console.log(`outputName=${args.outputName}`);
    console.log(`targets=${targets.join(',')}`);
    console.log(`publishOnly=${args.publishOnly}`);
    console.log(`scheduleAt=${args.scheduleAt || 'immediate'}`);
    if (targets.includes('instagram')) console.log(`instagramCaptionLength=${caption.length}`);
    process.exit(0);
  }

  if (args.publishOnly) {
    const publishArgs = [
      'scripts/publish/index.mjs',
      '--publish-only',
      '--output-name', args.outputName,
      '--content', args.episode,
      '--targets', targets.join(','),
    ];
    execFileSync(process.execPath, publishArgs, { stdio: 'inherit' });
    return;
  }

  const workflowArgs = [
    'workflow', 'run', 'render.yml',
    '--repo', REPO,
    '-f', `composition=${args.composition}`,
    '-f', `content_file=${args.episode}`,
    '-f', `output_name=${args.outputName}`,
    '-f', `publish_targets=${workflowTargets.join(',') || 'none'}`,
    '-f', `publish_only=${args.publishOnly ? 'true' : 'false'}`,
  ];
  const beforeDispatch = Date.now();
  runGh(workflowArgs, { stdio: 'inherit' });

  let runs;
  try {
    const before = beforeDispatch;
    const output = runGh(['run', 'list', '--workflow', 'render.yml', '--limit', '3', '--json', 'databaseId,status,createdAt', '--repo', REPO]);
    runs = JSON.parse(output);
    runs = runs.filter((run) => new Date(run.createdAt).getTime() >= before - 30000);
  } catch {
    runs = [];
  }
  if (!runs.length) {
    throw new Error('Workflow dispatch succeeded, but the new workflow run could not be identified.');
  }
  const runId = String(runs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0].databaseId);

  execFileSync('gh', ['run', 'watch', runId, '--repo', REPO, '--exit-status'], { stdio: 'inherit' });

  const tempDir = path.join('/tmp', `reels-ship-${runId}`);
  fs.mkdirSync(tempDir, { recursive: true });
  execFileSync('gh', ['run', 'download', runId, '--repo', REPO, '-D', tempDir], { stdio: 'inherit' });
  const videoPath = findMatchingMp4(tempDir, args.outputName);
  if (!videoPath) throw new Error(`No .mp4 matching "${args.outputName}" was found in workflow run ${runId}.`);

  if (targets.includes('instagram')) {
    const ig = episode.social?.instagram;
    const hashtags = Array.isArray(ig?.hashtags) ? ig.hashtags.join(' ') : '';
    const caption = `${ig?.caption || episode.hookTitle || ''}${ig?.commentTrigger ? `\n\nKomen "${ig.commentTrigger}"` : ''}${hashtags ? `\n\n${hashtags}` : ''}`.trim();
    const payloadPath = path.join(tempDir, 'postzen-instagram-payload.json');
    fs.writeFileSync(payloadPath, JSON.stringify({
      account: '@coredev.group',
      mediaType: 'REELS',
      caption,
      scheduleAt: args.scheduleAt || null,
      videoPath,
      tool: 'PostZen MCP',
      status: 'READY_FOR_MCP_EXECUTION',
    }, null, 2) + '\n');
    console.log(`[ship] PostZen MCP payload ready: ${payloadPath}`);
  }

  console.log(`[ship] Render run ${runId} completed. MP4: ${videoPath}`);
  // Keep the temporary payload/video available for the PostZen MCP handoff.
}

main().catch((err) => {
  console.error(`[ship] ${err.message}`);
  process.exit(1);
});
