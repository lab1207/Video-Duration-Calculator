import { getMp4Duration } from "./mp4";

export type DurationSource = "container" | "metadata";

export type DurationResult = {
  seconds: number;
  source: DurationSource;
};

const ISO_BMFF = /\.(mp4|m4v|mov)$/i;

function readMetadataDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const objectUrl = URL.createObjectURL(file);
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timeout);
      video.removeAttribute("src");
      video.load();
      video.remove();
      URL.revokeObjectURL(objectUrl);
    };

    const finish = (value: number | null, error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (value !== null && Number.isFinite(value) && value > 0) {
        resolve(value);
      } else {
        reject(error ?? new Error("The browser could not read a duration."));
      }
    };

    const timeout = window.setTimeout(
      () => finish(null, new Error("Reading the video timed out.")),
      15_000,
    );

    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.style.position = "fixed";
    video.style.width = "1px";
    video.style.height = "1px";
    video.style.opacity = "0";
    video.style.pointerEvents = "none";

    video.addEventListener(
      "loadedmetadata",
      () => finish(video.duration > 0 ? video.duration : null),
      { once: true },
    );
    video.addEventListener(
      "error",
      () => finish(null, new Error("This video codec is not readable here.")),
      { once: true },
    );

    document.body.appendChild(video);
    video.src = objectUrl;
    video.load();
  });
}

export async function getVideoDuration(file: File): Promise<DurationResult> {
  const isIsoBmff = ISO_BMFF.test(file.name) || file.type === "video/mp4";

  if (isIsoBmff) {
    try {
      const seconds = await getMp4Duration(file);
      if (seconds !== null && seconds > 0.02) {
        return { seconds, source: "container" };
      }
    } catch {
      // Fall through to the browser metadata reader.
    }
  }

  const seconds = await readMetadataDuration(file);
  return { seconds, source: "metadata" };
}
