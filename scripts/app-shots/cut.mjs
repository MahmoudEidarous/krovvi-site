// Sizes and cuts the app's raw screens (take.sh) into what krovvi.com serves, and writes public/app/shots.json.
//
//   node scripts/app-shots/cut.mjs [--raw ~/.krovvi/site19/raw] [--theme purple] [--only name,name]
//
// For every raw picture <name>.png (the phone's own 3x, 1206 x 2622):
//   public/app/<theme>/<name>.webp      804 wide (2x of the 402 point screen)
//   public/app/<theme>/<name>@3x.webp   1206 wide, for a phone drawn large or seen on a phone
// For a card's scene (card-<name>.png): the exchange alone, what was said, Krovvi's reply and the card under it, cut out
// of the chat between the top bar and the row of small marks under the reply:
//   public/app/<theme>/x-<name>.webp and x-<name>@3x.webp, and its size in points in shots.json (so the page holds its room).
// An exchange taller than the screen is taken twice (take.sh tall: card-<name>.png on its start, card-<name>-b.png on its
// end) and joined here where the two show the same rows of the card.
// Purple is cut first: where its exchanges were cut is kept (shots.json cuts) and every other colour is cut in the very
// same places, so a picture, its film and the room the page holds for them agree in every colour.
// For every raw film <name>.mov: <name>.mp4 (804 wide, from just before the first move to just after the last),
// <name>.webp (its first moment) and, from <name>-end.png, <name>-end.webp (its last, sharper than the film's).
// 27 November 2026: hero-in (the hero playing in from its opening), voice (a voice note playing), home, three asked
// exchanges (x-month, x-weight, x-weather) and the apps' pages as the phone opens them (page-fitness, -entertainment,
// -habits, -todo, -kitchen) join the names served; every older name stays.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const HERE = dirname(fileURLToPath(import.meta.url));
const SITE = join(HERE, "..", "..");
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const RAW = opt("raw", join(homedir(), ".krovvi/site19/raw"));
const THEME = opt("theme", "purple");
const ONLY = opt("only", "")
  .split(",")
  .filter(Boolean);
const OUT = join(SITE, "public/app", THEME);
mkdirSync(OUT, { recursive: true });

const POINTS = 402; // the phone's screen, in points
const W3 = 1206;
const W2 = 804;
const want = (name) => !ONLY.length || ONLY.includes(name);

async function webp(input, name) {
  await sharp(input).resize({ width: W2, kernel: "lanczos3" }).webp({ quality: 86, effort: 6 }).toFile(join(OUT, `${name}.webp`));
  await sharp(input).resize({ width: W3, kernel: "lanczos3" }).webp({ quality: 84, effort: 6 }).toFile(join(OUT, `${name}@3x.webp`));
}

/**
 * Where an exchange stands in a card's scene: from the top of what they said to the bottom of the card. Read off the
 * picture itself: a row belongs to a bubble or the card when a good part of it is far from the chat's ground at the
 * picture's left edge (the ground is a soft sky, so each row is compared with its own edge).
 */
async function exchangeBox(file) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  // under the top row (its buttons end at 106 points since 23 November 2026); the day's capsule under it is passed over
  // by its own rule below, so a question standing right under the row (a chat scrolled to its end) is not cut into
  const top0 = Math.round(height * 0.135); // 118 points: the top row's shadow fades out at 116
  const bottom0 = Math.round(height * 0.84); // over the text box
  const busy = [];
  const centred = [];
  for (let y = 0; y < height; y += 1) {
    const row = y * width * channels;
    const gr = data[row + 6 * channels];
    const gg = data[row + 6 * channels + 1];
    const gb = data[row + 6 * channels + 2];
    let far = 0;
    let first = -1;
    let last = -1;
    for (let x = 0; x < width; x += 2) {
      const p = row + x * channels;
      if (Math.abs(data[p] - gr) + Math.abs(data[p + 1] - gg) + Math.abs(data[p + 2] - gb) > 14) {
        far += 2;
        if (first < 0) first = x;
        last = x;
      }
    }
    busy.push(far / width);
    // a row whose marks stand in the middle, clear of both sides: the day's capsule, never a bubble (theirs keep to the
    // right, Krovvi's and the cards to the left)
    centred.push(first > width * 0.2 && last < width * 0.8);
  }
  // the day's line ("Today 11:01", a small capsule in the middle since 23 November 2026): the exchange starts at the
  // first row that is mostly a bubble and not that capsule
  let top = top0;
  while (top < bottom0 && (busy[top] < 0.2 || centred[top])) top += 1;
  // the card is the last wide block; the small marks under it are narrow, so the end is the last row wider than a third
  let bottom = bottom0;
  while (bottom > top && busy[bottom] < 0.5) bottom -= 1;
  return { top, bottom, height, width };
}

/** The part of a card's scene that is its exchange, in the picture's own pixels: the same cut for its picture and its film. */
async function exchangeCut(file) {
  const box = await exchangeBox(file);
  // a little of the chat's ground over it, and room under it for the card's soft shadow (never the small marks below)
  const y = Math.max(0, box.top - 24);
  const h = Math.min(box.height - y, box.bottom - box.top + 24 + 36);
  return { y, h: h - (h % 2), width: box.width };
}

/**
 * An exchange taller than the screen, taken twice: `file` stands on its start, `fileB` on its end. How far the chat
 * moved between the two is read off the pictures (a band of the card in the first, found again in the second), and
 * the cut is the first from what they said down to a seam inside that band, then the second from the same row on.
 */
async function tallCut(file, fileB) {
  const a = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(fileB).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, channels } = a.info;
  const k = width / POINTS;
  const y0 = Math.round(560 * k);
  const y1 = Math.round(640 * k);
  let best = null;
  for (let d = Math.round(40 * k); d <= Math.round(520 * k); d += 1) {
    if (y0 - d < Math.round(150 * k)) break; // the band stays under the app's top in the second picture
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y += 3) {
      const ra = y * width * channels;
      const rb = (y - d) * width * channels;
      for (let x = Math.round(width * 0.12); x < width * 0.88; x += 4) {
        const pa = ra + x * channels;
        const pb = rb + x * channels;
        sum += Math.abs(a.data[pa] - b.data[pb]) + Math.abs(a.data[pa + 1] - b.data[pb + 1]) + Math.abs(a.data[pa + 2] - b.data[pb + 2]);
        n += 1;
      }
    }
    const cost = sum / n;
    if (!best || cost < best.cost) best = { d, cost };
  }
  if (!best || best.cost > 6) throw new Error(`the two pictures of ${basename(file)} do not join (nearest ${best ? best.cost.toFixed(1) : "none"})`);
  const top = (await exchangeBox(file)).top;
  const bottom = (await exchangeBox(fileB)).bottom;
  const seam = Math.round(600 * k);
  const y = Math.max(0, top - 24);
  const h = seam - y + (bottom + 36 - (seam - best.d));
  return { y, h: h - (h % 2), width, seam, d: best.d };
}

/** Where a card's scene is cut: purple's own reading, and for every other colour the place purple was cut. */
async function cutOf(name, file) {
  if (THEME !== "purple" && cuts[name]) return cuts[name];
  const fileB = file.replace(/\.png$/, "-b.png");
  // taken twice, but the finger moved nothing (the exchange fit the screen after all): one picture is the whole of it
  const joined = existsSync(fileB) ? await tallCut(file, fileB).catch((error) => (console.log(`one picture for ${name}: ${error.message}`), null)) : null;
  const cut = joined ?? (await exchangeCut(file));
  if (THEME === "purple") cuts[name] = cut;
  return cut;
}

async function exchange(file, name, at) {
  const { y, h, width } = at;
  let cut = sharp(file).extract({ left: 0, top: y, width, height: h });
  if (at.seam) {
    // the first picture down to the seam, the second from the same row of the card on
    const h1 = at.seam - y;
    const partA = await sharp(file).removeAlpha().extract({ left: 0, top: y, width, height: h1 }).png().toBuffer();
    const partB = await sharp(file.replace(/\.png$/, "-b.png")).removeAlpha().extract({ left: 0, top: at.seam - at.d, width, height: h - h1 }).png().toBuffer();
    const whole = await sharp({ create: { width, height: h, channels: 3, background: "#ffffff" } }).composite([{ input: partA, top: 0, left: 0 }, { input: partB, top: h1, left: 0 }]).png().toBuffer();
    cut = sharp(whole);
  }
  await cut.clone().resize({ width: W2, kernel: "lanczos3" }).webp({ quality: 88, effort: 6 }).toFile(join(OUT, `x-${name}.webp`));
  await cut.clone().webp({ quality: 86, effort: 6 }).toFile(join(OUT, `x-${name}@3x.webp`));
  return [POINTS, Math.round((h / width) * POINTS)];
}

/** A band of a screen, from one height to another in points: the app's top, its text box, a game without the phone's own bar. */
async function band(file, name, fromPt, toPt) {
  const meta = await sharp(file).metadata();
  const k = meta.width / POINTS;
  const cut = sharp(file).extract({ left: 0, top: Math.round(fromPt * k), width: meta.width, height: Math.round((toPt - fromPt) * k) });
  await cut.clone().resize({ width: W2, kernel: "lanczos3" }).webp({ quality: 88, effort: 6 }).toFile(join(OUT, `${name}.webp`));
  await cut.clone().webp({ quality: 86, effort: 6 }).toFile(join(OUT, `${name}@3x.webp`));
  return [POINTS, Math.round(toPt - fromPt)];
}

const ffmpeg = (a) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a], { stdio: ["ignore", "pipe", "pipe"] });
const probe = (file) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString().trim());

/** When the picture first moves and when it last settles, from the film itself. */
function moves(file) {
  let log = "";
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-i", file, "-vf", "freezedetect=n=0.0006:d=0.3", "-map", "0:v", "-f", "null", "-"], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    log = String(e.stderr ?? "");
  }
  if (!log) {
    const r = execFileSync("sh", ["-c", `ffmpeg -hide_banner -i '${file}' -vf freezedetect=n=0.0006:d=0.3 -map 0:v -f null - 2>&1 || true`]).toString();
    log = r;
  }
  const ev = [...log.matchAll(/freeze_(start|end): ([0-9.]+)/g)].map((m) => [m[1], Number(m[2])]);
  const firstEnd = ev.find((e) => e[0] === "end")?.[1] ?? null;
  let lastStart = null;
  for (const [kind, t] of ev) lastStart = kind === "start" ? t : null;
  // every moment the picture starts to move, for a start read after a given moment; and each still stretch [from, to]
  const ends = ev.filter((e) => e[0] === "end").map((e) => e[1]);
  const stills = [];
  for (let i = 0; i < ev.length; i += 1) if (ev[i][0] === "start") stills.push([ev[i][1], ev[i + 1]?.[0] === "end" ? ev[i + 1][1] : Infinity]);
  return { firstEnd, lastStart, ends, stills };
}

/**
 * The first moment a film shows the scene's own page (27 November 2026): Home's apps button, at the top left, drawn
 * where it stands at the film's end. A chat that types by itself is filmed from the bench's empty page before it (take.sh
 * ask), which has no such button; the site's story must open on the scene itself, never on that page.
 */
function sceneAt(file) {
  const dims = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]).toString().trim().split(",").map(Number);
  const k = dims[0] / POINTS;
  const box = { x: Math.round(12 * k), y: Math.round(60 * k), w: Math.round(48 * k), h: Math.round(48 * k) };
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `fps=30,crop=${box.w}:${box.h}:${box.x}:${box.y},format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 29 });
  const n = box.w * box.h;
  const frames = Math.floor(raw.length / n);
  if (frames < 2) return 0;
  const last = raw.subarray((frames - 1) * n, frames * n);
  for (let i = 0; i < frames; i += 1) {
    const frame = raw.subarray(i * n, (i + 1) * n);
    let d = 0;
    for (let j = 0; j < n; j += 3) d += Math.abs(frame[j] - last[j]);
    if (d / (n / 3) < 5) return i / 30;
  }
  return 0;
}

/**
 * When a film's picture has become its last picture: the last moment any part of it still differs from the film's
 * final frame (27 November 2026). Read at 30 frames a second from a small grey copy, block by block, so that a small
 * change counts as much as a large one: the streak's chip in the chat's top row lights a moment after the reply and
 * is a fiftieth of the screen, moves() reads the whole picture and does not see it, and for some films its list comes
 * out of order (the simulator's films carry frames only when the screen changes, a few with times that go backwards).
 * Found on `flame`: in ocean, coral and mono the film ended before the flame lit, in ocean before the last reply was
 * whole, and the end picture then faded in over it.
 */
function settles(file) {
  const w = 134;
  const h = 290; // a third of the screen's points
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `fps=30,scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 30 });
  const n = w * h;
  const frames = Math.floor(raw.length / n);
  if (frames < 2) return 0;
  const last = raw.subarray((frames - 1) * n, frames * n);
  const B = 8; // a block of 8 by 8 of these is 24 by 24 points
  for (let i = frames - 2; i >= 0; i -= 1) {
    const f = raw.subarray(i * n, (i + 1) * n);
    for (let by = 0; by + B <= h; by += B) {
      for (let bx = 0; bx + B <= w; bx += B) {
        let d = 0;
        for (let y = by; y < by + B; y += 1) {
          const o = y * w;
          for (let x = bx; x < bx + B; x += 1) d += Math.abs(f[o + x] - last[o + x]);
        }
        if (d / (B * B) > 6) return (i + 1) / 30;
      }
    }
  }
  return 0;
}

/** The first frame a film carries at or after a moment. A cut asked from a still stretch begins on it: the films carry no frames while nothing moves. */
function frameFrom(file, at) {
  const times = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "frame=pts_time", "-of", "csv=p=0", file], { maxBuffer: 1 << 26 })
    .toString()
    .split("\n")
    .map((t) => Number.parseFloat(t))
    .filter((t) => Number.isFinite(t) && t >= at - 0.001);
  return times.length ? Math.min(...times) : at;
}

async function film(file, name, how, cut = null) {
  const dur = probe(file);
  const { firstEnd, lastStart, stills } = moves(file);
  let start = 0;
  if (how === "tap" && firstEnd !== null) start = Math.max(0, firstEnd - (cut ? 0.6 : 0.35));
  if (how === "ask") {
    // from the scene's own page, whole (its top row drawn, the flame's glyph in it, which comes a moment after the
    // page), standing still about 0.4 s before its first move: the end of the first still stretch of half a second
    // or more after the page is there
    const at = sceneAt(file);
    const still = stills.find(([from, to]) => from >= at - 0.05 && to - from >= 0.5) ?? null;
    start = still === null ? at : Math.max(still[0], Math.min(still[1], dur) - 0.4);
  }
  // the hero playing in: about half a second of the chat as it stood last night, then the check-in's steps
  if (how === "play" && firstEnd !== null) start = Math.max(0, firstEnd - 0.6);
  if (how === "run") start = 0.2;
  let end = Math.min(dur, (lastStart ?? dur) + (cut ? 0.9 : 0.6));
  if (end - start < 1) end = dur;
  // A whole screen's film ends only once its picture has settled, 0.4 s after (or where the raw film ends), so that it
  // ends on its end picture. The cut begins on the first frame at or after `start` and runs for end - start from
  // there, so that is where it is measured from. An exchange's film has no end picture and is cut as it always was.
  if (!cut) {
    const settled = settles(file);
    const shown = frameFrom(file, start) + (end - start);
    const wanted = Math.min(dur, settled + 0.4);
    if (settled > 0 && shown < wanted - 0.03) end += wanted - shown;
  }
  // an exchange's film is the same cut as its picture, so the one lies exactly over the other
  const crop = cut ? `crop=${cut.width}:${cut.h}:0:${cut.y},` : "";
  ffmpeg(["-ss", String(start), "-to", String(end), "-i", file, "-vf", `${crop}fps=30,scale=${W2}:-2:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "slow", "-crf", cut ? "20" : "23", "-profile:v", "high", "-movflags", "+faststart", "-an", join(OUT, `${name}.mp4`)]);
  if (!cut) {
    const first = join(RAW, `_first-${name}.png`);
    ffmpeg(["-ss", String(start), "-i", file, "-frames:v", "1", first]);
    await webp(first, name);
  }
  return Number(probe(join(OUT, `${name}.mp4`)).toFixed(2));
}

const shotsPath = join(SITE, "public/app/shots.json");
const old = existsSync(shotsPath) ? JSON.parse(readFileSync(shotsPath, "utf8")) : {};
const themes = old.themes ?? {};
const mine = themes[THEME] ?? {};
const stills = new Set(ONLY.length ? (mine.stills ?? []) : []);
const films = ONLY.length ? { ...(mine.films ?? {}) } : {};
const sizes = { ...(old.sizes ?? {}) };
const cuts = { ...(old.cuts ?? {}) };
// How each film starts, by its name: a tap's film from just before the first move; a chat that types by itself from the open.
const HOW = { vent: "ask", memory: "ask", news: "ask", flame: "ask", "hero-in": "play", "card-focus": "run" };
/** What the page shows today: only these are sized and served (the raw folder keeps everything that was taken). */
const USED = new Set([
  "hero", "hero-great", "hero-okay", "hero-low", "hero-great-end", "hero-okay-end", "hero-low-end", "hero-in", "hero-in-end",
  "vent", "vent-end", "checkin", "checkin-end", "news", "news-end", "memory", "memory-end", "days", "days-end", "flame", "flame-end",
  "voice", "voice-end", "home",
  "card-water", "card-skin", "card-focus", "card-sleep", "card-meal", "card-fitness", "card-reading", "card-money", "card-study", "card-shop",
  "card-month", "card-weight", "card-weather",
  "page-money", "page-study", "page-food", "page-health", "page-habits-own", "page-todo-own", "page-library", "page-shopping",
  "page-fitness", "page-entertainment", "page-habits", "page-todo", "page-kitchen",
  "game-chess-mid", "game-four-mid", "game-five-mid", "game-sudoku-mid", "game-fleet-mid", "game-hunt-mid", "game-higher-mid", "game-groups-mid", "game-trivia-mid", "game-countries-mid",
]);

const files = readdirSync(RAW).filter((f) => USED.has(basename(basename(f, ".png"), ".mov")));
for (const f of files.filter((x) => x.endsWith(".png")).sort()) {
  const name = basename(f, ".png");
  if (!want(name)) continue;
  if (name.startsWith("card-")) {
    // a card's scene is served as its exchange alone
    const key = name.slice(5);
    sizes[`x-${key}`] = await exchange(join(RAW, f), key, await cutOf(name, join(RAW, f)));
    stills.add(`x-${key}`);
  } else if (name.startsWith("game-") || name.startsWith("page-")) {
    // a game or an app's page without the phone's own bar over it or its home line under it: the page as it is
    sizes[name] = await band(join(RAW, f), name, 52, 856);
    stills.add(name);
  } else {
    await webp(join(RAW, f), name);
    stills.add(name);
    if (name === "hero") {
      // the app's own top and its text box, for the phone the chat is scrolled in
      sizes["chrome-top"] = await band(join(RAW, f), "chrome-top", 0, 139);
      sizes["chrome-bot"] = await band(join(RAW, f), "chrome-bot", 748, 874);
      stills.add("chrome-top");
      stills.add("chrome-bot");
    }
  }
  console.log(`picture ${name}`);
}
for (const f of files.filter((x) => x.endsWith(".mov")).sort()) {
  const name = basename(f, ".mov");
  if (!want(name)) continue;
  if (name.startsWith("card-")) {
    // a card's film is served as its exchange alone, cut as its picture is (x-<name>.mp4 over x-<name>.webp)
    const key = name.slice(5);
    const cut = await cutOf(name, join(RAW, `${name}.png`));
    films[`x-${key}`] = await film(join(RAW, f), `x-${key}`, HOW[name] ?? "tap", cut);
    console.log(`film x-${key}: ${films[`x-${key}`]}s`);
    continue;
  }
  films[name] = await film(join(RAW, f), name, HOW[name] ?? "tap");
  stills.add(name);
  console.log(`film ${name}: ${films[name]}s`);
}
themes[THEME] = { stills: [...stills].sort(), films };
const framesPath = join(RAW, "frames.json");
const frames = { ...(old.frames ?? {}), ...(existsSync(framesPath) ? JSON.parse(readFileSync(framesPath, "utf8")) : {}) };
const stamp = new Date();
const pad = (n) => String(n).padStart(2, "0");
const taken = `${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())} ${pad(stamp.getHours())}:${pad(stamp.getMinutes())}`;
writeFileSync(shotsPath, `${JSON.stringify({ taken, screen: [POINTS, 874], themes, frames, sizes, cuts }, null, 2)}\n`);
console.log(`shots.json: ${stills.size} pictures, ${Object.keys(films).length} films`);
