import { deflateSync } from "node:zlib";

const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, pixels) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    pixels.copy(raw, row + 1, y * size * 4, (y + 1) * size * 4);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const t = Math.max(
    0,
    Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared),
  );
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundedRectDistance(x, y, radius) {
  const qx = Math.abs(x - 0.5) - (0.5 - radius);
  const qy = Math.abs(y - 0.5) - (0.5 - radius);
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    radius
  );
}

const cornerSegments = [
  [0.18, 0.36, 0.18, 0.2],
  [0.18, 0.2, 0.34, 0.2],
  [0.66, 0.2, 0.82, 0.2],
  [0.82, 0.2, 0.82, 0.36],
  [0.82, 0.64, 0.82, 0.8],
  [0.82, 0.8, 0.66, 0.8],
  [0.34, 0.8, 0.18, 0.8],
  [0.18, 0.8, 0.18, 0.64],
];
const xSegments = [
  [0.38, 0.38, 0.62, 0.62],
  [0.62, 0.38, 0.38, 0.62],
];

function sample(x, y) {
  if (roundedRectDistance(x, y, 0.22) > 0) return [0, 0, 0, 0];

  const gradient = Math.max(0, Math.min(1, (x + (1 - y)) / 2));
  let color = [
    Math.round(23 + gradient * 23),
    Math.round(63 + gradient * 62),
    Math.round(56 + gradient * 48),
    255,
  ];

  if (
    cornerSegments.some(
      ([x1, y1, x2, y2]) => distanceToSegment(x, y, x1, y1, x2, y2) < 0.045,
    )
  ) {
    color = [201, 238, 216, 255];
  }
  if (
    xSegments.some(
      ([x1, y1, x2, y2]) => distanceToSegment(x, y, x1, y1, x2, y2) < 0.05,
    )
  ) {
    color = [143, 208, 174, 255];
  }
  return color;
}

export function renderIconPng(size) {
  const supersample = 4;
  const pixels = Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const total = [0, 0, 0, 0];
      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const color = sample(
            (x + (sx + 0.5) / supersample) / size,
            (y + (sy + 0.5) / supersample) / size,
          );
          for (let channel = 0; channel < 4; channel += 1) {
            total[channel] += color[channel];
          }
        }
      }
      const offset = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        pixels[offset + channel] = Math.round(
          total[channel] / (supersample * supersample),
        );
      }
    }
  }

  return encodePng(size, pixels);
}
