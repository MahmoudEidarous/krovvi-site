import type { ThreadMessageLike } from '@assistant-ui/react-native';
import { File, Paths } from 'expo-file-system';
import { Redirect, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LabChat, type LabStep } from '@/app/agent';
import { primeCard } from '@/components/answer/cards';
import { AppScreen } from '@/components/apps/app-screen';
import { noteAppsSeen } from '@/components/apps/apps-tip';
import { InApp } from '@/components/apps/in-app';
import { NinePage } from '@/components/apps/nine-page';
import { PlansPart } from '@/components/apps/plans/part';
import { celebrate } from '@/components/celebration';
import { benchStarters } from '@/components/chat-starters';
import { ChatSky } from '@/components/chat-sky';
import { replayOpening } from '@/components/first-meeting/opening';
import { foodBench } from '@/components/objects/kinds/food/bench';
import { goalBench } from '@/components/objects/kinds/goal/bench';
import { habitsBench } from '@/components/objects/kinds/habits/bench';
import { healthBench } from '@/components/objects/kinds/health/bench';
import { moneyBench } from '@/components/objects/kinds/spending/bench';
import { studyBench } from '@/components/objects/kinds/study/bench';
import { fitnessBench } from '@/components/objects/kinds/workout/bench';
import { ObjectScreen } from '@/components/objects/screen';
import { openOnPart } from '@/components/objects/shell';
import { krovviFirstOf } from '@/lib/agent/krovvi-first';
import { dayShown } from '@/lib/agent/lab-day';
import { useTheirClips, VOICE_FILES, voiceTurns } from '@/lib/agent/lab-voice';
import { isMerged, nineOf } from '@/lib/apps-nine';
import { useBenchLanguage } from '@/lib/bench-language';
import { useBenchLook } from '@/lib/bench-look';
import { setBenchMedia, useBenchFiles } from '@/lib/bench-media';
import { noteBetter } from '@/lib/better-you';
import { today as dayNow } from '@/lib/day-now';
import { setDaysBench } from '@/lib/days';
import { benchPictureRoads } from '@/lib/days-bench-pictures';
import { daysFixture, loopSheetFixture } from '@/lib/days-fixtures';
import { setDayPicturesBench } from '@/lib/days-pictures';
import { welcomeAnswer, WELCOME_VERSION } from '@/lib/first-meeting/lines';
import { WELCOME_LOCAL_ID } from '@/lib/first-meeting/rules';
import { benchMeeting, forgetOpeningPlayed } from '@/lib/first-meeting/store';
import { benchLoop, benchTellLands } from '@/lib/loop/bench';
import { APP, isApp, isKind, timeOf, zoneOffset, type AppId, type Fixture, type Kind } from '@/lib/objects/core';
import { FIXTURES, FIX_NOW } from '@/lib/objects/fixtures';
import { primeFixture, primeList, rowOfFixture } from '@/lib/objects/store';
import { liveCard } from '@/lib/shop/fixtures';
import { phoneWeekFirst, weekStartOf } from '@/lib/week-start';
import { look } from '@/theme/look';
import { color } from '@/theme/tokens';
import { runOps, specOf, withIds, type OpCall } from '@objects/index.ts';

/**
 * The website's bench (krovvi.com; first 2 November 2026, grown on 19 November 2026 for the site that shows today's
 * app): the real chat (app/agent.tsx LabChat) holding the conversations the site shows, so every phone on the site is
 * a screen of the app itself, filmed on the simulator by the site's capture script (krovvi-site scripts/app-shots).
 * Made-up people and general things only, Krovvi's own voice (lowercase, short), no emoji. Development only, like
 * every lab-* page; kept in the site's repository and copied into an app worktree for a capture, never committed there.
 *
 *   krovvi:///lab-site?scene=hero&pick=great|okay|low&run=N   Krovvi checks in after the interview, three one-tap answers
 *   krovvi:///lab-site?scene=vent                              a bad day, said, and Krovvi on their side
 *   krovvi:///lab-site?scene=checkin&run=N                     Krovvi asks how they are holding up after a long week
 *   krovvi:///lab-site?scene=memory                            something said once in June, brought back today
 *   krovvi:///lab-site?scene=news                              their big news, and Krovvi the first to celebrate it
 *   krovvi:///lab-site?scene=hello                             the first chat's opening, from its first moment
 *   krovvi:///lab-site?scene=card&card=<name>                  one thing said, and its own card under Krovvi's reply:
 *       water, skin, focus, sleep, reading, day, habit, meal, weight, dose, fitness, money, study, goal
 *   krovvi:///lab-site?scene=thread&cards=water,skin,focus     several of those in one chat, one after another
 *   krovvi:///lab-site?scene=day                               the day the bank says yes: told, answered, and Home's flame
 *                                                              lights for the day (11 becomes 12) once the reply is written
 *   krovvi:///lab-site?scene=page&kind=spending&state=rich-en  an app's own page, the fixture one person's alone, on a
 *                                                              day near today (`&back=3` weeks earlier, `&tab=` its part)
 *   krovvi:///lab-site?scene=page&kind=wishlist&state=site-kit a wish list's page: the running kit (the site's own list)
 *   krovvi:///lab-site?scene=shop                              a thing asked for in the shops, and Krovvi's pick over its card
 *
 * Grown on 27 November 2026, for the site's phone-first page and the app as it is that day:
 *   krovvi:///lab-site?scene=hero&play=1&run=N                 the hero from its opening: the night before stands alone
 *                                                              (`&land=` ms, 1000), then Krovvi's check-in comes in steps
 *   krovvi:///lab-site?scene=card&card=month|trend|weather      a question answered with a chart or a card: the month's
 *                                                              spending as a donut, weight against the plan as a line, and
 *                                                              the week's weather in Lisbon (the chat's own openui charts
 *                                                              and weather card, with made-up numbers in dollars)
 *   krovvi:///lab-site?scene=voice                             their voice message, answered with Krovvi's voice note (the
 *                                                              note's clip is a silent one this bench writes, so it plays
 *                                                              without a sound)
 *   krovvi:///lab-site?scene=home                              Home on a new chat: the name in the middle, the day's three
 *                                                              starters over the bar, the streak's flame at the top
 *   krovvi:///lab-site?scene=page&app=<app>&with=<kind:state,...>   an app as the phone opens it (app/app/[id].tsx: Food,
 *                                                              Health, Fitness and Habits under their app's name and
 *                                                              switch, To-do as Plans' part), over a list of one person's
 *                                                              own things, on a day near today
 *
 * Any scene takes `&look=ocean-light` (purple, ocean, coral or mono): the app starts again in that colour and comes back.
 *
 * `run` makes a fresh message each time, so a one-tap answer is never one already answered.
 * `clock=18:12` sets the app's own clock to today at that time while the bench is open (and puts the real one back as
 * it closes), so a film shot at four in the morning still reads as an evening check-in. A card's scene takes its clock
 * from the card's own fixture, so "now" on the card is true. Either way the bench says its clock in a label nobody sees
 * ("site-clock 18:12"), which the capture script reads to set the status bar to the same time.
 * `&home=0` draws the chat without Home's top; left out, the chat stands as Home does for someone signed in, with
 * their streak's flame at the top (`&streak=12`).
 */

type Turn = ThreadMessageLike;

/** The real clock, kept to put back. */
const RealDate = Date;

const DAY = 86_400_000;
/**
 * The shared fixtures were written on their own day (FIX_NOW, 3 October 2026), so their cards print dates around it. On
 * the site those cards sit in a chat happening now: every date in them moves forward by whole weeks (weekdays stay true,
 * so "friday at sam's" is still a Friday) to the first such day on or after today, and the scenes' clock stands on that
 * same day. The chat itself only ever says Today or Yesterday.
 */
const SHIFT = Math.max(0, Math.ceil((RealDate.now() - FIX_NOW) / (7 * DAY))) * 7 * DAY;
/** The shift in use: SHIFT, or fewer weeks for a fixture written on a later day of its own (Money's 19th of the month). */
let shiftNow = SHIFT;
function shifted<T>(weeksBack: number, make: () => T): T {
  const was = shiftNow;
  shiftNow = SHIFT - weeksBack * 7 * DAY;
  try {
    return make();
  } finally {
    shiftNow = was;
  }
}

/** The moment the scene's day stands at hh:mm; null for no clock. */
function clockMoment(hhmm: string | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? '');
  if (!m) return null;
  const want = new RealDate(FIX_NOW + SHIFT);
  want.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return want.getTime();
}

const two = (n: number) => String(n).padStart(2, '0');
const hhmmOf = (ms: number) => {
  const d = new RealDate(ms);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** A date written as 2026-10-16 (or a moment written from one), or in words as Fri 9 Oct, moved by SHIFT. */
function movedDay(text: string): string {
  const said = text.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (whole, _w: string, d: string, mo: string) => {
    const t = new RealDate(RealDate.UTC(2026, MONTHS.indexOf(mo), Number(d)) + shiftNow);
    return `${WEEKDAYS[t.getUTCDay()]} ${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`;
  });
  return said.replace(/\b(\d{4})-(\d{2})-(\d{2})(T[0-9:.]+Z?)?\b/g, (whole, y: string, mo: string, d: string, rest: string | undefined) => {
    const t = RealDate.UTC(Number(y), Number(mo) - 1, Number(d)) + shiftNow;
    const day = new RealDate(t).toISOString().slice(0, 10);
    return rest ? `${day}${rest}` : day;
  });
}

/** The fixtures' own zone (fixture-kit fixHead): their times were written as its wall clock. */
const FIX_ZONE = 'Africa/Cairo';

/**
 * A moment in ms near the fixtures' day (between 2025 and 2028), moved by SHIFT and kept on the same hour of the wall
 * clock: the fixtures were written in October, when Cairo's clock stood an hour later than in winter, so a 07:50
 * breakfast moved by whole weeks alone would read 06:50. Any other number stays.
 */
function movedMoment(n: number): number {
  if (!(n > 1_735_000_000_000 && n < 1_830_000_000_000)) return n;
  const to = n + shiftNow;
  return to + (zoneOffset(FIX_ZONE, n) - zoneOffset(FIX_ZONE, to)) * 60_000;
}

/** A zone's name ("Africa/Cairo") is never a place to make general: the swaps below would make it a zone that is not one. */
const ZONE_NAME = /^[A-Z][A-Za-z_]+\/[A-Za-z_/+-]+$/;

/**
 * The app's clock reads `moment` as the bench opens and runs on from there: Date.now() and new Date() move by the same
 * amount. Set again on every visit (`visit`), not only when the time asked for changes: a scene opened again with the
 * same clock kept running from its first opening (27 November 2026: the third of the hero's answers was sent at 18:13
 * under a bar that said 18:12).
 */
function useClock(moment: number | null, visit = '') {
  useMemo(() => {
    const offset = moment === null ? 0 : moment - RealDate.now();
    const g = globalThis as unknown as { Date: DateConstructor };
    if (!offset) {
      g.Date = RealDate;
      return;
    }
    g.Date = new Proxy(RealDate, {
      construct(target, args) {
        return args.length ? Reflect.construct(target, args) : new target(target.now() + offset);
      },
      apply(target) {
        return new target(target.now() + offset).toString();
      },
      get(target, prop, receiver) {
        if (prop === 'now') return () => target.now() + offset;
        return Reflect.get(target, prop, receiver);
      },
    });
  }, [moment, visit]);
  useEffect(
    () => () => {
      (globalThis as unknown as { Date: DateConstructor }).Date = RealDate;
    },
    []
  );
}

/** Today at a local hour and minute, or that many days before. */
function at(hour: number, minute: number, daysAgo = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** A few minutes before now: the status bar on the site's films reads the time they were filmed. */
function ago(minutes: number): Date {
  return new Date(Date.now() - minutes * 60_000);
}

function me(id: string, text: string, when: Date): Turn {
  return { id: `${id}:q`, role: 'user', createdAt: when, content: [{ type: 'text', text }] };
}

const says = (lines: string[]) => lines.map((s) => `<say>${s}</say>`).join('\n');

function krovvi(id: string, lines: string[], when: Date): Turn {
  return {
    id: `${id}:a`,
    role: 'assistant',
    createdAt: when,
    content: [{ type: 'text', text: says(lines) }],
    metadata: { custom: { style: 'mixed', turnId: id } },
  };
}

/** A message Krovvi starts itself with one-tap answers under it (lib/agent/krovvi-first.ts), as the server files one. */
function checkIn(id: string, why: string, lines: string[], choices: string[], when: Date): Turn {
  const first = krovviFirstOf({
    krovvi: {
      v: 1,
      kind: 'follow_up',
      lang: 'en',
      why: { text: why, source: { kind: 'thread', id: 'lab' } },
      actions: [],
      choices: choices.map((label, i) => ({ id: `c${i}`, label })),
    },
  });
  return {
    id: `${id}:a`,
    role: 'assistant',
    createdAt: when,
    content: [{ type: 'text', text: says(lines) }],
    metadata: { custom: { style: 'mixed', turnId: id, krovvi: first } },
  };
}

/** Words streamed the way the wire hands them: a few characters at a time. */
function streamed(text: string, piece = 16, ms = 45): LabStep[] {
  const steps: LabStep[] = [];
  for (let i = 0; i < text.length; i += piece) {
    steps.push(text.slice(i, i + piece));
    steps.push(ms);
  }
  return steps;
}

/**
 * The fixtures' own words, made general for a public page: the owner of every shared fixture is the founder by name,
 * so here they are Alex, and a flight from one country's capital leaves from London instead.
 */
const SWAPS: [RegExp, string][] = [
  [/Mahmoud/g, 'Alex'],
  [/محمود/g, 'أليكس'],
  [/Cairo/g, 'London'],
];

function general<T>(value: T): T {
  // A zone's name stays as it is (27 November 2026: Cairo made London left the fixtures in "Africa/London", which is no
  // zone, so every time on an app's page read as Greenwich's, three hours early).
  if (typeof value === 'string' && ZONE_NAME.test(value)) return value;
  if (typeof value === 'string') return movedDay(SWAPS.reduce((s, [from, to]) => s.replace(from, to), value as string)) as T;
  if (typeof value === 'number') return movedMoment(value) as T;
  if (Array.isArray(value)) return value.map(general) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = general(v);
    return out as T;
  }
  return value;
}

/** A fixture kept by its owner alone: the site's cards are one person's own, so nobody else is named on them. */
function solo(f: Fixture): Fixture {
  const owner = f.snap.members.find((m) => m.role === 'owner');
  if (!owner) return f;
  return { ...f, viewer: owner.id, snap: { ...f.snap, members: [owner] } };
}

/** The kinds' benches beside the shared fixtures, as the objects bench reads them (app/lab-objects.tsx benchOf). */
function benchOf(kind: Kind): Fixture[] {
  if (!__DEV__) return [];
  return kind === 'goal' ? goalBench() : kind === 'workout' ? fitnessBench() : kind === 'spending' ? moneyBench() : kind === 'study' ? studyBench() : kind === 'food' ? foodBench() : kind === 'habits' ? habitsBench() : kind === 'health' ? healthBench() : kind === 'wishlist' ? wishBench() : [];
}

/**
 * The site's own wish list (state site-kit): a running kit, kept from the very products of the shop card the site
 * shows (lib/shop/fixtures.ts liveCard 'running': a card the shop tool wrote live on 3 November 2026, real shops and
 * their own prices), put on an empty list by the kind's own `add`, as a reply keeps them. So the list's page and the
 * card in the chat show the same things at the same prices. Made only when a bench asks.
 */
const KIT: Array<{ ids: string[]; size?: string; hoursAgo: number }> = [
  { ids: ['i5'], hoursAgo: 30 },
  { ids: ['i11'], size: '43', hoursAgo: 26 },
  { ids: ['i6'], hoursAgo: 3 },
  { ids: ['i1'], size: '43', hoursAgo: 1 },
];
function wishBench(): Fixture[] {
  const base = (FIXTURES.wishlist ?? []).find((f) => f.name === 'empty-en');
  if (!base) return [];
  const owner = base.snap.members.find((m) => m.role === 'owner') ?? null;
  const card = liveCard('running').card;
  const all = [...card.groups.flatMap((g) => g.items), ...card.rest];
  let snap: Fixture['snap'] = { ...base.snap, head: { ...base.snap.head, id: 'owishsitekit1', title: 'Running kit', settings: { ...base.snap.head.settings, for: null, occasion: 'the city 10K', day: new RealDate(base.now + 30 * DAY).toISOString().slice(0, 10), budget: 3000, currency: card.currency ?? 'AED' } } };
  KIT.forEach((step, n) => {
    const products = step.ids.map((id) => all.find((i) => i.id === id)).filter(Boolean);
    const calls: OpCall[] = [{ op: 'add', args: { products, ...(step.size ? { size: step.size } : {}) } }];
    const ids = Array.from({ length: 6 }, (_x, i) => `iwsite${String(n * 6 + i + 1).padStart(6, '0')}`);
    const { value: run } = withIds(ids, () => runOps(specOf('wishlist'), snap, calls, { now: base.now - step.hoursAgo * 3_600_000, viewer: owner, via: 'krovvi', lang: 'en' }));
    if (run.problems.length) throw new Error(`The site's wish list did not take its things: ${run.problems.map((x) => x.problem).join(' ')}`);
    snap = run.next;
  });
  return [{ ...base, name: 'site-kit', note: 'The site: a running kit, from the shop card the site shows', snap }];
}

function fixtureOf(kind: Kind, state: string): Fixture | null {
  return [...(FIXTURES[kind] ?? []), ...benchOf(kind)].find((f) => f.name === state) ?? null;
}

/**
 * What a reply changed in the object, as the turn hands it (lib/answer/changes.ts): its n newest things, each by its own
 * clock reading, so the card under the reply stands as it does in a real chat (app/lab-objects.tsx saidChanges).
 */
function saidChanges(id: string, f: Fixture, n: number, skip = 0): Array<{ id: string; events: Array<{ event: number; at: number }> }> {
  if (!Number.isInteger(n) || n <= 0) return [];
  const anything = ['study', 'food', 'goal', 'habits', 'wardrobe', 'workout', 'health'].includes(f.snap.head.kind);
  const stamps = anything ? [...f.snap.items.flatMap((i) => [i.createdAt, i.updatedAt]), ...f.snap.activity.map((a) => a.at)] : f.snap.items.filter((i) => i.day !== null).map((i) => i.createdAt);
  const newest = [...new Set(stamps)].filter((when) => when <= f.now).sort((a, b) => b - a).slice(skip, skip + n);
  return newest.length ? [{ id, events: newest.map((when, i) => ({ event: f.snap.activity.find((a) => a.at === when)?.event ?? i + 1, at: when })) }] : [];
}

/* ---------- the scenes ---------- */

const HERO_PICKS: Record<string, string[]> = {
  great: ['knew it.', 'you walked in ready.', "dinner to celebrate tonight? i'll find a table."],
  okay: ['okay can still be a yes.', 'what part felt off?'],
  low: ["ugh. i'm sorry.", 'want to talk it through, or want a distraction?'],
};

/**
 * The hero: the night before, and Krovvi's check-in today with its three answers. Short enough that all of it stands in
 * the top half of the screen, where the site's phone is seen first (the lead, 27 November 2026: one reply of Krovvi's
 * the night before).
 *
With `&play=1` the check-in comes in steps, each drawn by the chat itself as it draws a reply being written (the
 * lead, 27 November 2026: "the way a message arrives in the app"): `night`, the night before alone; `typing`, the
 * check-in begun, its line of what it is about and, under it, its first bubble still open, so Krovvi's typing bubble
 * (the K, its thinking light) stands where its words will come; `writing`, its words in, the first bubble rising as a
 * bubble does and the chat holding the last one with its K while the message is still being written; `landed`, the
 * message whole: its last bubble and its three answers. One message all along (one id), so the chat's pace remembers
 * what it has shown. Each step draws the chat again (the bench's chat takes its messages once, as it opens): the top
 * row's flame redraws a moment late each time, and a step that draws a finished message again can lay the chat out
 * unseen for most of a second, so these three steps are the ones that stay clean on the simulator (27 November 2026).
 */
type HeroStage = 'night' | 'typing' | 'writing' | 'landed';

function hero(run: string, stage: HeroStage = 'landed'): Turn[] {
  const night = [me('site-hero-1', 'big interview tomorrow. kinda nervous', at(23, 42, 1)), krovvi('site-hero-1', ["you've practiced all week. you're ready."], at(23, 42, 1))];
  if (stage === 'night') return night;
  const lines = ['hey. you made it through.', 'how did the interview go?'];
  const message = checkIn(`site-hero-2-${run}`, 'Your interview today', lines, ['it went great', 'it was okay', 'not great, honestly'], ago(2));
  if (stage === 'landed') return [...night, message];
  // still being written: the thread runs, so no answers stand under it whatever it carries
  const text = stage === 'typing' ? '<say>' : says(lines);
  return [...night, { ...message, content: [{ type: 'text', text }], status: { type: 'running' } }];
}

/** With `&play=1`: how long the night before stands alone (`&land=` ms), then how long each step of the check-in stands. */
const HERO_LANDS_MS = 1000;
/**
 * When a scene that types by itself sends its message: 1.7 s after it opens, by the chat's own road for messages sent
 * with no taps (LabChat `asks`). Until 27 November 2026 it went at 0.9 s, as the bench's `ask` sends, and the top row's
 * flame drew its glyph in that same moment, so the site's films had no moment of the page standing whole. The news
 * scene's confetti and the day's flame land 0.8 s later to match.
 */
const ASK_AFTER_MS = 1700;
/** The day scene draws its first frame later (the evening before, Days and the streak come with it): it sends at 2.6 s. */
const DAY_ASK_AFTER_MS = 2600;
const HERO_STEPS: Array<[HeroStage, number]> = [
  ['typing', 900],
  ['writing', 1400],
];

function checkin(run: string): Turn[] {
  return [checkIn(`site-check-2-${run}`, 'Your early starts this week', ["you've had a long week.", 'how are you holding up?'], ['honestly, tired', 'pretty good', 'talk later?'], ago(1))];
}

const CHECK_REPLY = says(["then tonight's a couch night.", "want me to move tomorrow's 7am run to saturday, so you can sleep in?"]);

const VENT_ASK = 'worst day. my manager just presented my idea to the whole team like it was his';
const VENT_REPLY = says(['wait, the one you stayed late for all last week?', "that's not okay. i'd be furious too.", 'do you want to vent, or do you want a distraction?']);

const MEMORY_ASK = 'what should i get sara for her birthday?';
const MEMORY_REPLY = ['<say>pottery!</say>', '<say>you told me in june:</say>', '', '> sara keeps saying she wants to try pottery', '', '<say>there’s a beginners class near her on saturday mornings. want the link?</say>'].join('\n');

/** Their big news: Krovvi's cheer lands on it, confetti falls in the theme's colours (components/celebration.tsx, as the
 * server's celebrate command draws it), then its words. The end of the site's story: the interview it opens with. */
const NEWS_ASK = 'THEY CALLED. I GOT THE JOB';
const NEWS_REPLY = says(['no way. i knew it.', 'you walked in ready and they saw it.', 'when do you start?']);
const NEWS_PARTY_MS = 1500 + 800;

/**
 * One thing said, and its own card under Krovvi's reply: the kind's fixture as it stands under a reply that did that
 * (its bench's said-... states), what they said, and Krovvi's words, each true to what the card shows.
 */
interface CardScene {
  kind: Kind;
  state: string;
  said?: number;
  skip?: number;
  /** Weeks less than the fixtures' shift, for a fixture written on a later day of its own. */
  back?: number;
  ask: string;
  words: string[];
}

const CARDS: Record<string, CardScene> = {
  // The card says 1.5 L of 2.5 L, 1 L to go (27 November 2026: "one more and you hit today's aim" said a glass would do it).
  water: { kind: 'food', state: 'said-water-en', ask: 'just had a glass of water', words: ['1.5 litres so far.', 'one more litre and you hit today’s aim.'] },
  skin: { kind: 'habits', state: 'skin-en', ask: 'did my cleanser and vitamin c', words: ['two down.', 'moisturizer is next.'] },
  focus: { kind: 'habits', state: 'said-focus-start-en', ask: 'focus 25 minutes on my essay', words: ['go. i’ll keep the time.'] },
  focusrun: { kind: 'habits', state: 'focus-run-en', ask: 'focus 25 minutes on my essay', words: ['go. i’ll keep the time.'] },
  sleep: { kind: 'health', state: 'said-night-en', ask: 'slept at 11:40, up at 6:50', words: ['7 hours 10. that’s a good night.'] },
  reading: { kind: 'habits', state: 'said-read-en', ask: 'read 12 pages of dune', words: ['12 in.', '8 more and you hit today’s 20.'] },
  day: { kind: 'habits', state: 'said-grateful-en', ask: 'good day. slept well, long walk at lunch. my sister called too', words: ['that’s a good one.', 'kept it with your day.'] },
  habit: { kind: 'habits', state: 'said-check-en', ask: 'read my 20 pages', words: ['ticked.', 'that’s 42 days of reading.'] },
  // The fixture puts the wrap in at seven in the evening, and the card heads it Dinner: so it is said as dinner.
  meal: { kind: 'food', state: 'said-meal-en', ask: 'had a chicken wrap for dinner', words: ['about 430 calories, 32 g of protein.', '55 left for today.'] },
  weight: { kind: 'food', state: 'said-weight-en', ask: '76.8 this morning', words: ['half a kilo down this week.', 'you’re 0.8 from your aim.'] },
  dose: { kind: 'health', state: 'said-dose-en', ask: 'took my vitamin d', words: ['marked.', 'iron is next, at 9 tonight.'] },
  fitness: { kind: 'workout', state: 'said-session-en', ask: 'did 45 minutes of yoga', words: ['nice. that’s four days this week.', 'aim reached.'] },
  // Five weeks on from its own 19 October: Monday 23 November, eight days to go and $467 left, as the words say (with the
  // eight weeks every other card moves, it stood on the month's last day with $140 left).
  money: { kind: 'spending', state: 'mid-en', said: 2, back: 3, ask: 'cinema was 21.75, and 33.55 at zara', words: ['both in.', '$467 left, with 8 days to go.'] },
  study: { kind: 'study', state: 'said-cards-en', ask: 'make me flashcards for linkage', words: ['eight cards, ready.', 'want to try them now?'] },
  goal: { kind: 'goal', state: 'said-did-en', ask: 'did my session', words: ['marked.', 'that’s today’s part done.'] },
};

/**
 * A question answered with a chart or a card of the chat's own, not an app's (27 November 2026, release 82's charts and
 * the weather card): what was asked, Krovvi's one line, and under it the drawing, the way the live texting rule has it
 * ("one drawing on the page ... right after the bubble it shows"). Made-up numbers, in dollars; the charts are the
 * chart bench's own kinds (lib/openui/bench-charts.ts), the weather card the look bench's (app/lab-look.tsx), here for
 * Lisbon in late November. Each stands at its own hour (`clock`) on the scenes' day.
 */
interface AskedScene {
  ask: string;
  clock: string;
  /** Krovvi's words and what is drawn under them, made as the scene opens (the weather is read off the scene's clock). */
  reply: () => { words: string[]; under: string };
}

const openui = (program: string) => `\`\`\`openui\n${program.trim()}\n\`\`\``;

const WEEKDAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** The week's weather in Lisbon as the weather tool hands it (server lib/cards.ts, MET Norway's skies, rain in mm). */
function lisbonWeather(): { words: string[]; under: string } {
  const now = Date.now();
  const top = Math.floor(now / 3_600_000) * 3_600_000;
  // A dry, mild late-November day: cool in the morning, warmest after noon, clear again after dark.
  const temps = [12, 13, 14, 15, 16, 17, 17, 16, 15, 14, 13, 12];
  const sky = ['clearsky_day', 'clearsky_day', 'fair_day', 'fair_day', 'partlycloudy_day', 'partlycloudy_day', 'fair_day', 'fair_day', 'fair_night', 'clearsky_night', 'clearsky_night', 'clearsky_night'];
  const day = (n: number) => new Date(now + n * DAY).toISOString().slice(0, 10);
  const id = 'wsitelisbon01';
  primeCard(id, {
    kind: 'weather',
    place: 'Lisbon',
    timeZone: 'Europe/Lisbon',
    asOf: now,
    now: { temp: 12, symbol: 'clearsky_day', wind: 3, humidity: 74, feels: 11 },
    hours: temps.map((temp, i) => ({ at: top + i * 3_600_000, temp, symbol: sky[i], rain: 0 })),
    days: [
      { date: day(0), high: 17, low: 10, symbol: 'clearsky_day', rain: 0 },
      { date: day(1), high: 18, low: 11, symbol: 'fair_day', rain: 0 },
      { date: day(2), high: 16, low: 11, symbol: 'partlycloudy_day', rain: 0 },
      { date: day(3), high: 15, low: 12, symbol: 'rain', rain: 9.4 },
      { date: day(4), high: 15, low: 11, symbol: 'lightrain', rain: 2.1 },
      { date: day(5), high: 16, low: 10, symbol: 'partlycloudy_day', rain: 0 },
    ],
  });
  // Krovvi's line names the days the card shows: dry until the third day, rain on the fourth.
  const dry = WEEKDAY_NAMES[new Date(now + 2 * DAY).getDay()];
  const wet = WEEKDAY_NAMES[new Date(now + 3 * DAY).getDay()];
  return { words: [`mild and dry till ${dry}, then rain on ${wet}.`], under: `\`\`\`card\n${id}\n\`\`\`` };
}

const ASKED: Record<string, AskedScene> = {
  // The month's spending as a donut: $2,400 so far, rent $1,400 of it.
  month: {
    ask: 'how’s my month looking?',
    clock: '21:05',
    reply: () => ({
      // one line over the donut, as the order asks: the total and its biggest part, both read off the chart
      words: ['$2,400 so far, mostly rent.'],
      under: openui(`root = Card([c])\nc = Chart("pie", ["Rent", "Food", "Going out", "Transport", "Subscriptions", "Gifts", "Books"], [Series("November", [1400, 420, 260, 140, 60, 85, 35])], "$", null, null, "Spent in November")`),
    }),
  },
  // Weight against the plan's line: down 1.8 kg since the 1st, on the plan's pace.
  trend: {
    ask: 'am i still on track with my weight?',
    clock: '07:40',
    reply: () => ({
      words: ['right on track.', 'down 1.8 kg since the 1st, at the plan’s pace.'],
      under: openui(`root = Card([c])\nc = Chart("line", ["Nov 1", "5", "9", "13", "17", "21", "25"], [Series("You", [74.2, 74.0, 73.7, 73.5, 73.0, 72.8, 72.4]), Series("Plan", [74.2, 73.9, 73.6, 73.3, 73.0, 72.7, 72.4])], "kg", 72, "month goal", "Weight in November")`),
    }),
  },
  // The week's weather where they are (the card's hours are Lisbon's own clock).
  weather: { ask: 'weather this week?', clock: '10:40', reply: lisbonWeather },
};

/** A question and its answer with the drawing under it, as the last thing in the chat, a minute ago. */
function askedTurns(key: string): Turn[] {
  const a = ASKED[key];
  if (!a) return [];
  const { words, under } = a.reply();
  const stamp = ago(1);
  const turnId = `site-asked-${key}`;
  return [
    me(turnId, a.ask, stamp),
    { id: `${turnId}:a`, role: 'assistant', createdAt: stamp, content: [{ type: 'text', text: `${says(words)}\n\n${under}\n` }], metadata: { custom: { style: 'mixed', turnId } } },
  ];
}

/* ---------- their voice message, and Krovvi's voice note back ---------- */

/**
 * The voice bench's own exchange (lib/agent/lab-voice.ts voiceTurns: their message is a real clip on this phone, and
 * Krovvi's note has the bars measured from its clip), with Krovvi's words in the site's lowercase. Its note plays a
 * silent clip of the same length that this bench writes in the phone's cache, so a film of it playing makes no sound.
 */
const VOICE_WORDS = 'three hours of sleep and you still smashed that interview? respect. coffee first, then tell me everything.';
const VOICE_KEY = 'r2:lab/chat-site-voice/krovvi.m4a';

function voiceExchange(): Turn[] {
  const [theirs, back] = voiceTurns('en');
  const custom = (back.metadata as { custom?: Record<string, unknown> } | undefined)?.custom ?? {};
  const note = custom.voiceNote as Record<string, unknown>;
  const stamp = ago(1);
  return [
    { ...theirs, id: 'site-voice:q', createdAt: stamp },
    {
      ...back,
      id: 'site-voice:a',
      createdAt: stamp,
      content: [{ type: 'text', text: `<react>🔥</react>\n<say>${VOICE_WORDS}</say>` }],
      metadata: { custom: { ...custom, turnId: 'site-voice', voiceNote: { ...note, key: VOICE_KEY, words: VOICE_WORDS } } },
    },
  ];
}

/** A WAV file of silence, `ms` long: 8 kHz, 16 bit, one channel. */
function quietWav(ms: number): Uint8Array {
  const rate = 8000;
  const samples = Math.round((rate * ms) / 1000);
  const size = samples * 2;
  const out = new Uint8Array(44 + size);
  const view = new DataView(out.buffer);
  const word = (at: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) out[at + i] = s.charCodeAt(i);
  };
  word(0, 'RIFF');
  view.setUint32(4, 36 + size, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, size, true);
  return out;
}

/** The silent clip in the phone's cache (expo-file-system's File, SDK 57), its address once it is there. */
function quietClip(ms: number): string | null {
  try {
    const file = new File(Paths.cache, `site-quiet-${ms}.wav`);
    if (!file.exists) {
      file.create();
      file.write(quietWav(ms));
    }
    return file.uri;
  } catch (error) {
    console.warn('[lab-site] the silent clip could not be written', error);
    return null;
  }
}

/** Home's three starters on the scene's day, as the chat bench has them (app/lab-chat.tsx benchDay). */
const HOME_STARTERS = [
  { app: 'plans' as const, line: '6 for today' },
  { app: 'money' as const, line: '$621 left' },
  { app: 'health' as const, line: '7 h 20 min asleep' },
];

/** What they said and Krovvi's reply with the card under it, already in the chat; and the moment the card stands at. */
function exchange(key: string, when: (cardNow: number) => Date): { turns: Turn[]; now: number } | null {
  const c = CARDS[key];
  if (!c) return null;
  const found = fixtureOf(c.kind, c.state);
  if (!found) return null;
  const f = shifted(c.back ?? 0, () => general(solo(found)));
  const id = primeFixture(f).id;
  const changes = saidChanges(id, f, c.said ?? 1, c.skip ?? 0);
  const stamp = when(f.now);
  const turnId = `site-card-${key}`;
  return {
    now: f.now,
    turns: [
      me(turnId, c.ask, stamp),
      {
        id: `${turnId}:a`,
        role: 'assistant',
        createdAt: stamp,
        content: [{ type: 'text', text: `${says(c.words)}\n\n\`\`\`card\n${id}\n\`\`\`\n` }],
        metadata: { custom: { style: 'mixed', turnId, changes } },
      },
    ],
  };
}

/**
 * A thing asked for in the shops, and Krovvi's pick over its card: the card the shop tool wrote live for this very ask
 * (lib/shop/fixtures.ts liveCard 'running'; real shops, their own photos and prices), drawn by the chat's own thread as
 * the shop bench draws it (app/lab-shop.tsx). A bench card's id starts "blab", so nothing it does is sent anywhere.
 */
const SHOP_ID = 'blabsiterun01';
const SHOP_ASK = 'i need running shoes for my daily road runs. i wear 43';
const SHOP_WORDS = ['the new balance 1080v15.', 'it’s in your 43, and it’s the one i’d get for daily road miles.'];
function shopTurns(): Turn[] {
  primeCard(SHOP_ID, liveCard('running').card);
  const stamp = ago(1);
  return [
    me('site-shop', SHOP_ASK, stamp),
    { id: 'site-shop:a', role: 'assistant', createdAt: stamp, content: [{ type: 'text', text: `${says(SHOP_WORDS)}\n\n\`\`\`card\n${SHOP_ID}\n\`\`\`\n` }], metadata: { custom: { style: 'mixed', turnId: 'site-shop' } } },
  ];
}

/** The first chat's opening (components/first-meeting/opening.tsx), drawn from its first moment. */
function helloTurns(): Turn[] {
  forgetOpeningPlayed();
  replayOpening();
  const first = krovviFirstOf({ krovvi: { v: 1, kind: 'welcome', lang: 'en', why: null, actions: [] }, welcome: { v: WELCOME_VERSION } });
  return [
    {
      id: WELCOME_LOCAL_ID,
      role: 'assistant',
      createdAt: new Date(),
      content: [{ type: 'text', text: welcomeAnswer(WELCOME_VERSION, 'en') ?? '' }],
      metadata: { custom: { style: 'mixed', krovvi: first } },
    },
  ];
}

/** The day they tell their big news: the evening before, still waiting, already in the chat. */
function dayBefore(): Turn[] {
  return [
    me('site-day-1', 'still nothing from the bank. three weeks now', at(21, 14, 1)),
    krovvi('site-day-1', ['i know. the waiting is the worst part.', 'they’ll call. i’m here either way.'], at(21, 14, 1)),
  ];
}
const DAY_ASK = 'the bank just called. they said yes to the loan';
const DAY_REPLY = says(['wait. they said YES?', 'three weeks of waiting and the flat is yours. that is huge.', 'when do you sign?']);
/** How long after the scene opens the day's telling lands, and Home's flame lights: once Krovvi's words are written. */
const DAY_LANDS_MS = 5600 + 1700;

/** The bench whose list of things is the one in the store now: a scene left open under a later one never empties it. */
let listedBy: object | null = null;

export default function LabSiteRoute() {
  const p = useLocalSearchParams<{ scene?: string; pick?: string; card?: string; cards?: string; run?: string; clock?: string; home?: string; streak?: string; kind?: string; state?: string; back?: string; tab?: string; again?: string; look?: string; shop?: string; play?: string; land?: string; app?: string; with?: string }>();
  const scene = p.scene ?? 'hero';
  const run = p.run ?? '';
  // A question answered with a chart or a card (scene=card&card=month|trend|weather), not an app's own card.
  const askedKey = scene === 'card' && p.card && ASKED[p.card] ? p.card : null;
  // A card's scene stands at its fixture's own moment (a little after it, as a reply lands); any other at `clock`.
  const cardKeys = useMemo(() => (scene === 'card' && !askedKey ? [p.card ?? 'water'] : scene === 'thread' ? (p.cards ?? 'water,skin,focus').split(',').filter((k) => CARDS[k]) : []), [scene, p.card, p.cards, askedKey]);
  const cardMoment = useMemo(() => {
    const last = cardKeys[cardKeys.length - 1];
    const c = last ? CARDS[last] : null;
    const f = c ? fixtureOf(c.kind, c.state) : null;
    // moved as the card's own fixture is (general), so the clock and the card agree to the minute
    return f && c ? shifted(c.back ?? 0, () => movedMoment(f.now)) + 20_000 : null;
  }, [cardKeys]);
  // An app's own page (scene=page&kind=spending&state=rich-en): the fixture one person's alone, on a day near today
  // (`back` weeks less than the fixtures' shift), drawn by the object's own screen.
  const pageBack = Math.max(0, Math.floor(Number(p.back)) || 0);
  const appId: AppId | null = scene === 'page' && isApp(p.app) ? p.app : null;
  const page = useMemo(() => {
    if (scene !== 'page' || appId || !p.kind) return null;
    const found = fixtureOf(p.kind as Kind, p.state ?? 'rich-en');
    if (!found) return null;
    const f = shifted(pageBack, () => general(solo(found)));
    return { id: primeFixture(f).id, now: f.now };
  }, [scene, appId, p.kind, p.state, pageBack]);
  useEffect(() => {
    if (page && p.tab) openOnPart(page.id, p.tab);
  }, [page, p.tab]);
  // An app as the phone opens it (scene=page&app=nutrition&with=food:rich-en,kitchen:rich-en): the things named, each one
  // person's alone and moved near today, are the list its screen reads (as app/lab-apps.tsx primes its own).
  const mine = useMemo(() => ({}), []);
  const appPage = useMemo(() => {
    if (!appId) return null;
    const named = p.with ?? `${APP[appId].main}:rich-en`;
    const made: Fixture[] = [];
    for (const pair of named.split(',')) {
      const [kind, name] = pair.split(':');
      if (!isKind(kind)) continue;
      const found = fixtureOf(kind, name || 'rich-en');
      if (!found) continue;
      const f = shifted(pageBack, () => general(solo(found)));
      primeFixture(f);
      made.push(f);
    }
    primeList(made.map(rowOfFixture));
    listedBy = mine;
    return { now: made[0]?.now ?? null, key: `${appId}|${named}|${pageBack}` };
  }, [appId, p.with, pageBack, mine]);
  useEffect(
    () => () => {
      if (listedBy === mine) primeList(null);
    },
    [mine]
  );
  const ownClock = askedKey ? ASKED[askedKey].clock : scene === 'voice' ? '12:40' : scene === 'home' ? '08:30' : undefined;
  const moment = page ? page.now + 20_000 : appPage?.now != null ? appPage.now + 20_000 : (cardMoment ?? clockMoment(p.clock ?? ownClock));
  // first, so every time the scene makes reads the scene's own clock
  useClock(moment, `${scene}|${run}|${p.pick ?? ''}|${p.again ?? ''}|${p.card ?? ''}|${p.app ?? p.kind ?? ''}`);
  useBenchLanguage('en');
  // `&look=ocean-light` takes the app to that colour (it starts again in it and comes back here), for the site's other colours.
  useBenchLook(p.look);
  // The status bar as the chat has it over Home (app/index.tsx): dark words on the light look, light on the dark. Set
  // each time the scene comes to the front, and again a moment later: a bench under it that keeps the look's bar
  // (components/look/status.ts) puts the light words back as it loses the front, after this scene has set its own (27
  // November 2026: every hero picture taken after Days had white words on the light ground).
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(look.statusBar, false);
      const again = [400, 1200].map((ms) => setTimeout(() => setStatusBarStyle(look.statusBar, false), ms));
      return () => again.forEach(clearTimeout);
    }, [])
  );
  // Better you's cards stand as the people it is on for see them (everyone, since 17 November 2026); the tip about the
  // apps is over for this phone, as it is once the apps have been opened (components/apps/apps-tip.tsx): the site shows
  // the chat of someone who knows their way.
  useEffect(() => {
    if (!__DEV__) return;
    noteBetter(true);
    noteAppsSeen();
  }, []);
  // Home as someone signed in has it: their streak's flame at the top (app/lab-chat.tsx scene=day does the same).
  const home = p.home !== '0' && scene !== 'hello' && scene !== 'page';
  const streak = Math.max(1, Math.floor(Number(p.streak)) || 12);
  // Home's day: its three starters over the bar, set before the chat under it is first drawn (app/lab-chat.tsx).
  if (__DEV__) benchStarters(scene === 'home' ? HOME_STARTERS : null);
  useEffect(() => () => benchStarters(null), []);
  // The hero from its opening (`&play=1`): the night before alone, then Krovvi's check-in lands under it.
  const play = scene === 'hero' && p.play === '1';
  const landMs = Math.max(300, Math.min(20_000, Number(p.land) || HERO_LANDS_MS));
  const [stage, setStage] = useState<HeroStage>(play ? 'night' : 'landed');
  useEffect(() => {
    if (!play) {
      setStage('landed');
      return;
    }
    setStage('night');
    let at = landMs;
    const steps = HERO_STEPS.map(([next, lasts]) => {
      const timer = setTimeout(() => setStage(next), at);
      at += lasts;
      return timer;
    });
    steps.push(setTimeout(() => setStage('landed'), at));
    return () => steps.forEach(clearTimeout);
  }, [play, landMs, run, p.again]);
  // Their voice message and Krovvi's note: the bench's clips on this phone, and the note's own clip a silent one.
  const voice = scene === 'voice';
  const voiceReady = useBenchFiles(VOICE_FILES, voice);
  const theirsReady = useTheirClips(voiceReady, voice);
  const [quietReady, setQuietReady] = useState(false);
  useEffect(() => {
    if (!voice || !voiceReady) return;
    const note = ((voiceTurns('en')[1]?.metadata as { custom?: { voiceNote?: { ms?: number } } } | undefined)?.custom?.voiceNote?.ms ?? 7560) as number;
    const uri = quietClip(note);
    if (uri) setBenchMedia({ [VOICE_KEY]: uri });
    setQuietReady(true);
  }, [voice, voiceReady]);
  // The day scene: today is not told yet (the flame pale, the day before's count), and the telling lands once Krovvi's
  // reply is written, so Home's flame lights and its number steps up (app/lab-chat.tsx scene=day&run=live).
  const dayLive = scene === 'day';
  useEffect(() => {
    if (!__DEV__ || !home) return;
    const now = dayNow();
    const week = weekStartOf(now, phoneWeekFirst());
    const undo: Array<() => void> = [];
    const stand = () => {
      undo.push(benchMeeting(false));
      benchLoop(loopSheetFixture(now, week, dayLive ? { told: false, streak: streak - 1 } : { told: true, streak }));
      const all = daysFixture(now, 'en');
      setDaysBench(all);
      setDayPicturesBench(benchPictureRoads(all, 'here'));
    };
    stand();
    // Again a moment later: a scene this one came over hands back its own Home as it goes (its signed-in state undone
    // to a guest's, its streak let go), and a visit the phone takes late can land after that (27 November 2026: the
    // hero opened on a guest's Home right after the first scene of a fresh start).
    const again = dayLive ? null : setTimeout(stand, 600);
    const lands = dayLive ? setTimeout(() => benchTellLands(dayShown(streak, 'en'), loopSheetFixture(now, week, { told: true, streak })), DAY_LANDS_MS) : null;
    return () => {
      if (again) clearTimeout(again);
      if (lands) clearTimeout(lands);
      setDaysBench(null);
      setDayPicturesBench(null);
      benchLoop(null);
      undo.reverse().forEach((back) => back());
    };
  }, [home, streak, moment, dayLive, p.again]);
  // The news scene's confetti, a moment after Krovvi's cheer lands on their message.
  useEffect(() => {
    if (scene !== 'news') return;
    const timer = setTimeout(() => celebrate('confetti'), NEWS_PARTY_MS);
    return () => clearTimeout(timer);
  }, [scene, run, p.clock]);
  const { turns, replies, ask, asks } = useMemo((): { turns: Turn[]; replies: LabStep[][]; ask: string | undefined; asks?: { after: number; text: string }[] } => {
    switch (scene) {
      case 'vent':
        return { turns: [] as Turn[], replies: [[900, ...streamed(VENT_REPLY)]], ask: undefined, asks: [{ after: ASK_AFTER_MS, text: VENT_ASK }] };
      case 'checkin':
        return { turns: checkin(run), replies: [[800, ...streamed(CHECK_REPLY)]], ask: undefined };
      case 'memory':
        return { turns: [] as Turn[], replies: [[1000, ...streamed(MEMORY_REPLY)]], ask: undefined, asks: [{ after: ASK_AFTER_MS, text: MEMORY_ASK }] };
      case 'hello':
        return { turns: helloTurns(), replies: [[700, ...streamed(says(['good one. i ask that too.']))]], ask: undefined };
      case 'news':
        return { turns: [] as Turn[], replies: [[650, '<react>🎉</react>', 1500, ...streamed(NEWS_REPLY, 18, 50)]], ask: undefined, asks: [{ after: ASK_AFTER_MS, text: NEWS_ASK }] };
      case 'day':
        return { turns: dayBefore(), replies: [[900, ...streamed(DAY_REPLY, 16, 50)]], ask: undefined, asks: [{ after: DAY_ASK_AFTER_MS, text: DAY_ASK }] };
      case 'shop':
        return { turns: shopTurns(), replies: [[600, ...streamed(says(['kept.']))]], ask: undefined };
      case 'voice':
        return { turns: voiceExchange(), replies: [[700, ...streamed(says(['tell me everything.']))]], ask: undefined };
      case 'home':
        return { turns: [] as Turn[], replies: [[700, ...streamed(says(['morning. what’s first today?']))]], ask: undefined };
      case 'card':
      case 'thread': {
        if (askedKey) return { turns: askedTurns(askedKey), replies: [[600, ...streamed(says(['kept.']))]], ask: undefined };
        // each exchange a few minutes after the one before, the last one a moment ago
        const made = cardKeys.map((key, i) => exchange(key, () => ago((cardKeys.length - 1 - i) * 7 + 1)));
        return { turns: made.flatMap((m) => m?.turns ?? []), replies: [[600, ...streamed(says(['kept.']))]], ask: undefined };
      }
      default: {
        const pick = HERO_PICKS[p.pick ?? 'great'] ?? HERO_PICKS.great;
        return { turns: hero(run, stage), replies: [[900, ...streamed(says(pick))]], ask: undefined };
      }
    }
  }, [scene, run, p.pick, p.clock, cardKeys, askedKey, stage]);
  const focused = useIsFocused();
  // What zoneOffset says on this phone under the scene's clock (development only, read by the capture script).
  const zone = `site-zone ${zoneOffset('Africa/Cairo', Date.now())} ${timeOf(Date.now(), 'Africa/Cairo')}`;
  if (!__DEV__) return <Redirect href="/agent" />;
  // Said only by the scene in front: a scene left open under it would say its own time too, and the capture script
  // read the first it found (27 November 2026: the hero's bar set to the scene before it).
  const clockMark = focused ? <View accessible accessibilityLabel={`site-clock ${moment === null ? 'none' : hhmmOf(moment)}`} pointerEvents="none" style={styles.clock} /> : null;
  const zoneMark = focused ? <View accessible accessibilityLabel={zone} pointerEvents="none" style={[styles.clock, styles.zone]} /> : null;
  if (scene === 'page' && appId && appPage) {
    // As the phone opens it (app/app/[id].tsx): Plans' parts as pages of their own, an app of several under its name and switch.
    const nine = nineOf(appId);
    return (
      <View style={styles.screen}>
        {nine === 'plans' ? (
          <PlansPart key={appPage.key} app={appId} />
        ) : isMerged(nine) ? (
          <NinePage key={appPage.key} start={appId} />
        ) : (
          <InApp key={appPage.key} app={appId}>
            <AppScreen app={appId} />
          </InApp>
        )}
        {clockMark}
        {zoneMark}
      </View>
    );
  }
  if (scene === 'page')
    return (
      <View style={styles.screen}>
        {page ? <ObjectScreen key={`${page.id}|${p.tab ?? ''}`} id={page.id} /> : null}
        {clockMark}
        {zoneMark}
      </View>
    );
  // The voice scene waits for its clips, as the chat bench's does (app/lab-chat.tsx): their message plays from this phone.
  if (voice && !(voiceReady && theirsReady && quietReady)) return <View style={styles.screen}>{clockMark}</View>;
  return (
    <View style={styles.screen}>
      <ChatSky />
      <LabChat
        key={`${scene}|${run}|${p.pick ?? ''}|${cardKeys.join(',')}|${askedKey ?? ''}|${p.clock ?? ''}|${home ? 'h' : 'c'}|${p.again ?? ''}|${stage}`}
        home={home}
        threadId={scene === 'home' ? null : home ? 'home-site' : 'lab-chat'}
        turns={turns}
        replies={replies}
        ask={ask}
        asks={asks}
      />
      {/* The scene's clock, said for the capture script alone (it sets the status bar to the same time). */}
      {clockMark}
      {zoneMark}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.sky },
  clock: { position: 'absolute', top: 0, left: 0, width: 2, height: 2, opacity: 0.01 },
  zone: { left: 3 },
});
