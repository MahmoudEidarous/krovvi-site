// How soon the first screen is there on a phone on mobile data: the page opened in Chrome at a phone's size with the
// network and the processor slowed the way DevTools slows them, and the clock read at each moment that matters.
//   node scripts/look/first.mjs <url> [--net fast4g|slow4g|none] [--cpu 4] [--w 390] [--h 760] [--shots <dir>]
// Prints, in milliseconds from the moment the link is opened: the first paint, when the name's letters are seen, when
// the first phone is seen, when the page's script has started, and when the first phone's picture has come. With
// --shots, a picture of the screen every 250 ms for the first 4 seconds.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const url = args[0];
if (!url) throw new Error("usage: node first.mjs <url> [options]");
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const width = Number(opt("w", 390));
const height = Number(opt("h", 760));
const cpu = Number(opt("cpu", 4));
const net = opt("net", "fast4g");
const shots = opt("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
// DevTools' own presets: latency in ms, throughput in bytes a second
const NETS = { fast4g: { latency: 165, down: (9 * 1024 * 1024) / 8, up: (1.5 * 1024 * 1024) / 8 }, slow4g: { latency: 562, down: (1.6 * 1024 * 1024) / 8, up: (750 * 1024) / 8 } };

const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "site-first-"));
const chrome = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "--autoplay-policy=no-user-gesture-required", "about:blank"],
  { stdio: "ignore" }
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let target = null;
  for (let i = 0; i < 60 && !target; i += 1) {
    await sleep(200);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === "page") ?? null;
    } catch {
      /* not up yet */
    }
  }
  if (!target) throw new Error("Chrome did not come up");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const waiting = new Map();
  ws.addEventListener("message", (event) => {
    const m = JSON.parse(String(event.data));
    if (m.id && waiting.has(m.id)) {
      waiting.get(m.id)(m);
      waiting.delete(m.id);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      waiting.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 3, mobile: true });
  await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1" });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Network.enable");
  if (NETS[net]) await send("Network.emulateNetworkConditions", { offline: false, latency: NETS[net].latency, downloadThroughput: NETS[net].down, uploadThroughput: NETS[net].up });
  if (cpu > 1) await send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await send("Runtime.enable");
  await send("Page.enable");
  // a watcher put in the page before anything of its own runs: it notes when each thing is first seen
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const T = (window.__first = {}); const seen = (k) => { if (T[k] === undefined) T[k] = Math.round(performance.now()); };
      const look = () => {
        // before the page's stylesheet is there nothing is styled, so nothing read here would be what a person sees
        const hi = document.getElementById('heroIn'); if (!hi || getComputedStyle(hi).display !== 'flex' || !getComputedStyle(document.documentElement).getPropertyValue('--k1')) return requestAnimationFrame(look);
        const ch = document.querySelector('#atitle .ch'); if (ch && Number(getComputedStyle(ch).opacity) > 0.5) seen('name');
        const last = document.querySelector('#atitle .ln:last-child .ch:last-child'); if (last && Number(getComputedStyle(last).opacity) > 0.9) seen('nameWhole');
        const ph = document.getElementById('heroPh'); if (ph) { const pc = getComputedStyle(ph); if (pc.visibility !== 'hidden' && Number(pc.opacity) > 0.5) seen('phone'); }
        const im = document.querySelector('#heroScr img'); if (im && im.complete && im.naturalWidth) seen('phonePicture');
        if (window.__kl) seen('script');
        const cap = document.getElementById('cap'); if (cap && Number(getComputedStyle(cap).opacity) > 0.5) seen('topBar');
        if (document.fonts && document.fonts.check('800 40px "Baloo 2"')) seen('fontChecked');
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.name === 'first-paint') T.firstPaint = Math.round(e.startTime); if (e.name === 'first-contentful-paint') T.firstContent = Math.round(e.startTime); })).observe({ type: 'paint', buffered: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { T.largest = Math.round(e.startTime); (T.largestWas = T.largestWas || []).push([Math.round(e.startTime), Math.round(e.size), e.element ? (e.element.tagName + '.' + String(e.element.className).slice(0, 24) + (e.element.dataset && e.element.dataset.shot ? ' ' + e.element.dataset.shot : '')) : '?']); })).observe({ type: 'largest-contentful-paint', buffered: true });
    })();`,
  });
  const t0 = Date.now();
  await send("Page.navigate", { url });
  if (shots) {
    for (let k = 1; k <= 16; k += 1) {
      const due = t0 + k * 250;
      await sleep(Math.max(0, due - Date.now()));
      const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 60 });
      if (shot.result?.data) writeFileSync(join(shots, `t-${String(k * 250).padStart(4, "0")}.jpg`), Buffer.from(shot.result.data, "base64"));
    }
  }
  await sleep(Math.max(0, t0 + 9000 - Date.now()));
  const T = JSON.parse((await evaluate("JSON.stringify(window.__first || {})")) || "{}");
  const order = ["firstPaint", "firstContent", "name", "nameWhole", "phone", "phonePicture", "topBar", "script", "largest"];
  console.log(`${net}, processor slowed ${cpu} times, ${width} wide:`);
  for (const k of order) console.log(`  ${k.padEnd(13)} ${T[k] === undefined ? "never" : `${T[k]} ms`}`);
  if (T.largestWas) console.log(`  largest, each candidate (ms, size, what): ${JSON.stringify(T.largestWas)}`);
  ws.close();
} finally {
  chrome.kill("SIGKILL");
  await sleep(200);
  rmSync(profile, { recursive: true, force: true });
}
