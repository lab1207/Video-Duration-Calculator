import type { DurationSource } from "./lib/video";

export type VideoStatus = "queued" | "reading" | "done" | "error";

export type VideoItem = {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  extension: string;
  duration: number | null;
  source: DurationSource | null;
  status: VideoStatus;
  error?: string;
};
