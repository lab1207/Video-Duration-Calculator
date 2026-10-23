import type { VideoItem } from "../types";
import { formatFileSize, formatTimecode } from "./format";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function downloadCsv(items: VideoItem[]): void {
  const rows = [
    ["file", "format", "bytes", "duration_seconds", "timecode", "status"],
    ...items.map((item) => [
      item.name,
      item.extension,
      item.size,
      item.duration !== null ? item.duration.toFixed(3) : "",
      item.duration !== null ? formatTimecode(item.duration, true) : "",
      item.status,
    ]),
  ];

  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `reel-length-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function summaryText(items: VideoItem[]): string {
  const completed = items.filter(
    (item): item is VideoItem & { duration: number } =>
      item.status === "done" && item.duration !== null,
  );
  const total = completed.reduce((sum, item) => sum + item.duration, 0);
  const totalBytes = items.reduce((sum, item) => sum + item.size, 0);
  return `${completed.length} videos • ${formatTimecode(total)} total • ${formatFileSize(
    totalBytes,
  )}`;
}
