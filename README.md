# reels-factory

Generator video vertikal 9:16 (1080×1920, 30fps, 15 detik) berbasis **Remotion + TypeScript** dengan auto-render via **GitHub Actions**.

## 1. Edit Konten
Ubah teks, daftar poin, atau warna aksen di `content.json`:
```json
{
  "badge": "AI WORKFLOW",
  "hookTitle": "Judul Hook",
  "hookSubtitle": "Subjudul singkat",
  "points": ["Poin 1", "Poin 2", "Poin 3"],
  "ctaTitle": "Ajakan CTA",
  "ctaHandle": "@kodelzepeto",
  "accentColor": "#38bdf8"
}
```

## 2. Preview & Render Lokal
```bash
npm install
npm run dev      # Buka Remotion Studio
npm run render   # Render ke out/video.mp4
```

## 3. Download `.mp4` dari GitHub Actions
Setiap `push` ke `content.json` atau `src/**` (atau manual lewat **Actions → Render Reels Video → Run workflow**) akan merender video dan mengunggah artifact `.mp4` di tab **Actions** (tersimpan selama 3 hari).
