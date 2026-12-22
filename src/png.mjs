// Just enough PNG to compare two browser screenshots: 8-bit RGB or RGBA, not interlaced.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function decode(buf) {
  if (!buf.subarray(0, 8).equals(MAGIC)) throw new Error('not a PNG');
  let p = 8, width, height, channels; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[data[9]];
      if (data[8] !== 8 || !channels || data[12]) throw new Error('unsupported PNG layout');
    } else if (type === 'IDAT') idat.push(data);
    p += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, px = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0, i = 0; y < height; y++) {
    const filter = raw[i++], row = new Uint8Array(stride);
    for (let x = 0; x < stride; x++, i++) {
      const a = x >= channels ? row[x - channels] : 0, b = prev[x], c = x >= channels ? prev[x - channels] : 0;
      let add = 0;
      if (filter === 1) add = a; else if (filter === 2) add = b; else if (filter === 3) add = (a + b) >> 1;
      else if (filter === 4) { const q = a + b - c, da = Math.abs(q - a), db = Math.abs(q - b), dc = Math.abs(q - c); add = da <= db && da <= dc ? a : db <= dc ? b : c; }
      row[x] = raw[i] + add;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4, s = x * channels;
      px[o] = row[s]; px[o + 1] = row[s + 1]; px[o + 2] = row[s + 2]; px[o + 3] = channels === 4 ? row[s + 3] : 255;
    }
    prev = row;
  }
  return { width, height, px };
}

export function encode({ width, height, px }) {
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) Buffer.from(px.buffer, px.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  const chunk = (type, data) => {
    const out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length, 0); out.write(type, 4, 'latin1'); data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([MAGIC, chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const at = (img, x, y) => (x < img.width && y < img.height ? (y * img.width + x) * 4 : -1);
function differs(a, b, x, y, tolerance) {
  const i = at(a, x, y), j = at(b, x, y);
  if (i < 0 || j < 0) return i !== j;
  for (let k = 0; k < 4; k++) if (Math.abs(a.px[i + k] - b.px[j + k]) > tolerance) return true;
  return false;
}

// Compares several pictures of the old page with several of the new one. A pixel that already moves
// between two pictures of the same version (a clock, an advert) is noise and is not counted.
// `regions` are the boxes where a change was intended: { x, y, width, height }.
export function compare(before, after, regions = [], { tolerance = 16, pad = 4 } = {}) {
  const width = Math.max(...[...before, ...after].map((i) => i.width)), height = Math.max(...[...before, ...after].map((i) => i.height));
  const inside = (x, y) => regions.some((r) => x >= r.x - pad && x < r.x + r.width + pad && y >= r.y - pad && y < r.y + r.height + pad);
  const [b0] = before, [a0] = after, px = new Uint8Array(width * height * 4);
  let changed = 0, outside = 0, unstable = 0; const box = { x0: width, y0: height, x1: -1, y1: -1 };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * 4, j = at(a0, x, y), g = j < 0 ? 255 : 170 + Math.round((a0.px[j] + a0.px[j + 1] + a0.px[j + 2]) / 9);
    px.set([g, g, g, 255], o);
    if (before.some((i) => i !== b0 && differs(b0, i, x, y, tolerance)) || after.some((i) => i !== a0 && differs(a0, i, x, y, tolerance))) { unstable++; px.set([150, 170, 190, 255], o); continue; }
    if (!differs(b0, a0, x, y, tolerance)) continue;
    changed++;
    if (inside(x, y)) { px.set([20, 95, 165, 255], o); continue; }
    outside++; px.set([190, 60, 25, 255], o);
    box.x0 = Math.min(box.x0, x); box.y0 = Math.min(box.y0, y); box.x1 = Math.max(box.x1, x); box.y1 = Math.max(box.y1, y);
  }
  return { changed, outside, unstable, total: width * height, box: outside ? { x: box.x0, y: box.y0, width: box.x1 - box.x0 + 1, height: box.y1 - box.y0 + 1 } : null, picture: { width, height, px } };
}
