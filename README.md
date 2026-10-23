<div align="center">
  <img src="assets/icon.svg" width="68" height="68" alt="Reel Length mark" />
  <h1>Reel Length</h1>
  <p><em>Know the runtime before the render.</em></p>
  <p><strong>A local, batch video duration calculator for the cutting room.</strong><br />
  Drop a folder of clips, read container metadata, and get the total, average, longest clip, timeline, and a clean CSV.<br />
  The files stay in the browser. No upload, no backend, no API key.</p>

  <p>
    <a href="https://video-duration-calculator.pages.dev/"><img src="https://img.shields.io/badge/live-video--duration--calculator.pages.dev-c2411f?style=flat-square" alt="Live site" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-c2411f?style=flat-square" alt="GPL-3.0-or-later license" /></a>
    <a href="https://github.com/lab1207/Video-Duration-Calculator/actions/workflows/ci.yml"><img src="https://github.com/lab1207/Video-Duration-Calculator/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status" /></a>
    <a href="https://github.com/lab1207/Video-Duration-Calculator/stargazers"><img src="https://img.shields.io/github/stars/lab1207/Video-Duration-Calculator?style=flat-square&color=c2411f" alt="GitHub stars" /></a>
  </p>

  <p><sub>If this saves you a spreadsheet afternoon, a star helps.</sub></p>
</div>

<br />

<img src="assets/preview-desktop.webp" alt="Reel Length desktop interface with a loaded batch and runtime totals" />

<p align="center">
  <img src="assets/preview-mobile.webp" width="310" alt="Reel Length mobile interface" />
</p>

<p align="center"><sub>A local test batch. The file names and durations are real metadata from the browser session; nothing was uploaded.</sub></p>

## The idea

The question is usually simple: *how long is this cut?* The job gets awkward when the answer is spread across a folder of exports, a file manager, and a calculator.

Reel Length is a manifest for that question. It reads the duration of each clip in the browser, keeps the batch together, and makes the totals easy to copy or export. It does not play, transcode, or upload the media.

## What it does

- **Batch input:** drag and drop or choose up to 200 video files; duplicates are skipped.
- **Duration reads:** parse the ISO BMFF/MP4 container directly (`mvhd`), then fall back to the browser's metadata reader when the container is not readable.
- **Batch totals:** total runtime, average clip, longest clip, shortest clip, and the number of readable files.
- **Timeline:** a proportional strip that shows each clip's share of the total.
- **Manifest:** file name, format, size, duration, and duration source.
- **Export:** download a CSV or copy a plain-text summary.
- **Responsive:** the same desk on desktop and a narrow edit bay on mobile.

Supported input is intentionally broad: `MP4`, `M4V`, `MOV`, `WebM`, `Ogg`, and other formats the browser can attach to a `<video>` element. The direct container reader is used for MP4-family files; everything else relies on browser metadata.

## Run it locally

```bash
npm install
npm run dev
```

Open the printed Vite URL, then drop in a few clips. This is a static app, so no local Functions process is needed.

```bash
npm run build
```

The production output is written to `dist/`.

## Deploy

The build is static and can be hosted on Vercel, Cloudflare Pages, or any static host. This repository is set up for Cloudflare Pages:

```bash
npm run build
npx wrangler pages deploy dist --project-name video-duration-calculator
```

`wrangler.toml` points Pages at `./dist`. There are no secrets or bindings. On Vercel, import the repository and accept the Vite defaults.

## How duration is read

1. **Container metadata (preferred):** `src/lib/mp4.ts` walks the MP4 box tree to the `moov`/`mvhd` box and converts the movie timescale and duration into seconds. This avoids loading the whole file into memory for a metadata question.
2. **Browser metadata (fallback):** `src/lib/video.ts` attaches the file to a temporary `<video preload="metadata">` element and reads `duration` from the `loadedmetadata` event.
3. **Unreadable clips:** a file that has no readable duration stays in the manifest with an "unreadable" state; it is not silently counted as zero.

Some files legitimately produce no duration: fragmented or unusual containers, files with missing headers, DRM-protected media, or codecs the browser does not support. The source column tells you which path produced the number.

## Privacy

- The selected files never leave the browser. There is no upload endpoint.
- The app does not use `fetch` for media, has no account system, and has no analytics.
- The only third-party request in the default build is the Google Fonts stylesheet.
- File names and sizes are rendered locally and are not stored after a refresh.

## Limits

- This is a duration reader, not a media inspector or transcoder.
- Browser codec support varies. A clip the browser cannot decode may still have a readable MP4 header; the reverse can also happen.
- Duration is not a guarantee of playable frames. Variable-frame-rate and edit-list quirks can make the container duration differ from the creative cut.
- Very large batches depend on the device's memory and the number of metadata reads. The manifest is capped at 200 files.
- CSV export is a convenience for planning, not a substitute for a delivery spec.

## Tech

- React 19 + Vite 7
- TypeScript
- Custom CSS, no UI framework
- No runtime dependencies beyond React
- Cloudflare Pages for the static deployment

## Contributing

Small, focused changes are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md) before opening a pull request.

```bash
npm ci
npm run build
```

Please do not attach real unreleased footage to an issue. A filename and a description of the container/codec are enough.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
