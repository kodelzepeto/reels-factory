import http from 'node:http';
import readline from 'node:readline';

const PORT = 8787;
const REDIRECT_URI = `http://localhost:${PORT}/oauth2callback`;
const SCOPE = 'https://www.googleapis.com/auth/youtube.upload';

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const clientId =
    process.env.YT_CLIENT_ID ||
    (await ask(rl, 'Enter YT_CLIENT_ID: ')).trim();
  const clientSecret =
    process.env.YT_CLIENT_SECRET ||
    (await ask(rl, 'Enter YT_CLIENT_SECRET: ')).trim();
  rl.close();

  if (!clientId || !clientSecret) {
    console.error('YT_CLIENT_ID and YT_CLIENT_SECRET are required.');
    process.exit(1);
  }

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', SCOPE);
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');

  console.log('\n1. Open this URL in your browser to authorize YouTube upload:');
  console.log(authUrl.toString());
  console.log(`\n2. Waiting for OAuth callback on ${REDIRECT_URI} ...\n`);

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (reqUrl.pathname !== '/oauth2callback') {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const code = reqUrl.searchParams.get('code');
    if (!code) {
      res.writeHead(400);
      res.end('Missing authorization code');
      return;
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: REDIRECT_URI,
          grant_type: 'authorization_code',
        }),
      });

      const data = await tokenRes.json();
      if (!tokenRes.ok || !data.refresh_token) {
        res.writeHead(500);
        res.end('Failed to obtain refresh_token. Check terminal.');
        console.error('Token exchange error:', data);
      } else {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('Success! You can close this tab and check your terminal.');
        console.log('Success! Save this YT_REFRESH_TOKEN to GitHub Secrets:');
        console.log('gh secret set YT_REFRESH_TOKEN --repo kodelzepeto/reels-factory');
        console.log(`Refresh Token: ${data.refresh_token}`);
      }
    } finally {
      server.close();
    }
  });

  server.listen(PORT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
