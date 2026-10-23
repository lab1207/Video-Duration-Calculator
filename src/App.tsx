import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { downloadCsv, summaryText } from "./lib/csv";
import {
  fileExtension,
  formatFileSize,
  formatHumanDuration,
  formatTimecode,
  plural,
} from "./lib/format";
import { getVideoDuration } from "./lib/video";
import type { VideoItem } from "./types";

const MAX_FILES = 200;
const CONCURRENCY = 3;
const ACCEPT = "video/*,.mp4,.m4v,.mov,.webm,.ogv,.ogg,.mkv";

function fingerprint(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function makeId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function runPool<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const next = async () => {
    while (cursor < items.length) {
      const item = items[cursor];
      cursor += 1;
      await worker(item);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => next()),
  );
}

function FilmIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <rect x="5" y="10" width="38" height="28" rx="3" />
      <path d="M15 10v28M33 10v28" />
      <path d="M21 20v8l7-4z" className="film-play" />
      <path d="M5 17h10M33 17h10M5 31h10M33 31h10" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M4 10h11M11 5l5 5-5 5" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3v9M6 8l4 4 4-4M4 15h12" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="7" y="7" width="9" height="9" rx="1" />
      <path d="M13 7V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h2" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

export default function App() {
  const [items, setItems] = useState<VideoItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const itemsRef = useRef<VideoItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const commit = useCallback((next: VideoItem[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  const patch = useCallback(
    (id: string, update: Partial<VideoItem>) => {
      commit(
        itemsRef.current.map((item) =>
          item.id === id ? { ...item, ...update } : item,
        ),
      );
    },
    [commit],
  );

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 5200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const processItems = useCallback(
    async (created: VideoItem[]) => {
      await runPool(created, CONCURRENCY, async (item) => {
        patch(item.id, { status: "reading", error: undefined });
        try {
          const result = await getVideoDuration(item.file);
          patch(item.id, {
            status: "done",
            duration: result.seconds,
            source: result.source,
          });
        } catch (error) {
          patch(item.id, {
            status: "error",
            duration: null,
            error:
              error instanceof Error
                ? error.message
                : "This file could not be read.",
          });
        }
      });
    },
    [patch],
  );

  const addFiles = useCallback(
    (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (!incoming.length) return;

      const current = itemsRef.current;
      const existing = new Set(current.map((item) => fingerprint(item.file)));
      const unique = incoming.filter(
        (file, index) =>
          incoming.findIndex((candidate) => fingerprint(candidate) === fingerprint(file)) ===
          index,
      );
      const available = Math.max(0, MAX_FILES - current.length);
      const accepted = unique
        .filter((file) => !existing.has(fingerprint(file)))
        .slice(0, available);

      if (accepted.length === 0) {
        setNotice(
          current.length >= MAX_FILES
            ? `The manifest is full (${MAX_FILES} files). Remove a few and try again.`
            : "Those files are already on the manifest.",
        );
        return;
      }

      if (accepted.length < incoming.length) {
        setNotice(
          `Added ${plural(accepted.length, "file")}. Some duplicates or files beyond the ${MAX_FILES}-file limit were skipped.`,
        );
      }

      const created: VideoItem[] = accepted.map((file) => ({
        id: makeId(),
        file,
        name: file.name,
        size: file.size,
        type: file.type || "unknown",
        extension: fileExtension(file.name),
        duration: null,
        source: null,
        status: "queued",
      }));

      commit([...current, ...created]);
      void processItems(created);
    },
    [commit, processItems],
  );

  const removeItem = (id: string) => {
    commit(itemsRef.current.filter((item) => item.id !== id));
  };

  const clearAll = () => {
    commit([]);
    setNotice(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files);
    event.target.value = "";
  };

  const handleDragEnter = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    if (event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
  };

  const openPicker = () => inputRef.current?.click();

  const handleDropzoneKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  };

  const stats = useMemo(() => {
    const completed = items.filter(
      (item): item is VideoItem & { duration: number } =>
        item.status === "done" && item.duration !== null,
    );
    const total = completed.reduce((sum, item) => sum + item.duration, 0);
    const totalBytes = items.reduce((sum, item) => sum + item.size, 0);
    const average = completed.length ? total / completed.length : 0;
    const longest = completed.reduce<VideoItem | null>(
      (best, item) =>
        !best || (item.duration ?? 0) > (best.duration ?? 0) ? item : best,
      null,
    );
    const shortest = completed.reduce<VideoItem | null>(
      (best, item) =>
        !best || (item.duration ?? 0) < (best.duration ?? 0) ? item : best,
      null,
    );
    const errors = items.filter((item) => item.status === "error").length;
    const reading = items.filter(
      (item) => item.status === "reading" || item.status === "queued",
    ).length;

    return {
      completed,
      total,
      totalBytes,
      average,
      longest,
      shortest,
      errors,
      reading,
    };
  }, [items]);

  const progress = items.length
    ? (stats.completed.length + stats.errors) / items.length
    : 0;

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(items));
      setNotice("Summary copied to the clipboard.");
    } catch {
      setNotice("Clipboard access is unavailable here.");
    }
  };

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="wordmark" href="#top" aria-label="Reel Length home">
          <span className="wordmark-mark" aria-hidden="true" />
          <span>REEL</span>
          <span className="wordmark-slash">/</span>
          <span>LENGTH</span>
        </a>
        <div className="topbar-note">A local video duration calculator</div>
        <nav className="topbar-links" aria-label="Primary">
          <a href="#method">Method</a>
          <a href="#privacy">Privacy</a>
          <a
            href="https://github.com/lab1207/Video-Duration-Calculator"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-rule" aria-hidden="true" />
              Batch 01 / runtime check
            </p>
            <h1 id="hero-title">
              Know the runtime
              <br />
              <em>before</em> the render.
            </h1>
            <p className="hero-lede">
              Drop a folder of cuts, clips, or camera files. Get exact
              durations, a total, and a clean CSV — without uploading a single
              frame.
            </p>
            <div className="hero-actions">
              <button className="button button-primary" type="button" onClick={openPicker}>
                Choose videos <ArrowIcon />
              </button>
              {items.length > 0 && (
                <button className="button button-quiet" type="button" onClick={clearAll}>
                  Clear manifest
                </button>
              )}
            </div>
            <p className="hero-footnote">
              {ACCEPT.includes("video/*")
                ? "MP4 · MOV · WebM · OGG · up to 200 files"
                : "Video files · up to 200 files"}
            </p>
          </div>

          <div className="slate-wrap">
            <div className="slate-label">
              <span>TAKE 01</span>
              <span>LOCAL / 100%</span>
            </div>
            <div
              className={`dropzone${isDragging ? " is-dragging" : ""}`}
              onClick={openPicker}
              onKeyDown={handleDropzoneKey}
              onDragEnter={handleDragEnter}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              aria-label="Drop video files here or choose files"
            >
              <span className="corner corner-tl" aria-hidden="true" />
              <span className="corner corner-tr" aria-hidden="true" />
              <span className="corner corner-bl" aria-hidden="true" />
              <span className="corner corner-br" aria-hidden="true" />
              <input
                ref={inputRef}
                id="video-input"
                className="visually-hidden"
                type="file"
                accept={ACCEPT}
                multiple
                onChange={handleInput}
                tabIndex={-1}
              />
              <div className="dropzone-icon">
                <FilmIcon />
              </div>
              <p className="dropzone-kicker">
                {items.length ? "TOTAL RUNTIME" : "DROP A REEL"}
              </p>
              <p className="dropzone-timecode">
                {formatTimecode(stats.total)}
              </p>
              <div className="dropzone-progress" aria-hidden="true">
                <span style={{ width: `${Math.min(100, progress * 100)}%` }} />
              </div>
              <p className="dropzone-hint">
                {stats.reading > 0
                  ? `Reading ${plural(stats.reading, "file")}…`
                  : items.length
                    ? `${stats.completed.length} of ${items.length} files measured`
                    : "Drag files here, or click to browse"}
              </p>
              <span className="dropzone-action">+ add video</span>
            </div>
            <p className="slate-caption">
              Nothing leaves this tab. No accounts, no uploads, no analytics.
            </p>
          </div>
        </section>

        {items.length > 0 && (
          <section className="stats" aria-label="Manifest summary">
            <div className="stat stat-primary">
              <span className="stat-label">Total runtime</span>
              <strong>{formatTimecode(stats.total)}</strong>
              <span className="stat-sub">
                {stats.completed.length} readable / {items.length} files
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Average clip</span>
              <strong>{formatHumanDuration(stats.average)}</strong>
              <span className="stat-sub">Across readable files</span>
            </div>
            <div className="stat">
              <span className="stat-label">Longest clip</span>
              <strong>
                {stats.longest?.duration
                  ? formatTimecode(stats.longest.duration)
                  : "—"}
              </strong>
              <span className="stat-sub stat-file" title={stats.longest?.name}>
                {stats.longest?.name ?? "No readable files"}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Manifest size</span>
              <strong>{formatFileSize(stats.totalBytes)}</strong>
              <span className="stat-sub">
                {stats.errors > 0
                  ? `${plural(stats.errors, "file")} unreadable`
                  : "All files ready"}
              </span>
            </div>
          </section>
        )}

        {items.length > 0 && stats.total > 0 && (
          <div className="timeline" aria-label="Relative clip durations">
            <div className="timeline-track">
              {stats.completed.map((item, index) => (
                <span
                  key={item.id}
                  className={`timeline-segment segment-${index % 4}`}
                  style={{ width: `${((item.duration ?? 0) / stats.total) * 100}%` }}
                  title={`${item.name} — ${formatTimecode(item.duration ?? 0, true)}`}
                />
              ))}
            </div>
            <div className="timeline-legend">
              <span>00:00</span>
              <span>Relative clip length</span>
              <span>{formatTimecode(stats.total)}</span>
            </div>
          </div>
        )}

        <section className="manifest" aria-labelledby="manifest-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">The manifest</p>
              <h2 id="manifest-title">Every clip, accounted for.</h2>
            </div>
            <div className="manifest-actions">
              <button
                className="button button-small"
                type="button"
                onClick={copySummary}
                disabled={!stats.completed.length}
              >
                <CopyIcon /> Copy summary
              </button>
              <button
                className="button button-small button-outline"
                type="button"
                onClick={() => downloadCsv(items)}
                disabled={!items.length}
              >
                <DownloadIcon /> Export CSV
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="empty-manifest">
              <div className="empty-marker" aria-hidden="true">
                02
              </div>
              <div>
                <h3>No tape on the desk yet.</h3>
                <p>
                  Add MP4, MOV, WebM, or OGG files above. Durations are read
                  from the container or the browser&apos;s metadata reader.
                </p>
                <button className="text-button" type="button" onClick={openPicker}>
                  Add your first videos <ArrowIcon />
                </button>
              </div>
            </div>
          ) : (
            <div className="manifest-table" role="table" aria-label="Video files">
              <div className="manifest-row manifest-header" role="row">
                <span role="columnheader">#</span>
                <span role="columnheader">File</span>
                <span role="columnheader">Format</span>
                <span role="columnheader">Size</span>
                <span role="columnheader">Duration</span>
                <span role="columnheader" className="cell-right">
                  Status
                </span>
              </div>
              {items.map((item, index) => (
                <div className="manifest-row" role="row" key={item.id}>
                  <span className="row-index" role="cell">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="row-file" role="cell">
                    <span className="file-name" title={item.name}>
                      {item.name}
                    </span>
                    {item.error && <span className="file-error">{item.error}</span>}
                  </span>
                  <span className="row-format" role="cell">
                    <span className="format-chip">{item.extension}</span>
                    {item.source === "container" && (
                      <span className="source-note">container</span>
                    )}
                  </span>
                  <span className="row-size" role="cell">
                    {formatFileSize(item.size)}
                  </span>
                  <span className="row-duration" role="cell">
                    {item.status === "done" && item.duration !== null
                      ? formatTimecode(item.duration, true)
                      : item.status === "error"
                        ? "—"
                        : "reading…"}
                  </span>
                  <span className="row-status cell-right" role="cell">
                    <span className={`status-pill status-${item.status}`}>
                      {item.status === "done" ? "ready" : item.status}
                    </span>
                    <button
                      className="icon-button"
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.name}`}
                      title="Remove from manifest"
                    >
                      <CloseIcon />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="method" id="method" aria-labelledby="method-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">The method</p>
              <h2 id="method-title">Built for the cutting room, not the cloud.</h2>
            </div>
          </div>
          <div className="method-grid">
            <article>
              <span className="method-number">01</span>
              <h3>Drop the files</h3>
              <p>
                Add a batch from your editor&apos;s export folder. The manifest
                keeps names, formats, sizes, and durations together.
              </p>
            </article>
            <article>
              <span className="method-number">02</span>
              <h3>Read it locally</h3>
              <p>
                MP4 and MOV durations come from the container header when
                possible. Other formats use the browser&apos;s own metadata
                reader.
              </p>
            </article>
            <article>
              <span className="method-number">03</span>
              <h3>Take the totals</h3>
              <p>
                Copy a clean summary or export a CSV for a delivery note,
                captioning sheet, or edit plan.
              </p>
            </article>
          </div>
          <div className="privacy-note" id="privacy">
            <span className="privacy-mark" aria-hidden="true">
              0
            </span>
            <p>
              <strong>Zero uploads.</strong> This page has no backend and no
              analytics. Files are read in memory and forgotten when you close
              the tab. DRM-protected, fragmented, or unsupported codecs may not
              expose a duration.
            </p>
          </div>
        </section>
      </main>

      {notice && (
        <div className="notice" role="status" aria-live="polite">
          {notice}
        </div>
      )}

      <footer className="footer">
        <div className="footer-mark">
          <span className="wordmark-mark" aria-hidden="true" />
          REEL / LENGTH
        </div>
        <p>
          A small tool by{" "}
          <a href="https://github.com/lab1207" target="_blank" rel="noreferrer">
            lab1207
          </a>
          . Source under GPL-3.0.
        </p>
        <a
          className="footer-link"
          href="https://github.com/lab1207/Video-Duration-Calculator"
          target="_blank"
          rel="noreferrer"
        >
          View source <ArrowIcon />
        </a>
      </footer>
    </div>
  );
}
