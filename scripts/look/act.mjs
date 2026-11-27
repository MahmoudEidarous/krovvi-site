// A page used the way a finger uses it, at a true phone size, through Chrome's own DevTools protocol (no package).
//   node scripts/look/act.mjs <url> <outDir> <steps.json> [--w 390] [--h 760] [--dpr 2] [--wait 3500] [--desktop]
// steps.json is a list, run in order. Each step is one of:
//   { "go": "#st" }                        the page scrolled so that part's top is at the top of the screen (+ "by": px)
//   { "wait": 1200 }                       milliseconds
//   { "shot": "name" }                     a picture of the screen
//   { "tap": ["#stNext", 0.5, 0.5] }       a quick touch on a part, at a place inside it (0..1 across, 0..1 down)
//   { "hold": ["#stNext", 0.5, 0.5, 900] } a touch held for so many milliseconds
//   { "drag": ["#apDeck", 0.8, 0.4, 0.2, 0.4, 260] }   a finger drawn from one place in a part to another, in so many ms
//   { "print": "expression" }              what the page says (JSON)
// Prints the page's size, each print, and any console or page errors. Touches are real touch events, so pointer
// events, taps and touch-action behave as on a phone.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const [url, outDir, stepsFile] = args;
if (!url || !outDir || !stepsFile) throw new Error("usage: node act.mjs <url> <outDir> <steps.json> [options]");
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const mobile = !args.includes("--desktop");
const width = Number(opt("w", mobile ? 390 : 1440));
const height = Number(opt("h", mobile ? 760 : 900));
const dpr = Number(opt("dpr", 2));
const wait = Number(opt("wait", 3500));
const steps = JSON.parse(readFileSync(stepsFile, "utf8"));
mkdirSync(outDir, { recursive: true });

const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "site-act-"));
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
  const errors = [];
  ws.addEventListener("message", (event) => {
    const m = JSON.parse(String(event.data));
    if (m.id && waiting.has(m.id)) {
      waiting.get(m.id)(m);
      waiting.delete(m.id);
    } else if (m.method === "Runtime.exceptionThrown") {
      errors.push(`page error: ${m.params?.exceptionDetails?.exception?.description ?? m.params?.exceptionDetails?.text}`);
    } else if (m.method === "Runtime.consoleAPICalled" && m.params?.type === "error") {
      errors.push(`console error: ${(m.params.args ?? []).map((a) => a.value ?? a.description ?? "").join(" ")}`);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      id += 1;
      waiting.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile });
  if (mobile) {
    await send("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1" });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  }
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Page.navigate", { url });
  await sleep(wait);
  const size = JSON.parse(await evaluate("JSON.stringify({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, vw: window.innerWidth })"));
  console.log(`page ${size.vw} wide, ${size.h} tall${size.w > size.vw ? `, WIDER THAN ITS WINDOW by ${size.w - size.vw}` : ""}`);
  /** A place inside a part, in the screen's own points. */
  const place = async (sel, fx, fy) => {
    const r = JSON.parse(await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return "null"; const r = e.getBoundingClientRect(); return JSON.stringify({ x: r.left, y: r.top, w: r.width, h: r.height }); })()`));
    if (!r) throw new Error(`no such part: ${sel}`);
    return { x: r.x + r.w * fx, y: r.y + r.h * fy };
  };
  const touch = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), radiusX: 9, radiusY: 9, force: 1, id: 1 })) });
  for (const st of steps) {
    if (st.go !== undefined) {
      const y = Number(await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(st.go)}); return e ? e.getBoundingClientRect().top + scrollY : -1; })()`));
      if (y < 0) throw new Error(`no such part: ${st.go}`);
      const to = Math.max(0, y + (st.by ?? 0));
      const from = Number(await evaluate("window.scrollY"));
      const hops = Math.max(1, Math.min(40, Math.round(Math.abs(to - from) / 120)));
      for (let k = 1; k <= hops; k += 1) {
        await evaluate(`window.scrollTo(0, ${from + ((to - from) * k) / hops})`);
        await sleep(16);
      }
    } else if (st.wait !== undefined) await sleep(st.wait);
    else if (st.shot !== undefined) {
      const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 84 });
      writeFileSync(join(outDir, `${st.shot}.jpg`), Buffer.from(shot.result.data, "base64"));
    } else if (st.tap) {
      const p = await place(st.tap[0], st.tap[1] ?? 0.5, st.tap[2] ?? 0.5);
      await touch("touchStart", [p]);
      await sleep(60);
      await touch("touchEnd", []);
    } else if (st.hold) {
      const p = await place(st.hold[0], st.hold[1] ?? 0.5, st.hold[2] ?? 0.5);
      await touch("touchStart", [p]);
      await sleep(st.hold[3] ?? 800);
      await touch("touchEnd", []);
    } else if (st.drag) {
      const [sel, x0, y0, x1, y1, ms = 260] = st.drag;
      const a = await place(sel, x0, y0);
      const b = await place(sel, x1, y1);
      await touch("touchStart", [a]);
      const n = Math.max(6, Math.round(ms / 16));
      for (let k = 1; k <= n; k += 1) {
        await touch("touchMove", [{ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }]);
        await sleep(ms / n);
        // a picture part way, to see the thing follow the finger
        if (st.mid && k === Math.round(n * 0.6)) {
          const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 84 });
          writeFileSync(join(outDir, `${st.mid}.jpg`), Buffer.from(shot.result.data, "base64"));
        }
      }
      await touch("touchEnd", []);
    } else if (st.print !== undefined) console.log(`${st.as ?? "says"}: ${await evaluate(`JSON.stringify(${st.print})`)}`);
  }
  if (errors.length) console.log(errors.slice(0, 12).join("\n"));
  else console.log("no errors");
  ws.close();
} finally {
  chrome.kill("SIGKILL");
  await sleep(200);
  rmSync(profile, { recursive: true, force: true });
}
