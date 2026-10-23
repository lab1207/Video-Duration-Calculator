/**
 * Reads the presentation duration from an MP4/MOV container without decoding
 * the video. The browser metadata element remains the fallback for formats
 * whose duration cannot be read here.
 */

const MAX_MOOV_BYTES = 24 * 1024 * 1024;
const MAX_TOP_LEVEL_BOXES = 256;

type BoxHeader = {
  size: number;
  type: string;
  headerSize: number;
};

function readView(file: File, start: number, length: number): Promise<DataView> {
  return file
    .slice(start, start + length)
    .arrayBuffer()
    .then((buffer) => new DataView(buffer));
}

function parseBoxHeader(view: DataView, offset: number): BoxHeader | null {
  if (offset + 8 > view.byteLength) return null;

  const size32 = view.getUint32(offset);
  const type = String.fromCharCode(
    view.getUint8(offset + 4),
    view.getUint8(offset + 5),
    view.getUint8(offset + 6),
    view.getUint8(offset + 7),
  );

  let size = size32;
  let headerSize = 8;

  if (size32 === 1) {
    if (offset + 16 > view.byteLength) return null;
    const size64 = view.getBigUint64(offset + 8);
    if (size64 > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(size64);
    headerSize = 16;
  }

  if (size === 0) size = view.byteLength - offset;
  if (!Number.isFinite(size) || size < headerSize) return null;

  return { size, type, headerSize };
}

function parseMvhd(view: DataView, payloadOffset: number): number | null {
  if (payloadOffset + 4 > view.byteLength) return null;
  const version = view.getUint8(payloadOffset);

  let timescale: number;
  let duration: number;

  if (version === 1) {
    if (payloadOffset + 32 > view.byteLength) return null;
    timescale = view.getUint32(payloadOffset + 20);
    const duration64 = view.getBigUint64(payloadOffset + 24);
    if (duration64 > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    duration = Number(duration64);
  } else {
    if (payloadOffset + 20 > view.byteLength) return null;
    timescale = view.getUint32(payloadOffset + 12);
    duration = view.getUint32(payloadOffset + 16);
  }

  if (!timescale || !Number.isFinite(duration)) return null;
  return duration / timescale;
}

function parseMdhd(view: DataView, payloadOffset: number): number | null {
  if (payloadOffset + 4 > view.byteLength) return null;
  const version = view.getUint8(payloadOffset);
  let timescale: number;
  let duration: number;

  if (version === 1) {
    if (payloadOffset + 32 > view.byteLength) return null;
    timescale = view.getUint32(payloadOffset + 20);
    const duration64 = view.getBigUint64(payloadOffset + 24);
    if (duration64 > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    duration = Number(duration64);
  } else {
    if (payloadOffset + 20 > view.byteLength) return null;
    timescale = view.getUint32(payloadOffset + 12);
    duration = view.getUint32(payloadOffset + 16);
  }

  if (!timescale || !Number.isFinite(duration)) return null;
  return duration / timescale;
}

function findDurationInMoov(view: DataView): number | null {
  let duration: number | null = null;

  for (let offset = 0; offset + 8 <= view.byteLength; ) {
    const header = parseBoxHeader(view, offset);
    if (!header) break;

    if (header.type === "mvhd") {
      const parsed = parseMvhd(view, offset + header.headerSize);
      if (parsed && parsed > 0) return parsed;
    }

    if (header.type === "mdhd") {
      const parsed = parseMdhd(view, offset + header.headerSize);
      if (parsed && parsed > 0) duration = Math.max(duration ?? 0, parsed);
    }

    offset += header.size;
  }

  // Some encoders put the media header inside a nested box that the simple
  // sibling scan above does not enter. A raw marker scan is a safe last resort.
  if (duration === null) {
    const marker = [0x6d, 0x64, 0x68, 0x64]; // mdhd
    for (let i = 4; i + 4 + 24 <= view.byteLength; i += 1) {
      if (
        view.getUint8(i) === marker[0] &&
        view.getUint8(i + 1) === marker[1] &&
        view.getUint8(i + 2) === marker[2] &&
        view.getUint8(i + 3) === marker[3]
      ) {
        const size = view.getUint32(i - 4);
        if (size >= 24 && i - 4 + size <= view.byteLength) {
          const parsed = parseMdhd(view, i + 4);
          if (parsed && parsed > 0) duration = Math.max(duration ?? 0, parsed);
        }
      }
    }
  }

  return duration;
}

export async function getMp4Duration(file: File): Promise<number | null> {
  let offset = 0;

  for (let count = 0; count < MAX_TOP_LEVEL_BOXES; count += 1) {
    if (offset + 8 > file.size) break;
    const headerView = await readView(file, offset, 16);
    const header = parseBoxHeader(headerView, 0);
    if (!header) break;

    if (header.type === "moov") {
      const boxLength = Math.min(header.size - header.headerSize, MAX_MOOV_BYTES);
      if (boxLength <= 0) return null;
      const moov = await readView(file, offset + header.headerSize, boxLength);
      return findDurationInMoov(moov);
    }

    if (header.size <= 0) break;
    offset += header.size;
  }

  return null;
}
