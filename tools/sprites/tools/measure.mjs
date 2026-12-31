import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { open } from "../../../tests/lib/drv.mjs";   // the PAT test driver (headless Edge), in this repo
const ROOT = process.argv[2], IMG = process.argv[3], CELL = +process.argv[4], COLS = +process.argv[5], FRAMES = +process.argv[6], ANGLES = +process.argv[7];
const server = createServer(async (req, res) => { try { const p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)); const data = await readFile(p); res.writeHead(200, { "Content-Type": extname(p) === ".html" ? "text/html" : "image/png" }); res.end(data); } catch { res.writeHead(404); res.end(); } }).listen(8877, "127.0.0.1");
const page = await open("sprite", 9341, 400, 300);
try {
  await page.go("http://127.0.0.1:8877/tools/blank.html");
  const r = await page.ev(`const im = new Image(); im.src = ${JSON.stringify("/" + IMG)}; await im.decode();
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
    const out = [];
    for ( let a = 0; a < ${ANGLES}; a++ ) { let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, edge = 0;
      for ( let f = 0; f < ${FRAMES}; f++ ) { const idx = (a * ${FRAMES}) + f, cx = (idx % ${COLS}) * ${CELL}, cy = Math.floor(idx / ${COLS}) * ${CELL};
        const d = x.getImageData(cx, cy, ${CELL}, ${CELL}).data;
        for ( let y = 0; y < ${CELL}; y++ ) for ( let xx = 0; xx < ${CELL}; xx++ ) if ( d[((y * ${CELL}) + xx) * 4 + 3] > 40 ) {
          minX = Math.min(minX, xx); maxX = Math.max(maxX, xx); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          if ( xx < 2 || yy(y) ) edge++; } }
      function yy(y) { return false; }
      out.push({ angle: a, w: +((maxX - minX + 1) / ${CELL}).toFixed(2), h: +((maxY - minY + 1) / ${CELL}).toFixed(2), touchesEdge: minX <= 1 || maxX >= ${CELL} - 2 || minY <= 1 || maxY >= ${CELL} - 2 }); }
    return out;`);
  for ( const o of r ) console.log(JSON.stringify(o));
} finally { page.close(); server.close(); }
