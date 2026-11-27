import { Fragment } from "react";

import { filmUrl, frameOf, hasFilm, hasStill, SCREEN, sizeOf, stillSet, stillUrl, THEMES } from "@/lib/app-shots";

import { Device, Scene, Shot } from "../look/device";
import { GetKrovvi, LookShell } from "../look/shell";

/**
 * krovvi.com, made for the phone first (27 November 2026; the owner: "we changed a lot on the ui that should be changed
 * in photos screenshots ... especially on phone ... it must be much much better"). Every screen on the page is the real
 * app, taken from today's app at the phone's own sharpness.
 *   1. the name huge, and the app in front of it: Krovvi texts first about your interview while you watch; you answer
 *      with one tap and see its real reply, and the page remembers what you said;
 *   2. a friend first: a night sheet where one phone plays the app's own moments one after another, the way stories
 *      play on a phone (a mark for each fills as its film runs; a tap goes on, a hold waits);
 *   3. it plays: the games themselves, in a row you swipe on a phone and that moves with the scroll on a computer;
 *   4. just say it: one real chat, each thing you say becoming its own card; then what you can ask for, answered
 *      with the real thing (a chart, the weather, shoes in your size);
 *   5. the whole picture: a deck of the apps' own pages on each app's own deep colour. On a phone it deals itself
 *      and follows your finger; on a computer the scroll deals it;
 *   6. the end: the night again, and the phone on a stage under one white light;
 *   7. the foot, in the same night.
 * Nothing on a phone is moved by the scroll through script: what moves there is a film, a transition, or your finger.
 * The words talk to you about your day, in plain words (the owner's copy rule: your problem, not "Krovvi does X").
 */

/** The three answers Krovvi offers under its check-in, as the app shows them (the bench's lab-site hero scene). */
const PICKS = [
  { id: "great", label: "it went great" },
  { id: "okay", label: "it was okay" },
  { id: "low", label: "not great, honestly" },
];

/** A friend first: each moment, the tab that names it, and the app's screen that shows it. */
const STEPS = [
  {
    tab: "Vent",
    h: ["Bad day?", "Vent."],
    line: "Tell it everything. It listens, and it's on your side.",
    scene: "vent",
    alt: "You: worst day. my manager just presented my idea to the whole team like it was his. Krovvi: wait, the one you stayed late for all last week? that's not okay. i'd be furious too. do you want to vent, or do you want a distraction?",
  },
  {
    tab: "Check-ins",
    h: ["It checks", "in on you."],
    line: "It asks how you're holding up. Then it helps.",
    scene: "checkin",
    alt: "Krovvi: you've had a long week. how are you holding up? You: honestly, tired. Krovvi: then tonight's a couch night. want me to move tomorrow's 7am run to saturday, so you can sleep in?",
  },
  {
    tab: "Good news",
    h: ["Good news?", "It celebrates."],
    line: "It was there for the nerves, so it's as happy as you are.",
    scene: "news",
    alt: "You: THEY CALLED. I GOT THE JOB. Confetti falls. Krovvi: no way. i knew it. you walked in ready and they saw it. when do you start?",
  },
  {
    tab: "Memory",
    h: ["Tell it", "once."],
    line: "Say it once. Months later, it still remembers.",
    scene: "memory",
    alt: "You: what should i get sara for her birthday? Krovvi: pottery! you told me in june: sara keeps saying she wants to try pottery. there's a beginners class near her on saturday mornings. want the link?",
  },
  {
    tab: "Voice",
    h: ["No typing?", "Just talk."],
    line: "Send a voice note. It answers in a voice of its own.",
    scene: "voice",
    alt: "You send Krovvi a voice note. It answers with a voice note of its own, its words written under it: three hours of sleep and you still smashed that interview? respect. coffee first, then tell me everything.",
  },
  {
    tab: "Your days",
    h: ["It keeps", "your days."],
    line: "Every day you tell it becomes a page, with its own picture.",
    scene: "days",
    alt: "Days, in Krovvi. A flame for each day of the week. Today: The bank said yes. The flat is happening. A tap on Thursday opens its page: You named the candle line Tallowmere, under the picture Krovvi drew for that day, with what it made with you that day.",
  },
].filter((s) => hasStill(s.scene) || hasFilm(s.scene));

/** It plays: the games as they stand in the app, each in the middle of a round. */
const GAMES = [
  { name: "game-chess-mid", title: "Chess" },
  { name: "game-four-mid", title: "Four in a row" },
  { name: "game-five-mid", title: "Today's word" },
  { name: "game-sudoku-mid", title: "Sudoku" },
  { name: "game-fleet-mid", title: "Sink the fleet" },
  { name: "game-hunt-mid", title: "Word hunt" },
  { name: "game-higher-mid", title: "Higher or lower" },
  { name: "game-groups-mid", title: "Groups" },
  { name: "game-trivia-mid", title: "Trivia" },
  { name: "game-countries-mid", title: "Countries" },
];

/**
 * Just say it: what you said, and what it became. Each picture is the exchange itself, cut out of the app's chat.
 * `m` marks the ones a phone shows (there the chat is the page, at the app's own size: five is a full scroll already);
 * `ask` marks what you ask for instead of tell, answered with the real thing.
 */
const SAID = [
  { key: "water", name: "Water", line: "A glass, counted. One tap adds the next.", said: "just had a glass of water", m: true },
  { key: "skin", name: "Skin care", line: "Your routine, a tap for each step.", said: "did my cleanser and vitamin c" },
  { key: "focus", name: "Focus", line: "A timer that starts when you say go.", said: "focus 25 minutes on my essay", m: true },
  { key: "sleep", name: "Sleep", line: "Last night, kept with your week.", said: "slept at 11:40, up at 6:50" },
  { key: "meal", name: "Food", line: "Dinner, with its numbers worked out.", said: "had a chicken wrap for dinner" },
  { key: "fitness", name: "Workouts", line: "Today's session, and your week so far.", said: "did 45 minutes of yoga" },
  { key: "reading", name: "Reading", line: "Your pages, against what you aimed for.", said: "read 12 pages of dune" },
  { key: "money", name: "Money", line: "What you spent, and what's left.", said: "cinema was 21.75, and 33.55 at zara", m: true },
  { key: "study", name: "Study", line: "Flashcards, made from your course.", said: "make me flashcards for linkage" },
  { key: "month", name: "Your month", line: "Where the money went, drawn for you.", said: "how's my month looking?", m: true, ask: true },
  { key: "weight", name: "On track?", line: "Your line against the plan.", said: "am i still on track with my weight?", ask: true },
  { key: "weather", name: "Weather", line: "The week ahead, where you are.", said: "weather this week?", ask: true },
  { key: "shop", name: "Shopping", line: "Found in real shops, in your size.", said: "i need running shoes for my daily road runs. i wear 43", m: true, ask: true },
].filter((x) => hasStill(`x-${x.key}`) && !!sizeOf(`x-${x.key}`));
/** Where what you ask for begins: a phone puts a line of its own there. */
const FIRST_ASK = SAID.findIndex((x) => x.ask);

/**
 * The whole picture: the apps those cards open, each the app's own page as the phone opens it today, on a deep ground
 * of the app's own colour (read off its page's top card). In an order that never puts two colours of one family side
 * by side. An app whose page was not taken is left out, so the list is always what the pictures show.
 */
export const APPS = [
  { name: "page-money", title: "Money", line: "Your month, your bills, and what's left.", tone: "#0D7A4E" },
  { name: "page-health", title: "Health", line: "Your medicine, your sleep, and how you feel.", tone: "#C51F5B" },
  { name: "page-study", title: "Study", line: "Your exams, your notes, your cards.", tone: "#A87400" },
  { name: "page-entertainment", title: "Entertainment", line: "What you're watching, and what's next.", tone: "#7A2DB3" },
  { name: "page-food", title: "Food", line: "Your day on a plate, and your kitchen.", tone: "#4C7A10" },
  { name: "page-shopping", title: "Shopping", line: "Your wish lists: the photo, the price, the shop.", tone: "#B85600" },
  { name: "page-todo", title: "To-do", line: "Today, and what can wait.", tone: "#5E45E8" },
  { name: "page-fitness", title: "Fitness", line: "Your steps, your training, your week.", tone: "#C51F5B" },
  { name: "page-library", title: "Library", line: "Your recordings, notes, files and photos, kept.", tone: "#3545C4" },
].filter((a) => hasStill(a.name));

/**
 * The first screen brings itself in. These few lines stand right under the first screen in the page, so they run as
 * soon as it is read, long before the page's own script has come (on a mid phone on mobile data that script starts a
 * second or more after the page first paints, and the first screen used to wait for it, empty). They wait for the
 * name's own face, at most 700 ms, begin on a frame (so the page is styled by then), and wait for the phone's picture,
 * at most 1.2 s more; then they let the name rise and the
 * phone stand up (home.css does the moving; the three states are classes on the page's root: k-on, k-up, k-in, since
 * the root is the one element a page's early lines may change before the framework takes the page over, and the first
 * phone's screen, the other thing changed here, says so itself). Before that: your colour's pictures in the phone, if you picked one; the
 * chat as you left it, if you answered Krovvi before; and where the check-in arrives as a film, the chat before it.
 * COLOURS and ARRIVES say which colours the first phone was taken in and in which of them the check-in was filmed.
 */
const HERO_COLOURS = THEMES.filter((t) => hasStill("hero", t));
const HERO_ARRIVES = THEMES.filter((t) => hasFilm("hero-in", t) && hasStill("hero-in", t));
const FIRST_SCREEN = `(function(){var d=document,w=window,de=d.documentElement,t=d.getElementById('atitle'),p=d.getElementById('heroPh'),h=d.getElementById('top'),s=d.getElementById('heroScr');if(!t||!p||!h||!s)return;
var C=${JSON.stringify(HERO_COLOURS)},A=${JSON.stringify(HERO_ARRIVES)},th=de.dataset.theme||'purple',less=w.matchMedia&&w.matchMedia('(prefers-reduced-motion: reduce)').matches,you=null;
try{you=(JSON.parse(localStorage.getItem('kl-you')||'null')||{}).t||null}catch(e){}
function into(im,name){var b='/app/'+th+'/'+name;im.dataset.shot=name;im.srcset=b+'.webp 804w, '+b+'@3x.webp 1206w';im.src=b+'.webp'}
if(th!=='purple'&&C.indexOf(th)>=0){var ims=s.querySelectorAll('img[data-shot]');for(var i=0;i<ims.length;i++)into(ims[i],ims[i].dataset.shot)}
var e=s.querySelector('img.sc-e');
if(you&&e&&s.querySelector('.hs[data-pick="'+you+'"]')){if(C.indexOf(th)<0)th='purple';into(e,'hero-'+you+'-end');s.dataset.show='e'}
else if(s.dataset.show==='b'&&(less||A.indexOf(th)<0))s.dataset.show='a';
var seen=s.querySelector(s.dataset.show==='e'?'img.sc-e':s.dataset.show==='b'?'img.sc-b':'img.sc-a'),began=0;
function up(){if(de.classList.contains('k-up'))return;de.classList.add('k-up');setTimeout(function(){de.classList.add('k-in')},340)}
function go(){if(began)return;began=1;w.__klIn=performance.now();de.classList.add('k-on');
var ok=function(){setTimeout(up,160)};if(seen&&!(seen.complete&&seen.naturalWidth)&&seen.decode){seen.decode().then(ok,ok);setTimeout(up,1200)}else ok()}
function soon(){requestAnimationFrame(function(){requestAnimationFrame(go)})}
try{d.fonts.load('800 100px '+getComputedStyle(t).fontFamily).then(soon,soon)}catch(x){soon()}
setTimeout(soon,700);
setTimeout(function(){if(!w.__kl&&s.dataset.show==='b')s.dataset.show='a'},6000);
})();`;

/** A title in lines, each rising from under its own edge. */
function Rise({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((l, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="m">
            <span>{l}</span>
          </span>
        </Fragment>
      ))}
    </>
  );
}

/** The first screen's name, one span per letter, so it can rise letter by letter. */
function Letters({ text, from }: { text: string; from: number }) {
  return (
    <>
      {[...text].map((c, i) =>
        c === " " ? (
          " "
        ) : (
          <span key={i} className="ch" style={{ "--i": from + i } as React.CSSProperties}>
            {c}
          </span>
        )
      )}
    </>
  );
}

/** A length in the phone's own points (look.css --u). */
const u = (points: number) => `calc(var(--u) * ${points})`;

function Hero() {
  return (
    <section className="hero" id="top">
      <div className="hero-in" id="heroIn">
        {/* the name and its line: one piece on a phone (it holds still while the phone comes up over it) */}
        <div className="hero-top">
        <h1 className="atitle" id="atitle" aria-label="Krovvi, your super friend.">
          <span className="ln" aria-hidden="true">
            <Letters text="your super" from={0} />
          </span>{" "}
          <span className="ln" aria-hidden="true">
            <Letters text="friend." from={10} />
          </span>
        </h1>
        {/* a phone's first screen: what it is in one line, then the app itself */}
        <p className="aline">An AI that gets things done, and is there when you need to talk.</p>
        </div>
        <div className="hero-ph" id="heroPh">
          <Device>
            <div className="sc on" id="heroScr" data-show={HERO_ARRIVES.includes("purple") ? "b" : "a"} suppressHydrationWarning>
              {/* the chat before Krovvi's check-in: what the phone shows first where the check-in arrives as a film */}
              {HERO_ARRIVES.includes("purple") && (
                <img className="sc-b" src={stillUrl("hero-in")} srcSet={stillSet("hero-in")} sizes="(max-width: 860px) 86vw, 420px" alt="" width={SCREEN.w} height={SCREEN.h} fetchPriority="high" decoding="async" data-shot="hero-in" suppressHydrationWarning />
              )}
              {hasStill("hero") && (
                <img
                  className="sc-a"
                  src={stillUrl("hero")}
                  srcSet={stillSet("hero")}
                  sizes="(max-width: 860px) 86vw, 420px"
                  alt="Krovvi, the app. Last night you said: big interview tomorrow. kinda nervous. Today Krovvi texts first: hey. you made it through. how did the interview go?"
                  width={SCREEN.w}
                  height={SCREEN.h}
                  fetchPriority="high"
                  decoding="async"
                  data-shot="hero"
                  suppressHydrationWarning
                />
              )}
              <video className="sc-v" muted playsInline preload="none" aria-hidden="true" tabIndex={-1} />
              <img className="sc-e" alt="" width={SCREEN.w} height={SCREEN.h} decoding="async" suppressHydrationWarning />
              {PICKS.map((p) => {
                const fr = frameOf(`hero-${p.id}`);
                if (!fr) return null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="hs"
                    data-pick={p.id}
                    aria-label={`Answer Krovvi: ${p.label}`}
                    style={{ left: u(fr.x), top: u(fr.y), width: u(fr.width), height: u(fr.height) }}
                  >
                    <i />
                  </button>
                );
              })}
            </div>
          </Device>
        </div>
        <p className="asub">It listens, checks in and keeps you company. And it looks after your water, your money, your studying and your plans, all in one chat.</p>
        <div className="acta">
          <GetKrovvi />
          <span className="hfor">For iPhone</span>
        </div>
        <i className="shade" aria-hidden="true" />
      </div>
      <script dangerouslySetInnerHTML={{ __html: FIRST_SCREEN }} />
    </section>
  );
}

function Friend() {
  return (
    <section className="fr sheet" id="friend" data-mode="dark" aria-label="A friend first">
      <header className="fr-head">
        <h2 className="fr-h rise" data-in>
          <Rise lines={["A friend", "first."]} />
        </h2>
        <p className="fr-p fade" data-in>
          You don&apos;t open a friend&apos;s chat for a task. You open it all day.
        </p>
      </header>
      {/* one phone, the app's own moments one after another: a mark for each fills as its film runs */}
      <div className="st" id="st">
        <div className="st-side">
          <div className="st-bars" id="stBars" role="tablist" aria-label="A friend first">
            <i className="st-hl" aria-hidden="true" />
            {STEPS.map((s, i) => (
              <button key={s.scene} type="button" role="tab" aria-selected={i === 0} className={i === 0 ? "on" : ""} data-i={i}>
                <i aria-hidden="true">
                  <b />
                </i>
                <span>{s.tab}</span>
              </button>
            ))}
          </div>
          <div className="st-words" id="stWords">
            {STEPS.map((s, i) => (
              <div key={s.scene} className={`sw${i === 0 ? " on" : ""}`} data-i={i}>
                <h3 className="st-h">
                  <Rise lines={s.h} />
                </h3>
                <p className="st-l">{s.line}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="st-ph" id="stPh">
          <Device>
            {STEPS.map((s, i) => (
              <Scene key={s.scene} name={s.scene} alt={s.alt} className={i === 0 ? "on" : ""} />
            ))}
          </Device>
          <button type="button" className="st-go prev" id="stPrev" aria-label="The moment before" />
          <button type="button" className="st-go next" id="stNext" aria-label="The next moment" />
        </div>
      </div>
    </section>
  );
}

function Play() {
  return (
    <section className="pl" id="play" data-mode="dark" aria-label="Games">
     <div className="pl-in" id="plIn">
      <div className="pl-head">
        <h2 className="pl-h rise" data-in>
          <Rise lines={["Bored?", "Play."]} />
        </h2>
        <p className="pl-p fade" data-in>
          Twenty games, and Krovvi is the other player. Chess, four in a row, a new word every day.
        </p>
      </div>
      <div className="pl-rail" id="plRail">
        <div className="pl-row" id="plRow">
          {GAMES.map((g) =>
            hasStill(g.name) ? (
              <figure key={g.name} className="pl-card">
                <div className="pl-scr">
                  <Shot name={g.name} alt={`${g.title}, a game in Krovvi, in the middle of a round.`} sizes="(max-width: 860px) 56vw, 300px" />
                </div>
                <figcaption>{g.title}</figcaption>
              </figure>
            ) : null
          )}
        </div>
      </div>
      <i className="shade" aria-hidden="true" />
     </div>
    </section>
  );
}

function Said() {
  return (
    <section className="say sheet" id="chat" aria-label="Just say it">
      <div className="say-head">
        <h2 className="say-h rise" data-in>
          <Rise lines={["Just", "say it."]} />
        </h2>
        <p className="say-p fade" data-in>
          No forms. No apps to open. Tell Krovvi the way you&apos;d tell a friend, and it&apos;s counted, kept and ready to tap.
        </p>
      </div>
      <div className="say-in">
        <div className="say-side l">
          <div className="say-now" id="sayNow" aria-hidden="true">
            {SAID.map((x, i) => (
              <div key={x.key} className={`sn${i === 0 ? " on" : ""}`} data-x={x.key}>
                <b>{x.name}</b>
                <span>{x.line}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="say-col" id="sayCol">
          <div className="say-gate" aria-hidden="true">
            <div className="say-dev">
              <i className="dev-btn l b-act" />
              <i className="dev-btn l b-vu" />
              <i className="dev-btn l b-vd" />
              <i className="dev-btn r b-pw" />
              <i className="dev-btn r b-cc" />
              <div className="say-hole">
                {hasStill("chrome-top") && <img className="say-top" src={stillUrl("chrome-top")} srcSet={stillSet("chrome-top")} sizes="(max-width: 860px) 100vw, 420px" alt="" decoding="async" data-shot="chrome-top" />}
                {hasStill("chrome-bot") && <img className="say-bot" src={stillUrl("chrome-bot")} srcSet={stillSet("chrome-bot")} sizes="(max-width: 860px) 100vw, 420px" alt="" decoding="async" data-shot="chrome-bot" />}
              </div>
              <i className="say-ring" />
              <i className="say-ring t" />
              <i className="say-drop" />
            </div>
          </div>
          <ol className="say-feed" id="sayFeed">
            {SAID.map((x, i) => {
              const size = sizeOf(`x-${x.key}`);
              if (!size) return null;
              return (
                <Fragment key={x.key}>
                {i === FIRST_ASK && (
                  <li className="say-ask" aria-hidden="true">
                    <b>Or just ask.</b>
                    <span>It answers with the real thing: your month drawn as a chart, shoes in your size.</span>
                  </li>
                )}
                <li data-x={x.key} data-m={x.m ? "" : undefined}>
                  <span className="say-tag" aria-hidden="true">
                    <b>{x.name}</b>
                    <span>{x.line}</span>
                  </span>
                  <div className="say-x" style={{ aspectRatio: `${size.w} / ${size.h}` }}>
                    <img
                      src={stillUrl(`x-${x.key}`)}
                      srcSet={stillSet(`x-${x.key}`)}
                      sizes="(max-width: 860px) 100vw, 420px"
                      alt={`You: ${x.said}. Krovvi answers, and under its reply is your ${x.name} card. ${x.line}`}
                      width={size.w}
                      height={size.h}
                      loading="lazy"
                      decoding="async"
                      data-shot={`x-${x.key}`}
                    />
                    {/* the card as it moves in the app (a step ticked, a glass added, a timer running), over its picture */}
                    {hasFilm(`x-${x.key}`) && <video muted playsInline preload="none" data-src={filmUrl(`x-${x.key}`)} data-film={`x-${x.key}`} aria-hidden="true" tabIndex={-1} />}
                  </div>
                </li>
                </Fragment>
              );
            })}
          </ol>
        </div>
        <div className="say-side r">
          <ol className="say-index" id="sayIndex" aria-label="What you can just say">
            <i className="si-hl" aria-hidden="true" />
            {SAID.map((x, i) => (
              <li key={x.key} className={i === 0 ? "on" : ""} data-x={x.key} role="button" tabIndex={0}>
                {x.name}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

function Apps() {
  return (
    <section className="ap sheet" id="apps" data-mode="dark" aria-label="The whole picture" style={{ "--t0": APPS[0].tone } as React.CSSProperties}>
      <div className="ap-track" id="apTrack">
        <div className="ap-pin" id="apPin">
          <div className="ap-tones" id="apTones" aria-hidden="true">
            {APPS.map((a) => (
              <i key={a.name} style={{ "--t": a.tone } as React.CSSProperties} />
            ))}
          </div>
          <div className="ap-in">
            <div className="ap-copy">
              <h2 className="ap-h">Want the whole picture?</h2>
              <p className="ap-p">Every card opens a place of its own.</p>
              <div className="ap-names" id="apNames">
                {APPS.map((a, i) => (
                  <div key={a.name} className={`an${i === 0 ? " on" : ""}`} style={{ "--n": Math.max(8, a.title.length) } as React.CSSProperties}>
                    <h3>
                      <span className="m">
                        <span>{a.title}</span>
                      </span>
                    </h3>
                    <p>{a.line}</p>
                  </div>
                ))}
              </div>
              <ol className="ap-dots" id="apDots" aria-label="Krovvi's apps">
                {APPS.map((a, i) => (
                  <li key={a.name} className={i === 0 ? "on" : ""} data-i={i} role="button" tabIndex={0} aria-label={a.title}>
                    {a.title}
                  </li>
                ))}
              </ol>
            </div>
            <div className="ap-deck" id="apDeck">
              {APPS.map((a, i) => (
                <figure key={a.name} className="ap-card" data-i={i} style={{ zIndex: APPS.length - i }}>
                  <Shot name={a.name} alt={`${a.title}, in Krovvi. ${a.line}`} sizes="(max-width: 860px) 62vw, 420px" />
                  <i className="veil" aria-hidden="true" />
                </figure>
              ))}
            </div>
          </div>
          <i className="shade" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

function End() {
  return (
    <section className="lt sheet" id="get" data-mode="dark" aria-label="Get Krovvi">
      <div className="lt-room" id="ltRoom">
        <div className="lt-in">
          <div className="lt-copy">
            <h2 className="lt-h">
              <Rise lines={["Say hi to your", "super friend."]} />
            </h2>
            <p className="lt-p">Krovvi is on iPhone. Say hi, tell it about your day, and it takes it from there.</p>
            <div className="lt-cta">
              <GetKrovvi />
              <span className="hfor">For iPhone</span>
            </div>
          </div>
          <div className="lt-stage" id="ltStage">
            <i className="lt-beam" aria-hidden="true" />
            <i className="lt-pool" aria-hidden="true" />
            <div className="lt-aim" id="ltAim">
              <div className="lt-turn">
                <Device>
                  <Scene
                    name="flame"
                    alt="Krovvi, the app, on a good day. You: the bank just called. they said yes to the loan. Krovvi: wait. they said YES? three weeks of waiting and the flat is yours. that is huge. when do you sign? At the top, your flame lights for day 12."
                    className="on"
                    id="ltScr"
                  />
                </Device>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Home() {
  return (
    <LookShell home>
      <main>
        <Hero />
        <Friend />
        <Play />
        <Said />
        <Apps />
        <End />
      </main>
    </LookShell>
  );
}
