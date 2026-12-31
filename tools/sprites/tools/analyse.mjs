// Runs window.analyse() (or another expression) on a page and prints the result: node analyse.mjs <workspace> <page> [expr]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { open } from "../../../tests/lib/drv.mjs";   // the PAT test driver (headless Edge), in this repo
const ROOT = process.argv[2], PAGE = process.argv[3], EXPR = process.argv[4] ?? "window.analyse()";
const types = { ".html": "text/html", ".js": "text/javascript", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg" };
const server = createServer(async (req, res) => { try { const p = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)); const data = await readFile(p); res.writeHead(200, { "Content-Type": types[extname(p)] ?? "application/octet-stream" }); res.end(data); } catch { res.writeHead(404); res.end(); } }).listen(8877, "127.0.0.1");
const page = await open("sprite", 9341, 400, 300);
try {
  await page.go(`http://127.0.0.1:8877/tools/${PAGE}`);
  for ( let i = 0; i < 240 && !(await page.ev("return window.ready === true").catch(() => false)); i++ ) await new Promise(r => setTimeout(r, 500));
  console.log(JSON.stringify(await page.ev(`return ${EXPR}`)));
  console.log("errors:", JSON.stringify(page.errors.slice(0, 3)));
} finally { page.close(); server.close(); }
