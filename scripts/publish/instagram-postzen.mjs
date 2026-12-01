export async function publishInstagramPostzen({
  content,
  videoUrl,
  dryRun,
}) {
  const platform = 'instagram';
  const ig = content?.social?.instagram;

  if (ig && ig.enabled === false) {
    return {
      platform,
      status: 'skipped',
      detail: 'Disabled in content.social.instagram.enabled',
    };
  }

  const apiKey = process.env.POSTZEN_API_KEY;
  const apiUrl = process.env.POSTZEN_API_URL;
  const accountId = process.env.POSTZEN_ACCOUNT_ID;

  if (!apiKey || !apiUrl) {
    return {
      platform,
      status: 'skipped',
      detail:
        'Missing secrets: POSTZEN_API_KEY, POSTZEN_API_URL (optional: POSTZEN_ACCOUNT_ID). See docs/PUBLISH_SETUP.md.',
    };
  }

  const hashtags = Array.isArray(ig?.hashtags) ? ig.hashtags.join(' ') : '';
  const baseCaption = ig?.caption || content?.hookTitle || '';
  const triggerNote = ig?.commentTrigger
    ? `\n\nKomen "${ig.commentTrigger}" kalau mau bahas lebih lanjut!`
    : '';
  const fullCaption = `${baseCaption}${triggerNote}${hashtags ? `\n\n${hashtags}` : ''}`.trim();

  const payload = {
    ...(accountId ? { accountId } : {}),
    mediaType: 'REELS',
    caption: fullCaption,
    videoUrl: videoUrl || null,
  };

  if (dryRun) {
    return {
      platform,
      status: 'dry-run',
      detail: `Validated IG Reels payload (caption=${fullCaption.length} chars, videoUrl=${videoUrl ? 'provided' : 'none'})`,
    };
  }

  if (!videoUrl) {
    return {
      platform,
      status: 'failed',
      detail: 'Missing --video-url (public MP4 URL required for PostZen API)',
    };
  }

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        platform,
        status: 'failed',
        detail: `PostZen API error (${res.status}): ${errText.slice(0, 200)}`,
      };
    }

    const data = await res.json().catch(() => ({}));
    return {
      platform,
      status: 'published',
      detail: `PostZen Reels queued/published (id=${data.id || data.postId || 'ok'})`,
    };
  } catch (err) {
    return {
      platform,
      status: 'failed',
      detail: `PostZen request failed: ${err.message}`,
    };
  }
}
