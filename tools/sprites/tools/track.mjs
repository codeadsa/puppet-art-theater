import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { open } from "../../../tests/lib/drv.mjs";   // the PAT test driver (headless Edge), in this repo
const ROOT = process.argv[2];
const types = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".png": "image/png" };
const server = createServer(async (req, res) => { try { const p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)); const data = await readFile(p); res.writeHead(200, { "Content-Type": types[extname(p)] ?? "application/octet-stream" }); res.end(data); } catch { res.writeHead(404); res.end(); } }).listen(8877, "127.0.0.1");
const page = await open("sprite", 9341, 400, 300);
try {
  await page.go(`http://127.0.0.1:8877/tools/${process.env.PAGE ?? "render.html"}`);
  for ( let i = 0; i < 120 && !(await page.ev("return window.ready === true").catch(() => false)); i++ ) await new Promise(r => setTimeout(r, 500));
  const { duration: d0, from = 0, to, ys } = await page.ev(`return window.wingTrack(${JSON.stringify(process.env.CLIP ?? "hover")}, 360)`);
  const duration = d0 ?? (to - from);   // render-bird.html gives the stretch (from / to, seconds) instead
  const peaks = []; for ( let i = 0; i < ys.length; i++ ) { const a = ys[(i - 1 + ys.length) % ys.length], b = ys[i], c = ys[(i + 1) % ys.length]; if ( b > a && b >= c && b > (Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * 0.6)) ) peaks.push(i); }
  console.log("clip:", duration.toFixed(3), "s · wingbeats (tip high points):", peaks.length, "at", peaks.map(p => (p / ys.length).toFixed(3)).join(", "), "· seconds:", peaks.map(p => (from + ((p / ys.length) * duration)).toFixed(3)).join(", "));
  const line = ys.map(y => " .:-=+*#%@"[Math.round(((y - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys))) * 9)]).join("");
  console.log(line.slice(0, 120)); console.log(line.slice(120));
} finally { page.close(); server.close(); }
