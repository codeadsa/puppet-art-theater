// Renders a creature model into a sprite sheet: a local static server, headless Edge (the PAT test driver), save the PNG.
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { open } from "../../../tests/lib/drv.mjs";   // the PAT test driver (headless Edge), in this repo
const ROOT = process.argv[2], OUTFILE = process.argv[3], OPTS = JSON.parse(process.argv[4] ?? "{}");
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".glb": "model/gltf-binary", ".png": "image/png" };
const server = createServer(async (req, res) => {
  try { const p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)); const data = await readFile(p); res.writeHead(200, { "Content-Type": types[extname(p)] ?? "application/octet-stream" }); res.end(data); }
  catch { res.writeHead(404); res.end(); }
}).listen(8877, "127.0.0.1");
const page = await open("sprite", 9341, 800, 600);
try {
  await page.go(`http://127.0.0.1:8877/tools/${process.env.PAGE ?? "render.html"}`);
  if ( !(await page.waitFor?.("window.ready === true", 60000)) ) for ( let i = 0; i < 120 && !(await page.ev("return window.ready === true").catch(() => false)); i++ ) await new Promise(r => setTimeout(r, 500));
  console.log("clips:", JSON.stringify(await page.ev("return window.clips")));
  const r = await page.ev(`return await window.renderSheet(${JSON.stringify(OPTS)})`);
  await writeFile(OUTFILE, Buffer.from(r.url.split(",")[1], "base64"));
  const base = OUTFILE.replace(/\.png$/, "");
  await writeFile(`${base}-${OPTS.name ?? "orange"}.webp`, Buffer.from(r.webp.split(",")[1], "base64"));
  if ( r.preview ) await writeFile(`${base}-preview.png`, Buffer.from(r.preview.split(",")[1], "base64"));   // render-bird.html: the tinted check picture
  for ( const [name, url] of Object.entries(r.variants ?? {}) ) await writeFile(`${base}-${name}.webp`, Buffer.from(url.split(",")[1], "base64"));
  console.log("box:", JSON.stringify(r.box), "errors:", JSON.stringify(page.errors.slice(0, 3)), "logs:", JSON.stringify(page.logs.slice(0, 3)));
} finally { page.close(); server.close(); }
