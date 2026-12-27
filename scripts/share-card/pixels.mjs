/**
 * THE SHARE PICTURE'S OWN PIXELS: what a reader of the PNG sees in the file
 * pill, with no browser and no image library. Used by scripts/verify-landing.mjs.
 */
import { inflateSync } from 'node:zlib';

/** An 8-bit, non-interlaced RGB or RGBA PNG, as { width, height, at(x, y) -> brightness 0..255 }. */
export function decodePng(file) {
  if (file.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  const [width, height, depth, type, interlace] = [file.readUInt32BE(16), file.readUInt32BE(20), file[24], file[25], file[28]];
  const n = { 2: 3, 6: 4 }[type];
  if (depth !== 8 || !n || interlace) throw new Error(`a PNG of depth ${depth}, type ${type}, interlace ${interlace} is not read here`);
  const data = [];
  for (let p = 8; p < file.length; p += 12 + file.readUInt32BE(p)) if (file.toString('latin1', p + 4, p + 8) === 'IDAT') data.push(file.subarray(p + 8, p + 8 + file.readUInt32BE(p)));
  const raw = inflateSync(Buffer.concat(data));
  const row = width * n;
  const px = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const a = i >= n ? px[y * row + i - n] : 0;
      const b = y ? px[(y - 1) * row + i] : 0;
      const c = y && i >= n ? px[(y - 1) * row + i - n] : 0;
      const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      px[y * row + i] = raw[y * (row + 1) + 1 + i] + guess;
    }
  }
  return { width, height, at: (x, y) => { const i = y * row + x * n; return Math.round((px[i] + px[i + 1] + px[i + 2]) / 3); } };
}

/** The dark marks in the pill, left to right: groups of columns with ink, each with its height. `chip` is the pill's box. */
export function pillMarks(img, chip) {
  const marks = [];
  let open = null;
  // Inside the round ends and above the lower edge, so the dark ground behind the pill is never read as ink.
  for (let x = chip.x + 10; x < chip.x + chip.width - 10; x++) {
    const ink = [];
    for (let y = chip.y + 5; y < chip.y + chip.height - 5; y++) if (img.at(x, y) < 130) ink.push(y);
    if (!ink.length) { open = null; continue; }
    if (!open) { open = { x, width: 0, top: Infinity, bottom: 0 }; marks.push(open); }
    open.width++;
    open.top = Math.min(open.top, ink[0]);
    open.bottom = Math.max(open.bottom, ink[ink.length - 1]);
  }
  return marks.map((m) => ({ x: m.x, width: m.width, height: m.bottom - m.top + 1, bottom: m.bottom }));
}

/**
 * In the Arabic picture the name ends, at the pill's far left, with ".pdf" read
 * left to right: the first mark is the DOT (small, low), the next the tall "p".
 * Without its isolation the same name ends "pdf." and the first mark is the "p".
 */
export function arabicPillFindings(marks) {
  const [dot, p] = marks;
  if (!dot || !p) return ['the pill has no words'];
  const isDot = (m) => m.width <= 4 && m.height <= 4;
  if (!isDot(dot)) return [`the file name starts, from the left, with a mark ${dot.width} x ${dot.height}, not with the dot of ".pdf": its extension is not isolated`];
  if (p.height < 8 || dot.bottom >= p.bottom) return [`the mark after the dot is ${p.width} x ${p.height}, not a "p"`];
  return [];
}
