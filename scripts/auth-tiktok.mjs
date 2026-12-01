import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function requiredHttpsRedirect(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

async function promptValue(rl, label, existing) {
  if (existing) return existing;
  const value = (await rl.question(`${label}: `)).trim();
  if (!value) throw new Error(`${label} wajib diisi.`);
  return value;
}

function extractCode(raw, expectedState) {
  const trimmed = raw.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const url = new URL(trimmed);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code) throw new Error('URL redirect tidak berisi parameter "code".');
    if (state && expectedState && state !== expectedState) {
      throw new Error('State tidak cocok. Token tidak ditukar untuk mencegah request lintas sesi.');
    }
    return decodeURIComponent(code);
  }
  return decodeURIComponent(trimmed);
}

async function main() {
  const root = process.cwd();
  loadDotEnv(path.join(root, '.env'));

  const rl = readline.createInterface({ input, output });
  try {
    const clientKey = await promptValue(rl, 'TIKTOK_CLIENT_KEY', process.env.TIKTOK_CLIENT_KEY);
    const clientSecret = await promptValue(rl, 'TIKTOK_CLIENT_SECRET', process.env.TIKTOK_CLIENT_SECRET);
    const redirectUri = await promptValue(rl, 'TIKTOK_REDIRECT_URI', process.env.TIKTOK_REDIRECT_URI);

    if (!requiredHttpsRedirect(redirectUri)) {
      throw new Error('TIKTOK_REDIRECT_URI harus berupa URL HTTPS yang valid.');
    }

    const state = crypto.randomBytes(24).toString('hex');
    const authorizationUrl = new URL('https://www.tiktok.com/v2/auth/authorize/');
    authorizationUrl.searchParams.set('client_key', clientKey);
    authorizationUrl.searchParams.set('scope', 'user.info.basic,video.upload');
    authorizationUrl.searchParams.set('response_type', 'code');
    authorizationUrl.searchParams.set('redirect_uri', redirectUri);
    authorizationUrl.searchParams.set('state', state);

    console.log('\n1. Buka URL berikut dan selesaikan OAuth TikTok:');
    console.log(authorizationUrl.toString());
    console.log('\n2. Setelah redirect, paste seluruh URL redirect atau hanya nilai code.');
    const pasted = await rl.question('Paste code atau redirect URL: ');
    const code = extractCode(pasted, state);

    const tokenResponse = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
    });

    const responseText = await tokenResponse.text();
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(`TikTok mengembalikan respons non-JSON (${tokenResponse.status}).`);
    }

    if (!tokenResponse.ok || data.error || !data.refresh_token) {
      throw new Error(`Token exchange gagal (${tokenResponse.status}): ${responseText.slice(0, 500)}`);
    }

    console.log('\n=== TikTok OAuth berhasil ===');
    console.log(`TIKTOK_REFRESH_TOKEN=${data.refresh_token}`);
    console.log(`open_id=${data.open_id || '(tidak dikembalikan)'}`);
    console.log('\nTambahkan sebagai GitHub Actions secret:');
    console.log(`gh secret set TIKTOK_REFRESH_TOKEN --repo kodelzepeto/reels-factory --body '${data.refresh_token}'`);
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error(`\n[auth:tiktok] ${error.message}`);
  process.exit(1);
});
