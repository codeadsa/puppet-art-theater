// Slice guess for the bundled card frames (docs/puppet-card.md CARD-34): the same code the designer runs (CARD-31),
// on a PNG file, with no packages needed. Prints the auto-crop and the guessed insets, to set in builtinDesigns().
//
//   node tools/card-frame-insets.mjs docs/media/source/Card_SlateBrass.png [--no-symmetric]
//
// PNG only (8-bit RGB or RGBA, not interlaced): save other images as PNG first.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { autoCrop, guessInsets } from "../scripts/slice-guess.js";

function decodePng(buf) {
  if ( buf.readUInt32BE(0) !== 0x89504e47 ) throw new Error("not a PNG file");
  let pos = 8, w = 0, h = 0, depth = 0, type = 0, inter = 0;
  const idat = [];
  while ( pos < buf.length ) {
    const len = buf.readUInt32BE(pos), kind = buf.toString("ascii", pos + 4, pos + 8), data = buf.subarray(pos + 8, pos + 8 + len);
    if ( kind === "IHDR" ) { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; inter = data[12]; }
    else if ( kind === "IDAT" ) idat.push(data);
    else if ( kind === "IEND" ) break;
    pos += 12 + len;
  }
  if ( (depth !== 8) || ![2, 6].includes(type) || inter ) throw new Error("only 8-bit RGB/RGBA, non-interlaced PNGs are read");
  const bpp = type === 6 ? 4 : 3, stride = w * bpp;
  const raw = inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(w * h * 4), line = new Uint8Array(stride), prev = new Uint8Array(stride);
  for ( let y = 0; y < h; y++ ) {
    const f = raw[y * (stride + 1)], src = raw.subarray((y * (stride + 1)) + 1, (y + 1) * (stride + 1));
    for ( let i = 0; i < stride; i++ ) {
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if ( f === 1 ) v += a; else if ( f === 2 ) v += b; else if ( f === 3 ) v += (a + b) >> 1;
      else if ( f === 4 ) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c); }
      line[i] = v & 255;
    }
    for ( let x = 0; x < w; x++ ) {
      const o = ((y * w) + x) * 4, s = x * bpp;
      out[o] = line[s]; out[o + 1] = line[s + 1]; out[o + 2] = line[s + 2]; out[o + 3] = bpp === 4 ? line[s + 3] : 255;
    }
    prev.set(line);
  }
  return { w, h, px: out };
}

const file = process.argv[2];
if ( !file ) { console.log("usage: node tools/card-frame-insets.mjs <image.png> [--no-symmetric]"); process.exit(1); }
const { w, h, px } = decodePng(readFileSync(file));
const crop = autoCrop(px, w, h);
let sub = px, sw = w, sh = h;
if ( crop ) {
  sw = crop.w; sh = crop.h; sub = new Uint8Array(sw * sh * 4);
  for ( let y = 0; y < sh; y++ ) sub.set(px.subarray((((crop.y + y) * w) + crop.x) * 4, (((crop.y + y) * w) + crop.x + sw) * 4), y * sw * 4);
}
const ins = guessInsets(sub, sw, sh, { symmetric: !process.argv.includes("--no-symmetric") });
console.log(JSON.stringify({ file, size: { w, h }, crop, insets: ins }, null, 1));
