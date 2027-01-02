// Drives headless Edge sessions against a test Foundry (default http://127.0.0.1:30011, see ../README.md).
import { spawn, execSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const BASE = process.env.PAT_TEST_URL ?? "http://127.0.0.1:30011";
export const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "shots");
mkdirSync(OUT, { recursive: true });
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const EDGE = process.env.PAT_EDGE ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

export async function open(name, port, w = 1600, h = 900) {
  const edge = spawn(EDGE, ["--headless", "--enable-unsafe-swiftshader", "--use-angle=swiftshader",
    "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",   // PAT-51f: a fake microphone, allowed without asking
    `--user-data-dir=${process.env.TEMP}\\pat-fvtt-${name}`, `--remote-debugging-port=${port}`, `--window-size=${w},${h}`, "about:blank"], { stdio: "ignore" });
  let targets;
  for ( let i = 0; i < 60; i++ ) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
  const page = targets.find(t => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = []; const logs = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if ( m.method === "Runtime.exceptionThrown" ) errors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text);
    if ( m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type) )
      logs.push(`${m.params.type}: ${m.params.args.map(a => a.value ?? a.description ?? "").join(" ")}`.slice(0, 400));
    if ( m.id && pending.has(m.id) ) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });

  const s = {
    name, errors, logs, send,
    async ev(expr) {
      const r = await send("Runtime.evaluate", { expression: `(async () => { ${expr.includes("return") ? expr : `return (${expr});`} })()`, awaitPromise: true, returnByValue: true });
      if ( r.result?.exceptionDetails ) throw new Error(`[${name}] ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
      return r.result?.result?.value;
    },
    async go(url) { await send("Page.navigate", { url }); await sleep(500); },
    async until(expr, ms = 60000) {
      const end = Date.now() + ms;
      while ( Date.now() < end ) { try { if ( await s.ev(expr) ) return true; } catch {} await sleep(300); }
      throw new Error(`[${name}] timed out waiting for: ${expr}`);
    },
    /** Log in as a user and wait until the game is ready. */
    async join(user, password = "") {
      await s.go(`${BASE}/join`);
      await s.until("document.readyState === 'complete' && !!window.game?.users?.size");
      const st = await s.ev(`return fetch("/join", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join", userId: game.users.find(u => u.name === ${JSON.stringify(user)})?.id, password: ${JSON.stringify(password)} }) }).then(r => r.status + " " + r.statusText)`);
      if ( !st.startsWith("200") ) throw new Error(`[${name}] join ${user}: ${st}`);
      await s.go(`${BASE}/game`);
      await s.until("window.game?.ready === true", 120000);
      await sleep(1500);
      // Headless Edge has no GPU: hide Foundry's warning banner, and close the user-config window it opens for a new player.
      await s.ev(`for ( const a of foundry.applications.instances.values() ) if ( a.constructor.name === "UserConfig" ) await a.close();
        const n = document.getElementById("notifications"); if ( n ) n.style.display = "none"; return true`);
    },
    async shot(file) {
      const r = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(`${OUT}/${file}`, Buffer.from(r.result.data, "base64"));
    },
    /** A clip of the page (x, y, width, height in px). */
    async clip(file, c) {
      const r = await send("Page.captureScreenshot", { format: "png", clip: { ...c, scale: 1 } });
      writeFileSync(`${OUT}/${file}`, Buffer.from(r.result.data, "base64"));
    },
    /** Real mouse events at page coordinates. */
    async mouse(type, x, y, extra = {}) { await send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1, ...extra }); },
    async move(x, y) { await s.mouse("mouseMoved", x, y); },
    async click(x, y, extra = {}) { await s.mouse("mouseMoved", x, y); await s.mouse("mousePressed", x, y, extra); await s.mouse("mouseReleased", x, y, extra); },
    /** A click stamped as a real one (press and release 50 ms apart), however long the page takes to handle the press. */
    async tap(x, y) { const t0 = Date.now() / 1000; await s.mouse("mouseMoved", x, y); await s.mouse("mousePressed", x, y, { timestamp: t0 }); await s.mouse("mouseReleased", x, y, { timestamp: t0 + 0.05 }); },
    async dblclick(x, y) { await s.mouse("mouseMoved", x, y); for ( const n of [1, 2] ) { await s.mouse("mousePressed", x, y, { clickCount: n }); await s.mouse("mouseReleased", x, y, { clickCount: n }); } },
    /** A real key press (Escape, Enter, a letter…), with the key codes Chromium needs. */
    async key(key, extra = {}) {
      const named = { Escape: [27, "Escape"], Enter: [13, "Enter"], Tab: [9, "Tab"], Backspace: [8, "Backspace"], Delete: [46, "Delete"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"] }[key];
      const one = key.length === 1;
      const vk = named ? named[0] : (one ? key.toUpperCase().charCodeAt(0) : 0);
      const code = named ? named[1] : (one ? (/[a-z]/i.test(key) ? `Key${key.toUpperCase()}` : `Digit${key}`) : key);
      const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, ...extra };
      await send("Input.dispatchKeyEvent", { type: one ? "keyDown" : "rawKeyDown", ...base, text: one ? key : undefined });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    },
    /** Type text into whatever has the focus, one character at a time (each one fires its own input event). */
    async type(text) { for ( const ch of text ) { await send("Input.insertText", { text: ch }); await sleep(40); } },
    /** Ends this session's whole Edge process tree (helper processes outlive a plain kill on Windows). */
    close() {
      try { ws.close(); } catch {}
      try { execSync(`powershell -NoProfile -c "Get-CimInstance Win32_Process -Filter \\"Name='msedge.exe'\\" | ? { $_.CommandLine -match 'pat-fvtt-${name}\\b' } | % { Stop-Process -Id $_.ProcessId -Force -EA 0 }"`, { stdio: "ignore" }); } catch {}
    }
  };
  return s;
}
