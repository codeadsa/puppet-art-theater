// The slice guess (docs/puppet-card.md CARD-31): where a framed background's corners end, so 9-slice keeps them crisp.
// Plain JavaScript over RGBA pixels, no browser needed: the designer uses it on a picked image, and the Node tool in
// tools/ (CARD-34) uses it on the bundled frames.

/**
 * Trim a plain surround (a wall, table or margin an image generator added around the plate). Returns the plate's
 * rectangle, or null when the picture already fills its image edge to edge.
 * @param {Uint8ClampedArray|Uint8Array} px  RGBA pixels
 */
export function autoCrop(px, w, h) {
  const s = Math.max(4, Math.min(20, Math.floor(Math.min(w, h) / 20)));
  const samples = [];
  for ( const [x0, y0] of [[0, 0], [w - s, 0], [0, h - s], [w - s, h - s]] ) {
    for ( let y = y0; y < y0 + s; y++ ) for ( let x = x0; x < x0 + s; x++ ) { const i = ((y * w) + x) * 4; samples.push([px[i], px[i + 1], px[i + 2], px[i + 3]]); }
  }
  // A transparent surround: crop to what's opaque.
  const clear = samples.filter(c => c[3] < 20).length > samples.length * 0.8;
  const med = k => { const v = samples.map(c => c[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const bg = [med(0), med(1), med(2)];
  // The corners must agree (a real surround is one plain colour); otherwise the plate already fills the image.
  const spread = samples.reduce((a, c) => a + Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]), 0) / samples.length;
  if ( !clear && (spread > 40) ) return null;
  const differs = (x, y) => {
    const i = ((y * w) + x) * 4;
    if ( clear ) return px[i + 3] >= 20;
    return (px[i + 3] >= 20) && ((Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2])) > 90);
  };
  // A row belongs to the plate once even a little of it differs (the tips of corner ornaments often stick out alone).
  const rowHit = y => { let n = 0; for ( let x = 0; x < w; x += 2 ) if ( differs(x, y) ) n++; return n / Math.ceil(w / 2) > 0.04; };
  const colHit = x => { let n = 0; for ( let y = 0; y < h; y += 2 ) if ( differs(x, y) ) n++; return n / Math.ceil(h / 2) > 0.04; };
  let y0 = 0, y1 = h - 1, x0 = 0, x1 = w - 1;
  while ( (y0 < y1) && !rowHit(y0) ) y0++;
  while ( (y1 > y0) && !rowHit(y1) ) y1--;
  while ( (x0 < x1) && !colHit(x0) ) x0++;
  while ( (x1 > x0) && !colHit(x1) ) x1--;
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  if ( (cw < w * 0.2) || (ch < h * 0.2) ) return null;               // found nothing sensible
  if ( (cw >= w * 0.97) && (ch >= h * 0.97) ) return null;           // already edge to edge
  return { x: x0, y: y0, w: cw, h: ch };
}

/**
 * How much each column (or row) differs from the next, averaged: small where the image is steady. `from`/`to` limit
 * the other direction (e.g. only the left edge strip when looking down the rows).
 */
function profile(px, w, h, axis, from = 0, to = null) {
  const n = axis === "x" ? w - 1 : h - 1, m = axis === "x" ? h : w;
  const j1 = Math.min(m, to ?? m);
  const out = new Float64Array(n);
  const step = Math.max(1, Math.floor((j1 - from) / 400));
  for ( let i = 0; i < n; i++ ) {
    let sum = 0, cnt = 0;
    for ( let j = from; j < j1; j += step ) {
      const a = axis === "x" ? ((j * w) + i) * 4 : ((i * w) + j) * 4;
      const b = axis === "x" ? a + 4 : a + (w * 4);
      sum += Math.abs(px[a] - px[b]) + Math.abs(px[a + 1] - px[b + 1]) + Math.abs(px[a + 2] - px[b + 2]); cnt++;
    }
    out[i] = sum / (cnt * 3);
  }
  // A little smoothing (5 wide).
  const sm = new Float64Array(n);
  for ( let i = 0; i < n; i++ ) { let s = 0, c = 0; for ( let k = -2; k <= 2; k++ ) { const j = i + k; if ( (j >= 0) && (j < n) ) { s += out[j]; c++; } } sm[i] = s / c; }
  return sm;
}

/** The longest steady run in the middle: its start and end, or null. */
function steadyBand(p) {
  const n = p.length;
  const mid = Array.from(p.slice(Math.floor(n / 4), Math.floor(3 * n / 4))).sort((a, b) => a - b);
  const thr = (mid[Math.floor(mid.length * 0.6)] ?? 0) * 1.6 + 0.5;
  let best = null, start = null;
  const lo = Math.floor(n / 8), hi = n - Math.floor(n / 8);
  for ( let i = lo; i < hi; i++ ) {
    const steady = p[i] < thr;
    if ( steady && (start === null) ) start = i;
    if ( (!steady || (i === hi - 1)) && (start !== null) ) {
      const end = steady ? i + 1 : i;
      if ( !best || ((end - start) > (best[1] - best[0])) ) best = [start, end];
      start = null;
    }
  }
  return best && ((best[1] - best[0]) >= n * 0.2) ? best : null;
}

/** A frame with a see-through middle: the frame ends where the middle row (or column) turns clear. */
function alphaInsets(px, w, h) {
  const a = (x, y) => px[(((y * w) + x) * 4) + 3];
  const cy = h >> 1, cx = w >> 1;
  if ( a(cx, cy) >= 20 ) return null;                      // the middle isn't clear
  let l = 0; while ( (l < cx) && (a(l, cy) >= 20) ) l++;
  let r = 0; while ( (r < cx) && (a(w - 1 - r, cy) >= 20) ) r++;
  let t = 0; while ( (t < cy) && (a(cx, t) >= 20) ) t++;
  let b = 0; while ( (b < cy) && (a(cx, h - 1 - b) >= 20) ) b++;
  return (l && r && t && b) ? { l, r, t, b } : null;
}

/**
 * Guess the insets (left, top, right, bottom, in pixels of the given image). With `symmetric` (the default), left and
 * right get the same inset, as do top and bottom: the better-supported (smaller) of the two, so decorative edges such as
 * runes, or a gap in a pattern, don't push one side too far in. `steady` is false when nothing steady was found and the
 * fallback (25% of the shorter side) was used: the designer then suggests Tile.
 */
export function guessInsets(px, w, h, { symmetric = true } = {}) {
  let ins = alphaInsets(px, w, h), steady = true;
  if ( !ins ) {
    const bx = steadyBand(profile(px, w, h, "x")), by = steadyBand(profile(px, w, h, "y"));
    if ( bx && by ) {
      ins = { l: bx[0], r: w - bx[1], t: by[0], b: h - by[1] };
      // Ornate corners often reach further than the border band beside them: look down the side edges (and along
      // the top and bottom edges) for where the corner ends and the plain border begins, and keep the larger.
      const sideL = steadyBand(profile(px, w, h, "y", 0, ins.l)), sideR = steadyBand(profile(px, w, h, "y", w - ins.r, w));
      const sideT = steadyBand(profile(px, w, h, "x", 0, ins.t)), sideB = steadyBand(profile(px, w, h, "x", h - ins.b, h));
      const tEdge = [sideL, sideR].filter(Boolean), xEdge = [sideT, sideB].filter(Boolean);
      if ( tEdge.length ) { ins.t = Math.max(ins.t, Math.min(...tEdge.map(b => b[0]))); ins.b = Math.max(ins.b, Math.min(...tEdge.map(b => h - b[1]))); }
      if ( xEdge.length ) { ins.l = Math.max(ins.l, Math.min(...xEdge.map(b => b[0]))); ins.r = Math.max(ins.r, Math.min(...xEdge.map(b => w - b[1]))); }
    }
    else { const f = Math.round(Math.min(w, h) * 0.25); ins = { l: f, r: f, t: f, b: f }; steady = false; }
  }
  if ( symmetric ) { const x = Math.min(ins.l, ins.r), y = Math.min(ins.t, ins.b); ins = { l: x, r: x, t: y, b: y }; }
  const floorX = Math.max(1, Math.round(w * 0.02)), floorY = Math.max(1, Math.round(h * 0.02));
  return { l: Math.max(floorX, ins.l), t: Math.max(floorY, ins.t), r: Math.max(floorX, ins.r), b: Math.max(floorY, ins.b), steady };
}
