import fs from 'node:fs';

export async function publishYouTubeShorts({ videoPath, content, dryRun }) {
  const platform = 'youtube';
  const yt = content?.social?.youtube;

  if (yt && yt.enabled === false) {
    return {
      platform,
      status: 'skipped',
      detail: 'Disabled in content.social.youtube.enabled',
    };
  }

  const clientId = process.env.YT_CLIENT_ID;
  const clientSecret = process.env.YT_CLIENT_SECRET;
  const refreshToken = process.env.YT_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    return {
      platform,
      status: 'skipped',
      detail:
        'Missing secrets: YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN. Run `npm run auth:youtube` to obtain refresh token.',
    };
  }

  let title = (yt?.title || content?.hookTitle || 'Reels Video #Shorts').trim();
  if (!title.toLowerCase().includes('#shorts')) {
    title = `${title} #Shorts`;
  }
  if (title.length > 100) {
    title = `${title.slice(0, 92).trim()} #Shorts`;
  }

  const description = yt?.description || content?.hookSubtitle || '';
  const tags = Array.isArray(yt?.tags) ? yt.tags : ['shorts'];
  const privacyStatus = yt?.privacyStatus || 'private';

  if (dryRun) {
    return {
      platform,
      status: 'dry-run',
      detail: `Validated YouTube Shorts payload (title="${title}", privacy=${privacyStatus})`,
    };
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      let detail = errText;
      try {
        const parsed = JSON.parse(errText);
        detail = JSON.stringify(parsed);
      } catch {
        // Keep plain-text provider detail if the response is not JSON.
      }
      detail = detail
        .replaceAll(clientSecret, '[REDACTED]')
        .replaceAll(refreshToken, '[REDACTED]')
        .replaceAll(clientId, '[REDACTED]')
        .slice(0, 300);
      return {
        platform,
        status: 'failed',
        detail: `OAuth token exchange failed (HTTP ${tokenRes.status}): ${detail || 'empty provider response'}`,
      };
    }

    const tokenData = await tokenRes.json();
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      const responseText = JSON.stringify(tokenData)
        .replaceAll(clientSecret, '[REDACTED]')
        .replaceAll(refreshToken, '[REDACTED]')
        .replaceAll(clientId, '[REDACTED]')
        .slice(0, 300);
      return {
        platform,
        status: 'failed',
        detail: `OAuth token exchange returned HTTP ${tokenRes.status} without access_token: ${responseText}`,
      };
    }

    const videoBuffer = fs.readFileSync(videoPath);

    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(videoBuffer.length),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify({
          snippet: {
            title,
            description,
            tags,
            categoryId: '28',
          },
          status: {
            privacyStatus,
            selfDeclaredMadeForKids: false,
          },
        }),
      }
    );

    if (!initRes.ok) {
      const errText = await initRes.text();
      return {
        platform,
        status: 'failed',
        detail: `Resumable upload init failed (${initRes.status}): ${errText.slice(0, 200)}`,
      };
    }

    const uploadUrl = initRes.headers.get('location');
    if (!uploadUrl) {
      return {
        platform,
        status: 'failed',
        detail: 'Missing upload Location header from YouTube API',
      };
    }

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(videoBuffer.length),
      },
      body: videoBuffer,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      return {
        platform,
        status: 'failed',
        detail: `Video upload failed (${uploadRes.status}): ${errText.slice(0, 200)}`,
      };
    }

    const uploaded = await uploadRes.json();
    const videoId = uploaded.id;
    return {
      platform,
      status: 'published',
      detail: `https://youtube.com/shorts/${videoId}`,
    };
  } catch (err) {
    return {
      platform,
      status: 'failed',
      detail: `YouTube upload failed: ${err.message}`,
    };
  }
}
