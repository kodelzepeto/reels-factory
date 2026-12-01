# Setup Kredensial Auto-Publisher

Panduan menyetel GitHub Secrets untuk mengaktifkan distribusi otomatis dari GitHub Actions. Jika secret suatu platform belum diisi, publisher akan otomatis melakukan **skip** tanpa menggagalkan workflow.

## 1. Instagram Reels (PostZen)
Setel secret berikut jika memakai endpoint REST API PostZen headless:
```bash
gh secret set POSTZEN_API_KEY --repo kodelzepeto/reels-factory
gh secret set POSTZEN_API_URL --repo kodelzepeto/reels-factory
gh secret set POSTZEN_ACCOUNT_ID --repo kodelzepeto/reels-factory   # opsional
```
> **Alur Hybrid (PostZen MCP Lokal):** Jika PostZen hanya tersedia melalui MCP lokal (tanpa REST API headless), biarkan secret di atas kosong, unduh artifact `.mp4` dari tab **Actions**, lalu jadwalkan/publish menggunakan PostZen MCP (`createMediaPresign` + `createPost`).

## 2. YouTube Shorts (YouTube Data API v3)
1. Buat OAuth 2.0 Client ID (Web/Desktop) di Google Cloud Console dengan redirect URI `http://localhost:8787/oauth2callback` dan aktifkan **YouTube Data API v3**.
2. Jalankan helper lokal untuk mendapatkan `YT_REFRESH_TOKEN`:
   ```bash
   npm run auth:youtube
   ```
3. Simpan ke GitHub Secrets:
   ```bash
   gh secret set YT_CLIENT_ID --repo kodelzepeto/reels-factory
   gh secret set YT_CLIENT_SECRET --repo kodelzepeto/reels-factory
   gh secret set YT_REFRESH_TOKEN --repo kodelzepeto/reels-factory
   ```

## 3. TikTok Draft / Inbox (Content Posting API)
Daftarkan aplikasi di TikTok for Developers dengan scope `video.upload`, lalu simpan kredensial OAuth ke GitHub Secrets:
```bash
gh secret set TIKTOK_CLIENT_KEY --repo kodelzepeto/reels-factory
gh secret set TIKTOK_CLIENT_SECRET --repo kodelzepeto/reels-factory
gh secret set TIKTOK_REFRESH_TOKEN --repo kodelzepeto/reels-factory
```
