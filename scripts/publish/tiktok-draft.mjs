import fs from 'node:fs';

export async function publishTikTokDraft({ videoPath, content, dryRun }) {
  const platform = 'tiktok';
  const tt = content?.social?.tiktok;

  if (tt && tt.enabled === false) {
    return {
      platform,
      status: 'skipped',
      detail: 'Disabled in content.social.tiktok.enabled',
    };
  }

  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  const refreshToken = process.env.TIKTOK_REFRESH_TOKEN;

  if (!clientKey || !clientSecret || !refreshToken) {
    return {
      platform,
      status: 'skipped',
      detail:
        'Missing secrets: TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, TIKTOK_REFRESH_TOKEN. See docs/PUBLISH_SETUP.md.',
    };
  }

  const caption = (tt?.caption || content?.hookTitle || '').trim();

  if (dryRun) {
    return {
      platform,
      status: 'dry-run',
      detail: `Validated TikTok Draft payload (caption=${caption.length} chars)`,
    };
  }

  try {
    const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    });

    const tokenText = await tokenRes.text();
    let tokenData = {};
    try {
      tokenData = tokenText ? JSON.parse(tokenText) : {};
    } catch {
      // Preserve plain-text provider detail below.
    }

    if (!tokenRes.ok) {
      let detail = tokenText;
      try {
        detail = JSON.stringify(tokenData);
      } catch {}
      detail = detail
        .replaceAll(clientSecret, '[REDACTED]')
        .replaceAll(refreshToken, '[REDACTED]')
        .replaceAll(clientKey, '[REDACTED]')
        .slice(0, 300);
      return {
        platform,
        status: 'failed',
        detail: `TikTok token refresh failed (HTTP ${tokenRes.status}): ${detail || 'empty provider response'}`,
      };
    }

    const accessToken = tokenData.access_token;
    if (!accessToken) {
      let detail = tokenText;
      try {
        detail = JSON.stringify(tokenData);
      } catch {}
      detail = detail
        .replaceAll(clientSecret, '[REDACTED]')
        .replaceAll(refreshToken, '[REDACTED]')
        .replaceAll(clientKey, '[REDACTED]')
        .slice(0, 300);
      return {
        platform,
        status: 'failed',
        detail: `TikTok response returned HTTP ${tokenRes.status} without access_token: ${detail || 'empty provider response'}`,
      };
    }

    const videoBuffer = fs.readFileSync(videoPath);
    const videoSize = videoBuffer.length;

    const initRes = await fetch(
      'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify({
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: videoSize,
            chunk_size: videoSize,
            total_chunk_count: 1,
          },
        }),
      }
    );

    if (!initRes.ok) {
      const errText = await initRes.text();
      return {
        platform,
        status: 'failed',
        detail: `TikTok inbox init failed (${initRes.status}): ${errText.slice(0, 200)}`,
      };
    }

    const initData = await initRes.json();
    const uploadUrl = initData?.data?.upload_url;
    const publishId = initData?.data?.publish_id;

    if (!uploadUrl) {
      return {
        platform,
        status: 'failed',
        detail: 'Missing upload_url from TikTok inbox init',
      };
    }

    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Range': `bytes 0-${videoSize - 1}/${videoSize}`,
      },
      body: videoBuffer,
    });

    if (!putRes.ok) {
      const errText = await putRes.text();
      return {
        platform,
        status: 'failed',
        detail: `TikTok binary upload failed (${putRes.status}): ${errText.slice(0, 200)}`,
      };
    }

    return {
      platform,
      status: 'published',
      detail: `Uploaded to TikTok Inbox/Draft (publish_id=${publishId || 'ok'})`,
    };
  } catch (err) {
    return {
      platform,
      status: 'failed',
      detail: `TikTok upload failed: ${err.message}`,
    };
  }
}
