import { TAKEN, type Theme } from "@/lib/app-shots";

/**
 * Everything that moves on krovvi.com (the home of 19 November 2026; its smoothness rules are A2's): one frame loop for
 * everything that follows the scroll or the pointer, reading first and writing after; following a moving target the
 * same way at 60 or 120 frames a second (1 - exp(-dt/tau)); transforms written straight onto elements; no blur on
 * anything that moves. The phones show the real app: pictures and films of its own screens, played when they are seen.
 * Sizes are the stylesheet's own (a phone is as tall as it is given), so nothing here measures a phone.
 *
 * startLook(root) sets it all up and returns the one call that takes it all down again.
 */

type Part = { read?: () => void; write: (dt: number) => boolean };

const THEMES: Theme[] = ["purple", "ocean", "coral", "mono"];

/** A real spring, sampled into a CSS linear() curve. */
function springCurve(stiffness: number, damping: number, n = 64): string {
  const dt = 1 / 600;
  const xs: number[] = [];
  let x = 0;
  let v = 0;
  let t = 0;
  while (t < 3) {
    v += (stiffness * (1 - x) - damping * v) * dt;
    x += v * dt;
    t += dt;
    xs.push(x);
    if (t > 0.25 && Math.abs(1 - x) < 0.0008 && Math.abs(v) < 0.01) break;
  }
  const pts = Array.from({ length: n + 1 }, (_, i) => +xs[Math.min(xs.length - 1, Math.round((i / n) * (xs.length - 1)))].toFixed(4));
  pts[0] = 0;
  pts[n] = 1;
  return `linear(${pts.join(", ")})`;
}

export function startLook(root: HTMLElement): () => void {
  const de = document.documentElement;
  const w = window as Window & { __kl?: boolean };
  w.__kl = true;
  de.classList.add("js");

  /* ---------- what is set up here is taken down here ---------- */
  const offs: (() => void)[] = [];
  let alive = true;
  offs.push(() => {
    alive = false;
  });
  const on = (t: EventTarget, type: string, fn: (e: Event) => void, opts?: AddEventListenerOptions | boolean) => {
    t.addEventListener(type, fn as EventListener, opts);
    offs.push(() => t.removeEventListener(type, fn as EventListener, opts));
  };
  const watch = (cb: IntersectionObserverCallback, opts?: IntersectionObserverInit) => {
    const o = new IntersectionObserver(cb, opts);
    offs.push(() => o.disconnect());
    return o;
  };
  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      if (alive) fn();
    }, ms);
    offs.push(() => window.clearTimeout(t));
    return t;
  };

  const $ = <T extends Element = HTMLElement>(s: string, el: ParentNode = root) => el.querySelector(s) as T | null;
  const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = root) => Array.from(el.querySelectorAll(s)) as T[];
  const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const sleep = (ms: number) => new Promise<void>((r) => later(r, ms));
  const frame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const isPhone = () => innerWidth <= 860;

  /* Two springs for the whole page: CALM settles without overshoot (big things), POP overshoots a touch (small things). */
  const hasLinear = typeof CSS !== "undefined" && CSS.supports("transition-timing-function", "linear(0, 1)");
  const CALM = hasLinear ? springCurve(170, 25.5) : "cubic-bezier(.22,.9,.24,1)";
  const POP = hasLinear ? springCurve(280, 19) : "cubic-bezier(.3,1.35,.5,1)";
  if (hasLinear) {
    de.style.setProperty("--calm", CALM);
    de.style.setProperty("--pop", POP);
  }
  /* Following a moving target the same way at 60 or 120 frames a second. */
  const follow = (cur: number, to: number, dt: number, tau: number) => {
    const n = cur + (to - cur) * (1 - Math.exp(-dt / tau));
    return Math.abs(to - n) < 1e-4 ? to : n;
  };
  const press = (el: Element | null) => {
    if (!reduce && el) el.animate([{ transform: "scale(1)" }, { transform: "scale(.94)" }, { transform: "scale(1)" }], { duration: 360, easing: POP });
  };

  /* ---------- one frame loop: every part reads the page first, then writes ---------- */
  const parts: Part[] = [];
  let raf = 0;
  let last = 0;
  const run = (t: number) => {
    raf = 0;
    if (!alive) return;
    const dt = last ? Math.min(48, t - last) : 16.7;
    last = t;
    for (const p of parts) if (p.read) p.read();
    let more = false;
    for (const p of parts) if (p.write(dt)) more = true;
    if (more) raf = requestAnimationFrame(run);
    else last = 0;
  };
  const kick = () => {
    if (!raf && alive) raf = requestAnimationFrame(run);
  };
  offs.push(() => {
    if (raf) cancelAnimationFrame(raf);
  });
  on(window, "scroll", kick, { passive: true });

  /* Work that can wait waits for a pause in your scrolling, then for a quiet moment between frames, so it never lands in
     the middle of a scroll; after two seconds it goes ahead anyway. */
  let scrolledAt = 0;
  on(window, "scroll", () => {
    scrolledAt = performance.now();
  }, { passive: true });
  const quiet = (fn: () => void) => {
    const t0 = performance.now();
    const idle = (f: () => void) => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) ric(() => alive && f(), { timeout: 300 });
      else f();
    };
    const tick = () => {
      const now = performance.now();
      if (now - scrolledAt > 180 || now - t0 > 2000) idle(fn);
      else later(tick, 100);
    };
    tick();
  };

  /* ---------- the app's screens: the right colour's picture, and films that play when seen ---------- */
  const S = { theme: (THEMES.includes(de.dataset.theme as Theme) ? de.dataset.theme : "purple") as Theme };
  /** The colour a screen is shown in: yours, if that screen was taken in it, else purple. */
  const dirFor = (name: string, film: boolean): Theme => {
    const got = TAKEN[S.theme];
    const has = film ? got?.films?.[name] !== undefined : !!got?.stills?.includes(name);
    return has ? S.theme : "purple";
  };
  const stillOf = (name: string) => `/app/${dirFor(name, false)}/${name}.webp`;
  const filmOf = (name: string) => `/app/${dirFor(name, true)}/${name}.mp4`;
  const hasFilmNamed = (name: string) => TAKEN.purple?.films?.[name] !== undefined;
  const hasStillNamed = (name: string) => !!TAKEN.purple?.stills?.includes(name);
  /** Every picture and film on the page follows the colour. */
  /** A picture's two sizes, in the colour it is shown in. */
  const setOf = (name: string) => {
    const dir = dirFor(name, false);
    return `/app/${dir}/${name}.webp 804w, /app/${dir}/${name}@3x.webp 1206w`;
  };
  /** One of the app's screens put in a picture's place. */
  const setShot = (im: HTMLImageElement, name: string) => {
    im.dataset.shot = name;
    im.srcset = setOf(name);
    im.src = stillOf(name);
    if (!im.sizes) im.sizes = "(max-width: 860px) 86vw, 420px";
  };
  const swapShots = () => {
    $$<HTMLImageElement>("img[data-shot]").forEach((im) => {
      const src = stillOf(im.dataset.shot!);
      if (im.getAttribute("src") !== src) {
        im.srcset = setOf(im.dataset.shot!);
        im.src = src;
      }
    });
    $$<HTMLVideoElement>("video[data-film]").forEach((v) => {
      const src = filmOf(v.dataset.film!);
      v.dataset.src = src;
      if (v.getAttribute("src") && v.getAttribute("src") !== src) v.src = src;
    });
  };

  /**
   * A screen plays its story: its first moment, then the film over it, then its last moment. The newest wish wins: a
   * screen told to stop (or to play again) mid-way never lands on an old film's end.
   */
  const story = new WeakMap<HTMLElement, number>();
  const filmIn = (sc: HTMLElement) => $<HTMLVideoElement>("video.sc-v", sc);
  const warm = (sc: HTMLElement | null) => {
    if (!sc) return;
    $$<HTMLImageElement>("img[loading=lazy]", sc).forEach((im) => {
      im.loading = "eager";
    });
    const v = filmIn(sc);
    if (v && !v.getAttribute("src") && v.dataset.src) {
      v.preload = "auto";
      v.src = v.dataset.src;
    }
  };
  const playScene = (sc: HTMLElement | null) => {
    if (!sc) return;
    const n = (story.get(sc) ?? 0) + 1;
    story.set(sc, n);
    const v = filmIn(sc);
    /* no film, less motion asked for, or no film yet in your colour (a purple film over an ocean page would clash): the
       screen's last moment, in your colour */
    if (!v || !v.dataset.src || reduce || (v.dataset.film && dirFor(v.dataset.film, true) !== S.theme)) {
      sc.dataset.show = "e";
      return;
    }
    warm(sc);
    sc.dataset.show = "a";
    const live = () => alive && story.get(sc) === n;
    v.onplaying = () => {
      if (live()) sc.dataset.show = "v";
    };
    v.onended = () => {
      if (live()) sc.dataset.show = "e";
    };
    v.onerror = () => {
      if (live()) sc.dataset.show = "e";
    };
    try {
      v.currentTime = 0;
    } catch {
      /* not loaded yet: it starts at its beginning anyway */
    }
    const p = v.play();
    // a phone that will not play films (Low Power Mode) shows the screen's last moment, so the answer is there
    if (p) p.catch(() => {
      if (live()) sc.dataset.show = "e";
    });
  };
  const holdScene = (sc: HTMLElement | null) => {
    if (!sc) return;
    story.set(sc, (story.get(sc) ?? 0) + 1);
    const v = filmIn(sc);
    if (v && !v.paused) v.pause();
  };
  /** A film stopped part way, as it stands: played on from there when seen again, or its last moment if it ended. */
  const resumeScene = (sc: HTMLElement | null) => {
    if (!sc) return;
    const v = filmIn(sc);
    if (sc.dataset.show !== "v" || !v) return;
    const n = (story.get(sc) ?? 0) + 1;
    story.set(sc, n);
    v.onended = () => {
      if (alive && story.get(sc) === n) sc.dataset.show = "e";
    };
    const p = v.play();
    if (p) p.catch(() => {
      if (alive && story.get(sc) === n) sc.dataset.show = "e";
    });
  };

  /* ---------- the top bar ---------- */
  const cap = $("#cap");
  const links = $("#capLinks");
  const capHl = links ? $(".cap-hl", links) : null;
  const capA = links ? $$<HTMLAnchorElement>("a", links) : [];
  let hoverA: HTMLElement | null = null;
  let curA: HTMLElement | null = null;
  const pillTo = (a: HTMLElement | null) => {
    if (!capHl) return;
    if (!a) {
      capHl.classList.remove("on");
      return;
    }
    capHl.style.translate = `${a.offsetLeft}px 0`;
    capHl.style.width = `${a.offsetWidth}px`;
    capHl.classList.add("on");
  };
  if (links) {
    on(links, "pointerover", (e) => {
      const a = (e.target as Element).closest("a") as HTMLElement | null;
      if (a) {
        hoverA = a;
        pillTo(a);
      }
    });
    on(links, "pointerleave", () => {
      hoverA = null;
      pillTo(curA);
    });
  }

  /* ---------- the colour: a new one sweeps out from where you tapped, phones and all ---------- */
  const tintMeta = () => document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
  const paintHooks: (() => void)[] = [];
  const paint = () => {
    de.dataset.theme = S.theme;
    $$<HTMLElement>(".dot[data-pick]").forEach((b) => {
      b.classList.toggle("on", b.dataset.pick === S.theme);
      b.setAttribute("aria-pressed", b.dataset.pick === S.theme ? "true" : "false");
    });
    swapShots();
    const m = tintMeta();
    if (m) m.content = getComputedStyle(de).getPropertyValue("--bg2").trim() || m.content;
    paintHooks.forEach((h) => h());
  };
  const setLook = (theme: Theme, at: { x: number; y: number }) => {
    const apply = () => {
      S.theme = theme;
      try {
        localStorage.setItem("kl-theme", theme);
      } catch {
        /* a private window */
      }
      paint();
    };
    const vt = (document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }).startViewTransition;
    if (!vt || reduce) {
      apply();
      return;
    }
    const r = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y));
    const t = vt.call(document, apply);
    t.ready
      .then(() =>
        de.animate(
          { clipPath: [`circle(0px at ${at.x}px ${at.y}px)`, `circle(${r}px at ${at.x}px ${at.y}px)`] },
          { duration: 820, easing: "cubic-bezier(.22,.8,.2,1)", pseudoElement: "::view-transition-new(root)" }
        )
      )
      .catch(() => {});
  };
  on(document, "click", (e) => {
    const me = e as MouseEvent;
    const p = (me.target as Element).closest("[data-pick]") as HTMLElement | null;
    if (!p || !root.contains(p)) return;
    const theme = p.dataset.pick as Theme;
    if (!THEMES.includes(theme) || theme === S.theme) return;
    const r = p.getBoundingClientRect();
    setLook(theme, { x: me.clientX || r.left + r.width / 2, y: me.clientY || r.top + r.height / 2 });
  });

  /* the ways in lean toward your pointer, just a little */
  if (!reduce && fine) {
    $$(".getbig").forEach((b) => {
      on(b, "pointermove", (e) => {
        const pe = e as PointerEvent;
        const r = b.getBoundingClientRect();
        b.style.translate = `${(((pe.clientX - r.left) / r.width - 0.5) * 10).toFixed(1)}px ${(((pe.clientY - r.top) / r.height - 0.5) * 8).toFixed(1)}px`;
      });
      on(b, "pointerleave", () => {
        b.style.translate = "";
      });
    });
  }

  /* parts that come in when they are seen: a title rising, a line fading up (home.css .rise, .fade) */
  $$("[data-in]").forEach((el) => {
    watch((es) => es.forEach((e) => {
      if (e.isIntersecting) el.classList.add("in");
    }), { threshold: 0.3 }).observe(el);
  });

  /* ---------- 1. the first screen: the name huge, the real app talking in a phone in front of it ---------- */
  const hero = $("#top");
  const heroIn = $("#heroIn");
  const title = $("#atitle");
  const heroPh = $("#heroPh");
  const acta = heroIn ? $(".acta", heroIn) : null;
  const heroDev = heroPh ? $(".dev", heroPh) : null;
  const heroScr = $("#heroScr");
  let heroCta = false;
  const face = () => {
    if (!document.fonts || !title) return Promise.resolve();
    const fam = getComputedStyle(title).fontFamily;
    return Promise.race([document.fonts.load(`800 100px ${fam}`).then(() => undefined), sleep(700)]).catch(() => undefined);
  };

  /* The name fills the width: measured, never guessed. The phone's size is the stylesheet's own (look.css --ph). */
  let lastW = 0;
  const layout = (force?: boolean) => {
    if (!heroIn || !title) return;
    if (!force && innerWidth === lastW) return;
    lastW = innerWidth;
    const phone = isPhone();
    const cs = getComputedStyle(heroIn);
    const W = heroIn.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    title.style.fontSize = "100px";
    /* the words' own width, whatever box they sit in: one line on a computer, the longer of two on a phone */
    const wide = (el: Element) => {
      const rg = document.createRange();
      rg.selectNodeContents(el);
      return rg.getBoundingClientRect().width;
    };
    const natural = phone ? Math.max(...$$(".ln", title).map(wide)) : wide(title);
    title.style.fontSize = "";
    if (!natural) return;
    /* on a phone the name leaves a little air at its sides, so the phone under it and Krovvi's question in it stand
       above the bottom of the first screen */
    const fs = Math.min(phone ? 132 : 250, (100 * W * (phone ? 0.92 : 0.985)) / natural);
    heroIn.style.setProperty("--fs", `${fs.toFixed(1)}px`);
    if (cap) cap.classList.toggle("solo", heroCta && !phone);
  };

  /* on a computer the phone leans a little toward your pointer */
  const TILT = { x: 0, y: 0, tx: 0, ty: 0, key: "" };
  if (heroDev) {
    parts.push({
      write(dt) {
        if (!fine || reduce) return false;
        TILT.x = follow(TILT.x, TILT.tx, dt, 160);
        TILT.y = follow(TILT.y, TILT.ty, dt, 160);
        const key = TILT.x.toFixed(2) + TILT.y.toFixed(2);
        if (key !== TILT.key) {
          TILT.key = key;
          heroDev.style.transform = `perspective(1800px) rotateX(${TILT.x.toFixed(2)}deg) rotateY(${TILT.y.toFixed(2)}deg)`;
        }
        return Math.abs(TILT.tx - TILT.x) + Math.abs(TILT.ty - TILT.y) > 0.01;
      },
    });
  }
  if (hero && !reduce && fine) {
    on(hero, "pointermove", (e) => {
      const pe = e as PointerEvent;
      TILT.ty = clamp((pe.clientX / innerWidth - 0.5) * 2, -1, 1) * 6;
      TILT.tx = clamp((pe.clientY / innerHeight - 0.5) * 2, -1, 1) * -3;
      kick();
    });
    on(hero, "pointerleave", () => {
      TILT.tx = 0;
      TILT.ty = 0;
      kick();
    });
  }
  /* your pointer on the phone means you are using it: it turns to face you, so its screen is sharp to tap */
  if (heroPh && fine) {
    on(heroPh, "pointerenter", () => {
      TILT.tx = 0;
      TILT.ty = 0;
      kick();
    });
  }
  /* one way to get it at a time: while the first screen's own button shows, the top bar's steps aside */
  if (acta) {
    watch((es) => es.forEach((e) => {
      heroCta = e.isIntersecting;
      if (cap) cap.classList.toggle("solo", heroCta && !isPhone());
    }), { threshold: 0 }).observe(acta);
  }

  /* ---------- the first phone's talk: Krovvi has texted first, you answer with one of its real answers ---------- */
  const PICKS = ["great", "okay", "low"];
  const heroV = heroScr ? $<HTMLVideoElement>("video.sc-v", heroScr) : null;
  const heroE = heroScr ? $<HTMLImageElement>("img.sc-e", heroScr) : null;
  const hotspots = heroScr ? $$<HTMLButtonElement>(".hs", heroScr) : [];
  let heroRun = 0;
  let answered = false;
  /** What you told the first phone, kept on this device: next time, the chat is as you left it. */
  const you = (): string | null => {
    try {
      const t = (JSON.parse(localStorage.getItem("kl-you") || "null") || {}).t;
      return PICKS.includes(t) ? t : null;
    } catch {
      return null;
    }
  };
  const keep = (t: string) => {
    try {
      localStorage.setItem("kl-you", JSON.stringify({ t, at: Date.now() }));
    } catch {
      /* a private window */
    }
  };
  const endOf = (t: string) => {
    const end = `hero-${t}-end`;
    if (!heroE || !hasStillNamed(end)) return false;
    setShot(heroE, end);
    heroE.alt = "Krovvi, the app: your answer and Krovvi's reply.";
    return true;
  };
  const showAnswered = (t: string) => {
    if (!heroScr || !endOf(t)) return;
    heroScr.dataset.show = "e";
    answered = true;
  };
  const answer = (t: string, btn: HTMLElement | null) => {
    if (!heroScr || answered) return;
    answered = true;
    const n = ++heroRun;
    keep(t);
    if (btn) {
      btn.classList.add("down");
      later(() => btn.classList.remove("down"), 160);
    }
    endOf(t);
    const film = `hero-${t}`;
    if (!heroV || !hasFilmNamed(film) || reduce || dirFor(film, true) !== S.theme) {
      heroScr.dataset.show = "e";
      return;
    }
    heroV.dataset.film = film;
    heroV.dataset.src = filmOf(film);
    heroV.preload = "auto";
    heroV.src = heroV.dataset.src;
    const live = () => alive && heroRun === n;
    heroV.onplaying = () => {
      if (live()) heroScr.dataset.show = "v";
    };
    heroV.onended = () => {
      if (live()) heroScr.dataset.show = "e";
    };
    heroV.onerror = () => {
      if (live()) heroScr.dataset.show = "e";
    };
    const p = heroV.play();
    if (p) p.catch(() => {
      if (live()) heroScr.dataset.show = "e";
    });
  };
  /** Back to Krovvi's question, to answer again. */
  const askAgain = () => {
    if (!heroScr) return;
    heroRun++;
    if (heroV && !heroV.paused) heroV.pause();
    heroScr.dataset.show = "a";
    answered = false;
    nudge();
  };
  /* until you answer, the three answers breathe once in turn, so it is clear they are yours to tap */
  let nudged = 0;
  const nudge = () => {
    if (reduce || answered || nudged > 1) return;
    nudged++;
    hotspots.forEach((h, i) =>
      later(() => {
        if (answered) return;
        h.classList.remove("nudge");
        void h.offsetWidth;
        h.classList.add("nudge");
      }, i * 240)
    );
  };
  hotspots.forEach((h) =>
    on(h, "click", (e) => {
      e.stopPropagation();
      answer(h.dataset.pick!, h);
    })
  );
  if (heroScr) {
    on(heroScr, "click", () => {
      if (heroScr.dataset.show === "e" && hotspots.length) askAgain();
    });
  }
  const remembered = you();
  if (remembered) showAnswered(remembered);
  /* Krovvi texts first while you watch: the chat stands as it was last night, then its check-in arrives (the film
     hero-in), and the answers are yours. Not for someone who has answered already, who asked for less motion, or in a
     colour the film was not taken in: they get the chat with the check-in in it at once. */
  /* The page comes with the chat before the check-in in the phone (data-show "b"), and the first screen's own lines
     keep it so only for someone the film is for (home.tsx FIRST_SCREEN). The film is fetched as soon as this runs. */
  if (heroScr && heroV && heroScr.dataset.show === "b") {
    if (remembered || reduce || !hasFilmNamed("hero-in") || dirFor("hero-in", true) !== S.theme) heroScr.dataset.show = "a";
    else {
      heroV.dataset.film = "hero-in";
      heroV.dataset.src = filmOf("hero-in");
      heroV.preload = "auto";
      heroV.src = heroV.dataset.src;
    }
  }
  /** How far into the film hero-in Krovvi's first words land, as a part of its length (read off the film itself). */
  const HERO_LANDS = 0.3;
  const arrive = () => {
    if (!heroScr || !heroV || heroScr.dataset.show !== "b") return false;
    const n = ++heroRun;
    const live = () => alive && heroRun === n;
    let over = false;
    const done = () => {
      if (over || !live()) return;
      over = true;
      heroScr.dataset.show = "a";
      later(nudge, 1100);
      later(nudge, 8000);
    };
    heroV.onplaying = () => {
      if (live() && !over) heroScr.dataset.show = "bv";
    };
    heroV.onended = done;
    heroV.onerror = done;
    /* the phone buzzes on the page as the message lands in it (HERO_LANDS: how far into the film that is) */
    let buzzed = false;
    heroV.ontimeupdate = () => {
      if (buzzed || !live() || !(heroV.duration > 0) || heroV.currentTime / heroV.duration < HERO_LANDS) return;
      buzzed = true;
      if (heroNear) buzz();
    };
    const pl = heroV.play();
    if (pl) pl.catch(done);
    /* a film that has not begun in four seconds is not waited for */
    later(() => {
      if (live() && heroScr.dataset.show === "b") {
        heroV.pause();
        done();
      }
    }, 4000);
    return true;
  };
  /* the phone buzzes on the page when Krovvi texts you: two short shakes, the way a phone does on a table */
  const buzz = () => {
    if (reduce || !heroPh) return;
    const kf = [{ translate: "0 0" }, { translate: "-3px 0", offset: 0.2 }, { translate: "3px 0", offset: 0.4 }, { translate: "-2px 0", offset: 0.6 }, { translate: "2px 0", offset: 0.8 }, { translate: "0 0" }];
    heroPh.animate(kf, { duration: 240, easing: "linear" }).finished.then(() => {
      if (alive) heroPh.animate(kf, { duration: 200, delay: 110, easing: "linear" });
    }).catch(() => {});
  };
  /* the first phone's film plays only while it is near; as you come back up it carries on from where it was */
  let heroNear = true;
  if (heroPh) {
    watch((es) => es.forEach((e) => {
      heroNear = e.isIntersecting;
      if (!heroV) return;
      if (!heroNear && !heroV.paused) heroV.pause();
      else if (heroNear && (heroScr?.dataset.show === "v" || heroScr?.dataset.show === "bv") && heroV.paused && !heroV.ended) heroV.play().catch(() => {});
    }), { rootMargin: "20% 0px" }).observe(heroPh);
  }

  /* what the next parts fetch once the first screen has made its entrance (set below) */
  let afterEntrance = () => {};
  /* The opening is the first screen's own: the name rises letter by letter, the phone stands up in front of it, the
     top bar drops in, all from a few lines that stand right under the first screen in the page (home.tsx FIRST_SCREEN),
     so none of it waits for this script. Here it is only made sure of (a page with no such lines), and what comes
     after it is timed from when it began. */
  if (hero && title && heroPh) {
    (async () => {
      const began = (window as Window & { __klIn?: number }).__klIn;
      if (began === undefined) await face();
      if (!alive) return;
      layout(true);
      de.classList.add("k-on");
      if (began === undefined) await sleep(reduce ? 0 : 180);
      de.classList.add("k-up", "k-in");
      kick();
      /* the phone takes a little over a second to stand: what follows waits for that, however long ago it began */
      await sleep(reduce ? 0 : Math.max(0, 1500 - (began === undefined ? 0 : performance.now() - began)));
      /* its check-in arrives as you watch; where there is no film of that, the phone buzzes as if it just had */
      if (!arrive()) {
        if (!remembered && heroNear) buzz();
        later(nudge, 2400);
        later(nudge, 9000);
      }
      await sleep(900);
      afterEntrance();
    })();
  } else {
    de.classList.add("k-in");
  }
  if (document.fonts) {
    const fl = () => layout(true);
    document.fonts.addEventListener("loadingdone", fl);
    offs.push(() => document.fonts.removeEventListener("loadingdone", fl));
  }
  on(window, "resize", () => layout());

  /* ---------- the sheets: as a part slides up over the one before, that one steps back a little and dims ---------- */
  type Back = { sheet: HTMLElement; back: HTMLElement; shade: HTMLElement | null; p: number; key: string };
  const backs: Back[] = [];
  const stepsBack = (sheet: HTMLElement | null, back: HTMLElement | null) => {
    if (!sheet || !back || reduce) return;
    backs.push({ sheet, back, shade: $(":scope > .shade", back), p: 0, key: "" });
  };
  parts.push({
    read() {
      const vh = innerHeight;
      /* on a phone the page simply scrolls: a part is never held back under the next */
      const still = isPhone();
      for (const b of backs) b.p = still ? 0 : clamp(1 - b.sheet.getBoundingClientRect().top / vh);
    },
    write() {
      for (const b of backs) {
        const key = b.p.toFixed(3);
        if (key === b.key) continue;
        b.key = key;
        /* it falls behind by a part of the scroll: the sheet is in front, moving faster */
        b.back.style.transform = b.p > 0 ? `translate3d(0, ${(b.p * innerHeight * 0.3).toFixed(1)}px, 0)` : "";
        if (b.shade) b.shade.style.opacity = (b.p * 0.55).toFixed(3);
      }
      return false;
    },
  });

  /* ---------- 2. a friend first: one phone plays the app's own moments one after another, the way stories play on a
     phone. A mark for each fills as its film runs; a tap goes on, a tap on the left goes back, a hold waits. Nothing
     here follows the scroll: it starts when it is seen and stops when it is not ---------- */
  const fr = $("#friend");
  const st = $("#st");
  const stPh = $("#stPh");
  const stBars = $("#stBars");
  const stHl = stBars ? $(".st-hl", stBars) : null;
  const SW = $$("#stWords .sw");
  const SCR = stPh ? $$(".sc", stPh) : [];
  const TABS = stBars ? $$<HTMLButtonElement>("button", stBars) : [];
  const FILL = TABS.map((t) => $("i b", t));
  stepsBack(fr, heroIn);
  /* the first moment is fetched in a quiet moment once the first screen has made its entrance; each next one while
     the one before it plays. Nothing loads while you scroll */
  afterEntrance = () => quiet(() => warm(SCR[0]));
  /* How long a moment stands once its film has ended, and how long one stands in all when no film plays (a phone in
     Low Power Mode plays none: the moment's last picture stands, and the marks still move on). */
  const ST_REST = 1900;
  const ST_STILL = 5600;
  const ST = { at: -1, seen: false, held: false, played: false, t: 0, rest: 0, wait: 0, key: "", last: 0 };
  const hlTo = (i: number) => {
    const b = TABS[i];
    if (!stHl || !b) return;
    stHl.style.translate = `${b.offsetLeft}px 0`;
    stHl.style.width = `${b.offsetWidth}px`;
  };
  const stFill = (p: number) => {
    const key = `${ST.at}:${p.toFixed(3)}`;
    if (key === ST.key) return;
    ST.key = key;
    const b = FILL[ST.at];
    if (b) b.style.transform = `scaleX(${p.toFixed(4)})`;
    if (stHl) stHl.style.setProperty("--p", p.toFixed(4));
  };
  const stTo = (to: number, dir?: "fwd" | "back") => {
    const n = SCR.length;
    if (!n) return;
    const i = ((to % n) + n) % n;
    const from = ST.at;
    ST.at = i;
    ST.played = false;
    ST.t = 0;
    ST.rest = 0;
    ST.wait = 0;
    if (stPh) stPh.dataset.dir = dir ?? (i >= from ? "fwd" : "back");
    SW.forEach((w, k) => w.classList.toggle("on", k === i));
    TABS.forEach((t, k) => {
      t.classList.toggle("on", k === i);
      t.classList.toggle("done", k < i);
      t.setAttribute("aria-selected", k === i ? "true" : "false");
    });
    FILL.forEach((b, k) => {
      if (b && k !== i) b.style.transform = "";
    });
    hlTo(i);
    stFill(0);
    SCR.forEach((sc, k) => {
      sc.classList.toggle("on", k === i);
      sc.classList.toggle("was", k < i);
      if (k !== i) holdScene(sc);
    });
    /* the same moment asked for again starts again; a new one gets a beat to slide in first */
    if (from === i) SCR[i].dataset.show = "a";
    later(() => {
      if (ST.at === i && ST.seen && !ST.held) playScene(SCR[i]);
    }, reduce ? 0 : from < 0 ? 520 : from === i ? 60 : 380);
    quiet(() => warm(SCR[(i + 1) % n]));
    kick();
  };
  if (st && stPh && SCR.length) {
    parts.push({
      write() {
        /* someone who asked for less motion moves through the moments by their own taps: nothing goes on by itself */
        if (ST.at < 0 || !ST.seen || ST.held || reduce) {
          ST.last = 0;
          return false;
        }
        /* time by the clock, not by frames: a phone that draws few frames must not wait longer for the next moment */
        const now = performance.now();
        const dt = ST.last ? Math.min(250, now - ST.last) : 0;
        ST.last = now;
        const sc = SCR[ST.at];
        const v = filmIn(sc);
        const show = sc.dataset.show;
        if (show === "v" && v && v.duration > 0) {
          /* the film is running: the mark is the film's own place */
          ST.played = true;
          stFill(Math.min(0.999, v.currentTime / v.duration));
        } else if (show === "e") {
          if (ST.played) {
            /* it has ended: its last moment stands for a beat, then the next */
            ST.rest += dt;
            stFill(1);
            if (ST.rest >= ST_REST) stTo(ST.at + 1, "fwd");
          } else {
            /* no film played: the picture stands, and the mark counts its time */
            ST.t += dt;
            stFill(Math.min(1, ST.t / ST_STILL));
            if (ST.t >= ST_STILL) stTo(ST.at + 1, "fwd");
          }
        } else {
          /* waiting for its film: after six seconds of nothing its last moment is shown and time moves on */
          ST.wait += dt;
          if (ST.wait > 6000) {
            holdScene(sc);
            sc.dataset.show = "e";
          }
        }
        return true;
      },
    });
    /* seen: it plays; out of sight: it waits where it was */
    watch((es) => es.forEach((e) => {
      if (e.intersectionRatio > 0.12) st.classList.add("in");
      const seen = e.intersectionRatio >= 0.45;
      if (seen === ST.seen) return;
      ST.seen = seen;
      if (!seen) {
        if (ST.at >= 0) {
          const v = filmIn(SCR[ST.at]);
          if (v && !v.paused) v.pause();
        }
        return;
      }
      if (ST.at < 0) stTo(0, "fwd");
      else {
        const sc = SCR[ST.at];
        if (sc.dataset.show === "v") resumeScene(sc);
        else if (sc.dataset.show === "a") playScene(sc);
        kick();
      }
    }), { threshold: [0, 0.12, 0.45, 0.6] }).observe(st);
    TABS.forEach((b, i) =>
      on(b, "click", () => {
        press(b);
        stTo(i);
      })
    );
    /* the phone itself: a quick tap goes on (its left third goes back); a finger held on it holds the moment */
    const zone = (el: HTMLElement | null, step: number) => {
      if (!el) return;
      let downAt = 0;
      let x0 = 0;
      let y0 = 0;
      let holdT = 0;
      const letGo = () => {
        window.clearTimeout(holdT);
        downAt = 0;
        if (!ST.held) return;
        ST.held = false;
        const sc = SCR[ST.at];
        if (sc?.dataset.show === "v") resumeScene(sc);
        kick();
      };
      on(el, "pointerdown", (e) => {
        const pe = e as PointerEvent;
        downAt = performance.now();
        x0 = pe.clientX;
        y0 = pe.clientY;
        window.clearTimeout(holdT);
        holdT = later(() => {
          if (!downAt || ST.at < 0) return;
          ST.held = true;
          const v = filmIn(SCR[ST.at]);
          if (v && !v.paused) v.pause();
        }, 240);
      });
      on(el, "pointerup", (e) => {
        const pe = e as PointerEvent;
        const quick = downAt > 0 && performance.now() - downAt < 320 && Math.hypot(pe.clientX - x0, pe.clientY - y0) < 12;
        const was = ST.held;
        letGo();
        if (quick && !was) stTo(ST.at + step, step > 0 ? "fwd" : "back");
      });
      on(el, "pointercancel", letGo);
      on(el, "pointerleave", letGo);
      /* from the keys a button answers with a click that no pointer made */
      on(el, "click", (e) => {
        if ((e as MouseEvent).detail === 0) stTo(ST.at + step, step > 0 ? "fwd" : "back");
      });
      on(el, "contextmenu", (e) => e.preventDefault());
    };
    zone($("#stPrev"), -1);
    zone($("#stNext"), 1);
    on(window, "resize", () => hlTo(Math.max(0, ST.at)));
    if (document.fonts) document.fonts.ready.then(() => alive && hlTo(Math.max(0, ST.at))).catch(() => {});
    hlTo(0);
  }

  /* ---------- 3. it plays: the row of games moves sideways as you scroll down past it ---------- */
  const plRail = $("#plRail");
  const plRow = $("#plRow");
  const PL = { x: 0, key: "" };
  if (plRail && plRow && !reduce) {
    parts.push({
      read() {
        /* on a phone the row is swiped by hand */
        if (isPhone()) {
          PL.x = 0;
          return;
        }
        const r = plRail.getBoundingClientRect();
        const vh = innerHeight;
        const p = clamp((vh - r.top) / (vh + r.height));
        const room = Math.max(0, plRow.scrollWidth - innerWidth);
        /* it starts a little in from the right, and ends with its last game in view */
        PL.x = innerWidth * 0.12 - p * (room + innerWidth * 0.12);
      },
      write() {
        const key = PL.x.toFixed(1);
        if (key !== PL.key) {
          PL.key = key;
          plRow.style.transform = PL.x ? `translate3d(${key}px, 0, 0)` : "";
        }
        return false;
      },
    });
  }

  /* a row that is tapped is also chosen from the keys: Return or Space does what a tap does */
  const byKey = (e: Event) => {
    const ke = e as KeyboardEvent;
    if (ke.key !== "Enter" && ke.key !== " ") return;
    ke.preventDefault();
    (ke.currentTarget as HTMLElement).click();
  };

  /* ---------- 4. just say it: the chat is the page itself scrolling inside the phone; the words beside it follow ---------- */
  const say = $("#chat");
  const sayFeed = $("#sayFeed");
  const sayNow = $("#sayNow");
  const sayIndex = $("#sayIndex");
  const siHl = sayIndex ? $(".si-hl", sayIndex) : null;
  const XS = sayFeed ? $$("li[data-x]", sayFeed) : [];
  const SN = sayNow ? $$(".sn", sayNow) : [];
  const SI = sayIndex ? $$("li", sayIndex) : [];
  stepsBack(say, $("#plIn"));
  let sayCur = -1;
  let sayWant = 0;
  const sayTo = (i: number) => {
    if (i === sayCur) return;
    sayCur = i;
    SN.forEach((el, k) => {
      el.classList.toggle("on", k === i);
      el.classList.toggle("was", k < i);
    });
    SI.forEach((el, k) => el.classList.toggle("on", k === i));
    const li = SI[i];
    if (siHl && li) {
      siHl.style.translate = `0 ${li.offsetTop}px`;
      siHl.style.width = `${li.offsetWidth}px`;
    }
    /* the card in front moves as it does in the app (a step ticked, a glass added, a timer running): its film plays
       once over its picture and stays at its end; the others go back to their pictures */
    XS.forEach((x, k) => {
      const v = x.querySelector("video") as HTMLVideoElement | null;
      if (!v) return;
      if (k !== i) {
        if (!v.paused) v.pause();
        x.classList.remove("playing");
        return;
      }
      if (reduce || !v.dataset.src || (v.dataset.film && dirFor(v.dataset.film, true) !== S.theme)) return;
      if (!v.getAttribute("src")) {
        v.preload = "auto";
        v.src = v.dataset.src;
      }
      later(() => {
        if (sayCur !== i || !alive) return;
        v.onplaying = () => {
          if (sayCur === i) x.classList.add("playing");
        };
        try {
          v.currentTime = 0;
        } catch {
          /* not loaded yet: it starts at its beginning anyway */
        }
        v.play().catch(() => {});
      }, 650);
    });
  };
  if (say && XS.length) {
    parts.push({
      read() {
        /* the exchange in front is the one nearest the middle of the screen */
        const mid = innerHeight * 0.5;
        let best = 0;
        let dist = Infinity;
        XS.forEach((li, i) => {
          const r = li.getBoundingClientRect();
          /* one a phone does not show has no place on the page */
          if (!r.height) return;
          const d = Math.abs(r.top + r.height / 2 - mid);
          if (d < dist) {
            dist = d;
            best = i;
          }
        });
        sayWant = best;
      },
      write() {
        sayTo(sayWant);
        return false;
      },
    });
    SI.forEach((li, i) => {
      on(li, "click", () => {
        const x = XS[i];
        if (!x) return;
        const r = x.getBoundingClientRect();
        scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: reduce ? "auto" : "smooth" });
      });
      on(li, "keydown", byKey);
    });
    on(window, "resize", () => {
      sayCur = -1;
      kick();
    });
  }

  /* ---------- 5. the whole picture: a deck of the apps' own pages; scrolling deals the next, and its ground and name follow ---------- */
  const ap = $("#apps");
  const apTrack = $("#apTrack");
  const apPin = $("#apPin");
  const apDeck = $("#apDeck");
  const apCards = apDeck ? $$(".ap-card", apDeck) : [];
  const apVeils = apCards.map((c) => $(".veil", c));
  const apTones = $$("#apTones i");
  const AN = $$("#apNames .an");
  const AD = $$("#apDots li");
  const M = apCards.length;
  const AP = { pos: 0, key: "", cur: -1, w: 0, peek: 0, tone: [] as string[], shown: [] as boolean[] };
  /** How long the last app stands at the end, in stretches of the scroll (the others hold 0.38 of theirs). */
  const AP_REST = 0.45;
  const apMeasure = () => {
    /* a card's width and how far the next one shows from behind it, in px: both are the stylesheet's own */
    AP.w = apCards[0]?.offsetWidth ?? 0;
    AP.peek = apDeck ? parseFloat(getComputedStyle(apDeck).getPropertyValue("--peek")) || (apDeck.offsetWidth - AP.w) / 3 : 0;
    if (apDeck && !(AP.peek > 0)) AP.peek = Math.max(0, (apDeck.offsetWidth - AP.w) / 3);
    AP.key = "";
  };
  const apTo = (i: number) => {
    if (i === AP.cur) return;
    AP.cur = i;
    AN.forEach((el, k) => {
      el.classList.toggle("on", k === i);
      el.classList.toggle("was", k < i);
    });
    AD.forEach((el, k) => el.classList.toggle("on", k === i));
  };
  /* where the deck stands for a place between two apps: every card's place, turn, size and dimness */
  const deal = (pos: number) => {
    for (let i = 0; i < M; i++) {
      const card = apCards[i];
      const d = i - pos;
      const seen = d > -1.02 && d < 3.7;
      if (!seen) {
        if (AP.shown[i] !== false) {
          AP.shown[i] = false;
          card.style.opacity = "0";
          card.style.pointerEvents = "none";
        }
        continue;
      }
      AP.shown[i] = true;
      let x: number;
      let y = 0;
      let turn: number;
      let size: number;
      let o = 1;
      let veil = 0;
      if (d >= 0) {
        /* waiting behind: each a step to the right, a little smaller, a little turned, a little dimmer */
        const k = Math.min(d, 3);
        x = k * AP.peek * 1.18;
        turn = k * 1.6;
        size = 1 - k * 0.07;
        veil = k * 0.2;
        if (d > 3) o = clamp(1 - (d - 3) / 0.6);
      } else {
        /* dealt: off to the left with a turn of the wrist, gone before it would be in the words' way */
        const t = -d;
        x = -t * AP.w * 1.3;
        y = t * AP.w * 0.1;
        turn = -t * 12;
        size = 1 - t * 0.04;
        o = clamp(1 - (t - 0.3) / 0.5);
      }
      card.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${turn.toFixed(2)}deg) scale(${size.toFixed(4)})`;
      card.style.opacity = o.toFixed(3);
      card.style.pointerEvents = Math.abs(d) < 0.5 ? "auto" : "none";
      const v = apVeils[i];
      if (v) v.style.opacity = veil.toFixed(3);
    }
    /* each app's ground, the one in front over the one before */
    for (let i = 0; i < apTones.length; i++) {
      const o = i === 0 ? "1" : clamp(pos - (i - 1)).toFixed(3);
      if (AP.tone[i] !== o) {
        AP.tone[i] = o;
        apTones[i].style.opacity = o;
      }
    }
  };
  /* On a phone nothing is dealt by the scroll (script that follows a phone's scroll trails behind it and shakes): the
     deck deals itself while it is seen, a tap deals the next, and a finger drawn across it moves the cards themselves. */
  const DK = { to: 0, from: 0, t: 1, dur: 780, seen: false, idle: 0, wait: 2600, down: false, drag: false, x0: 0, p0: 0, lx: 0, lt: 0, v: 0, dropped: 0, last: 0 };
  const DK_EVERY = 3300;
  const dealTo = (i: number, yours?: boolean) => {
    const to = ((i % M) + M) % M;
    DK.from = AP.pos;
    DK.to = to;
    DK.t = 0;
    /* back to the first from the last is a longer way: the whole deck comes back */
    DK.dur = Math.abs(to - AP.pos) > 1.5 ? 1150 : 780;
    DK.idle = 0;
    /* after a move of yours it waits longer before it goes on by itself */
    DK.wait = yours ? 7000 : DK_EVERY;
    kick();
  };
  if (ap && apTrack && apPin && apDeck && M) {
    stepsBack($("#get"), apPin);
    const ease = (t: number) => t * t * (3 - 2 * t);
    parts.push({
      read() {
        if (isPhone()) return;
        const r = apTrack.getBoundingClientRect();
        const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
        /* each app holds for a part of its stretch, then the deck deals the next over the rest; the last one holds
           too (AP_REST of a stretch), so it stands whole on its own ground before the part moves on */
        const seg = Math.min(M - 1, p * (M - 1 + AP_REST));
        const i = Math.min(M - 2, Math.floor(seg));
        AP.pos = M > 1 ? i + ease(clamp((seg - i - 0.38) / 0.62)) : 0;
      },
      write(dt) {
        let more = false;
        if (isPhone()) {
          if (!DK.drag && DK.t < 1) {
            DK.t = Math.min(1, DK.t + dt / DK.dur);
            /* it leaves fast and settles slowly, as a dealt card does */
            AP.pos = DK.from + (DK.to - DK.from) * (1 - Math.pow(1 - DK.t, 3.2));
            more = DK.t < 1;
          } else if (DK.seen && !DK.down && !reduce) {
            /* the wait before it deals by itself is counted by the clock, not by frames */
            const now = performance.now();
            DK.idle += DK.last ? Math.min(250, now - DK.last) : 0;
            DK.last = now;
            if (DK.idle >= DK.wait) dealTo(Math.round(AP.pos) + 1);
            more = true;
          } else DK.last = 0;
          /* while it is seen and no finger is on it, the frames go on: a deal that has just ended must be followed by
             the wait for the next one (the loop used to stop on a deal's last frame, and the deck then stood still
             until something else woke it) */
          if (DK.seen && !DK.down && !reduce) more = true;
        }
        const key = AP.pos.toFixed(4);
        if (key !== AP.key) {
          AP.key = key;
          if (!AP.w) apMeasure();
          deal(reduce ? Math.round(AP.pos) : AP.pos);
        }
        apTo(clamp(Math.round(AP.pos), 0, M - 1));
        return more;
      },
    });
    /* a finger on the deck: the cards move with it, one card's width for one card; past either end it gives a little */
    const give = (x: number) => 0.32 * (1 - Math.exp(-x * 2.4));
    on(apDeck, "pointerdown", (e) => {
      const pe = e as PointerEvent;
      if (!isPhone() || (pe.pointerType === "mouse" && pe.button !== 0)) return;
      DK.down = true;
      DK.drag = false;
      DK.x0 = pe.clientX;
      DK.p0 = AP.pos;
      DK.lx = pe.clientX;
      DK.lt = performance.now();
      DK.v = 0;
    });
    on(apDeck, "pointermove", (e) => {
      if (!DK.down) return;
      const pe = e as PointerEvent;
      const dx = pe.clientX - DK.x0;
      if (!DK.drag) {
        if (Math.abs(dx) < 8) return;
        DK.drag = true;
        DK.t = 1;
        DK.p0 = AP.pos;
        DK.x0 = pe.clientX;
        try {
          apDeck.setPointerCapture(pe.pointerId);
        } catch {
          /* a pointer that is already gone */
        }
        return;
      }
      const now = performance.now();
      DK.v = (pe.clientX - DK.lx) / Math.max(1, now - DK.lt);
      DK.lx = pe.clientX;
      DK.lt = now;
      let pos = DK.p0 - dx / Math.max(1, AP.w * 0.82);
      if (pos < 0) pos = -give(-pos);
      else if (pos > M - 1) pos = M - 1 + give(pos - (M - 1));
      AP.pos = pos;
      kick();
    });
    const drop = () => {
      if (!DK.down) return;
      DK.down = false;
      kick();
      if (!DK.drag) return;
      DK.drag = false;
      DK.dropped = performance.now();
      /* a flick goes one on the way it was going; a slow draw goes to whichever card is nearer */
      const flick = Math.abs(DK.v) > 0.3 ? (DK.v < 0 ? 1 : -1) : 0;
      const to = flick > 0 ? Math.ceil(AP.pos - 0.04) : flick < 0 ? Math.floor(AP.pos + 0.04) : Math.round(AP.pos);
      const i = clamp(to, 0, M - 1);
      DK.from = AP.pos;
      DK.to = i;
      DK.t = 0;
      DK.dur = 620;
      DK.idle = 0;
      DK.wait = 7000;
      kick();
    };
    on(apDeck, "pointerup", drop);
    on(apDeck, "pointercancel", drop);
    /* a finger that comes off outside the deck has still come off */
    on(window, "pointerup", drop);
    on(window, "pointercancel", drop);
    watch((es) => es.forEach((e) => {
      DK.seen = e.intersectionRatio >= 0.5;
      if (DK.seen) kick();
    }), { threshold: [0, 0.5] }).observe(apPin);
    const toApp = (i: number) => {
      const r = apTrack.getBoundingClientRect();
      const p = M > 1 ? (i + 0.1) / (M - 1 + AP_REST) : 0;
      scrollTo({ top: scrollY + r.top + clamp(p) * (r.height - innerHeight), behavior: reduce ? "auto" : "smooth" });
    };
    AD.forEach((li, i) => {
      on(li, "click", () => (isPhone() ? dealTo(i, true) : toApp(i)));
      on(li, "keydown", byKey);
    });
    /* a tap on the card in front deals the next one (a finger that has just let a card go is not a tap) */
    apCards.forEach((c) =>
      on(c, "click", () => {
        if (!isPhone()) return toApp(Math.min(M - 1, AP.cur + 1));
        if (performance.now() - DK.dropped > 350) dealTo(AP.cur + 1, true);
      })
    );
    watch((es) => es.forEach((e) => {
      if (e.isIntersecting) ap.classList.add("in");
    }), { threshold: 0.3 }).observe(apPin);
    on(window, "resize", () => {
      apMeasure();
      /* turned to a phone's width or back: the deck stands on a whole card, wherever the scroll had it */
      if (isPhone()) {
        AP.pos = clamp(Math.round(AP.pos), 0, M - 1);
        DK.t = 1;
      }
      kick();
    });
  }

  /* ---------- 6. the end: the phone on a dark stage under one white light, celebrating your news ---------- */
  const lt = $("#get");
  const ltRoom = $("#ltRoom");
  const ltStage = $("#ltStage");
  const ltAim = $("#ltAim");
  const ltScr = $("#ltScr");
  /* With a mouse it drifts a little toward your pointer, in flat moves only, so its screen stays sharp; at rest it sits
     on whole screen pixels, where text is crispest. On its own it floats (home.css ltfloat). */
  const AIM = { x: 0, y: 0, tx: 0, ty: 0, key: "" };
  if (lt && ltRoom && ltStage && ltAim) {
    parts.push({
      write(dt) {
        if (!fine || reduce) return false;
        AIM.x = follow(AIM.x, AIM.tx, dt, 320);
        AIM.y = follow(AIM.y, AIM.ty, dt, 320);
        const moving = Math.abs(AIM.tx - AIM.x) + Math.abs(AIM.ty - AIM.y) > 0.05;
        const dpr = devicePixelRatio || 1;
        const px = (v: number) => (moving ? v : Math.round(v * dpr) / dpr).toFixed(2);
        const key = `${px(AIM.x)},${px(AIM.y)}`;
        if (key !== AIM.key) {
          AIM.key = key;
          ltAim.style.transform = `translate3d(${px(AIM.x)}px, ${px(AIM.y)}px, 0)`;
        }
        return moving;
      },
    });
    if (fine && !reduce) {
      on(ltRoom, "pointermove", (e) => {
        const pe = e as PointerEvent;
        const r = ltStage.getBoundingClientRect();
        AIM.tx = clamp((pe.clientX - (r.left + r.width / 2)) / (innerWidth / 2), -1, 1) * 14;
        AIM.ty = clamp((pe.clientY - (r.top + r.height / 2)) / (innerHeight / 2), -1, 1) * 8;
        kick();
      });
      on(ltRoom, "pointerleave", () => {
        AIM.tx = 0;
        AIM.ty = 0;
        kick();
      });
    }
    /* its film (their big news, celebrated) is fetched while you are in the part before, and plays from its beginning every time you arrive */
    if (ap) watch((es) => {
      if (es[0].isIntersecting) quiet(() => warm(ltScr));
    }).observe(ap);
    watch((es) => es.forEach((e) => {
      if (e.isIntersecting) playScene(ltScr);
      else holdScene(ltScr);
    }), { threshold: 0.5 }).observe(ltStage);
    watch((es) => es.forEach((e) => lt.classList.toggle("in", e.isIntersecting)), { threshold: 0.35 }).observe(ltRoom);
  }

  /* ---------- the foot: the name as big as the page; its letters lean up toward your pointer, or jump when tapped ---------- */
  const ft = $("#ft");
  const giant = $("#ftGiant");
  const gRow = giant ? $(".ftg-row", giant) : null;
  /* A2's units, so the springs feel the same: a letter's box is 320 tall */
  const FONT = 400;
  const GH = FONT * 0.8;
  type L = { g: HTMLElement; cx: number; w: number; y: number; v: number; s: number; vs: number; hold: boolean };
  const letters: L[] = giant ? $$<HTMLElement>(".ftl", giant).map((g) => ({ g, cx: 0, w: 1, y: 0, v: 0, s: 1, vs: 0, hold: false })) : [];
  /* each letter's middle and width across the row, in px, measured: the letters are the font's own, and they change
     size with the page (a transform never moves offsetLeft, so the springs do not disturb it) */
  const measureGiant = () =>
    letters.forEach((L) => {
      L.cx = L.g.offsetLeft + L.g.offsetWidth / 2;
      L.w = Math.max(1, L.g.offsetWidth);
    });
  if (letters.length) {
    measureGiant();
    on(window, "resize", measureGiant);
    if (document.fonts) document.fonts.ready.then(measureGiant).catch(() => {});
  }
  const placeLetter = (L: L) => {
    L.g.style.transform = `translate3d(0, ${((L.y / GH) * 100).toFixed(3)}%, 0) scale(${L.s.toFixed(4)})`;
  };
  const FT = { on: false, px: null as number | null };
  if (giant && ft && letters.length) {
    parts.push({
      write(dt) {
        if (!FT.on) return false;
        const sec = Math.min(dt, 34) / 1000;
        let moving = false;
        letters.forEach((L) => {
          /* a letter waiting for its turn stays where it is, out of sight */
          if (L.hold) return;
          let ty = 0;
          let ts = 1;
          if (FT.px !== null) {
            const f = Math.max(0, 1 - Math.abs(FT.px - L.cx) / (L.w * 1.35));
            const k = f * f * (3 - 2 * f);
            ty = -k * FONT * 0.12;
            ts = 1 + k * 0.05;
          }
          /* a real spring per letter, in small steps so it stays smooth at any frame rate */
          for (let n = 0; n < 2; n++) {
            const h = sec / 2;
            L.v += (220 * (ty - L.y) - 20 * L.v) * h;
            L.y += L.v * h;
            L.vs += (260 * (ts - L.s) - 22 * L.vs) * h;
            L.s += L.vs * h;
          }
          if (Math.abs(ty - L.y) > 0.05 || Math.abs(L.v) > 0.05 || Math.abs(ts - L.s) > 0.0005 || Math.abs(L.vs) > 0.001) moving = true;
          placeLetter(L);
        });
        return moving;
      },
    });
    /* the pointer only on a mouse or trackpad; a finger scrolling past must never set things moving */
    if (fine) {
      on(ft, "pointermove", (e) => {
        const pe = e as PointerEvent;
        const g = (gRow ?? giant).getBoundingClientRect();
        FT.px = pe.clientY > g.top - g.height * 0.3 && pe.clientY < g.bottom + 20 ? pe.clientX - g.left : null;
        kick();
      });
      on(ft, "pointerleave", () => {
        FT.px = null;
        kick();
      });
    }
    on(giant, "click", (e) => {
      const g = (e.target as Element).closest(".ftl") as HTMLElement | null;
      if (!g || reduce) return;
      const L = letters[+g.dataset.i!];
      if (!L) return;
      L.v -= FONT * 2.4;
      L.vs += 1;
      kick();
    });
    watch((es) => es.forEach((e) => {
      FT.on = e.isIntersecting;
      if (!e.isIntersecting) return;
      if (!giant.classList.contains("on")) {
        /* the letters come up one after another, each settling on its own spring; until its turn each waits, hidden,
           just below its place */
        if (!reduce)
          letters.forEach((L, i) => {
            L.hold = true;
            L.y = FONT * 0.45;
            L.v = 0;
            L.s = 0.92;
            placeLetter(L);
            L.g.classList.add("wait");
            later(() => {
              L.hold = false;
              L.v = -FONT * 1.1;
              L.g.classList.remove("wait");
              kick();
            }, 80 + i * 75);
          });
        giant.classList.add("on");
      }
      kick();
    }), { threshold: 0.15 }).observe(giant);
  }

  /* ---------- the top bar's state, and the page's own links ---------- */
  const NAV = { dark: false, small: false, cur: null as HTMLElement | null, tint: "", tintWas: null as string | null };
  paintHooks.push(() => {
    NAV.tintWas = null;
    kick();
  });
  const darkTops = $$("[data-mode='dark']");
  /* each link of the top bar, and the part of the page it stands for */
  const NAVS = capA.map((a) => ({ a, part: a.dataset.go ? document.getElementById(a.dataset.go) : null })).filter((n) => n.part);
  parts.push({
    read() {
      const vh = innerHeight;
      NAV.small = scrollY > 30;
      /* dark while a night part is under the bar */
      NAV.dark = darkTops.some((d) => {
        const r = d.getBoundingClientRect();
        return r.top < 40 && r.bottom > 40;
      });
      NAV.cur = null;
      for (const n of NAVS) {
        const r = n.part!.getBoundingClientRect();
        if (r.top < vh * 0.5 && r.bottom > vh * 0.5) NAV.cur = n.a;
      }
      /* what the page is under the middle of the screen: the apps' part on the ground of the app in front, a night
         part, or the light page */
      NAV.tint = "";
      const mid = vh * 0.5;
      if (ap) {
        const r = ap.getBoundingClientRect();
        if (r.top < mid && r.bottom > mid) NAV.tint = `app${Math.max(0, AP.cur)}`;
      }
      if (!NAV.tint)
        for (const d of darkTops) {
          const r = d.getBoundingClientRect();
          if (r.top < mid && r.bottom > mid) NAV.tint = "night";
        }
    },
    write() {
      if (cap) {
        cap.classList.toggle("dark", NAV.dark);
        cap.classList.toggle("small", NAV.small);
      }
      /* Whatever shows past the page's edges takes the colour of the part you are in (an iPhone's bars take the page's
         own colour): night over a night part, an app's ground over the apps, the light page elsewhere. Changing it
         redraws the whole screen, so it waits for a pause in your scrolling. */
      if (NAV.tint !== NAV.tintWas) {
        const tint = (NAV.tintWas = NAV.tint);
        quiet(() => {
          if (NAV.tint !== tint) return;
          const from = tint.startsWith("app") ? (apTones[Number(tint.slice(3))] ?? ap) : tint === "night" ? (fr ?? lt ?? ft) : null;
          const colour = from ? getComputedStyle(from).backgroundColor : "";
          de.style.backgroundColor = colour;
          const m = tintMeta();
          if (m) m.content = colour || getComputedStyle(de).getPropertyValue("--bg2").trim();
        });
      }
      if (NAV.cur !== curA) {
        curA = NAV.cur;
        capA.forEach((a) => a.classList.toggle("cur", a === curA));
        if (!hoverA) pillTo(curA);
      }
      return false;
    },
  });
  on(document, "click", (e) => {
    const me = e as MouseEvent;
    if (me.defaultPrevented || me.button !== 0 || me.metaKey || me.ctrlKey || me.shiftKey || me.altKey) return;
    const el = me.target as Element;
    const top = el.closest('a[href="#top"]') as HTMLElement | null;
    if (top && root.contains(top)) {
      me.preventDefault();
      /* the line at the very bottom flicks up first, the way you swipe home on a phone */
      const line = top.classList.contains("ft-home") ? $("i", top) : null;
      if (!reduce && line) line.animate([{ transform: "none" }, { transform: "translateY(-16px) scaleX(.86)", offset: 0.38 }, { transform: "none" }], { duration: 560, easing: CALM });
      scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      return;
    }
    const a = el.closest("[data-go]") as HTMLElement | null;
    if (!a || !root.contains(a)) return;
    const part = a.dataset.go ? document.getElementById(a.dataset.go) : null;
    if (!part) return;
    me.preventDefault();
    /* a part that slides up over the one before starts a little under its own top edge */
    scrollTo({ top: scrollY + part.getBoundingClientRect().top + (part.classList.contains("sheet") ? 2 : 0), behavior: reduce ? "auto" : "smooth" });
  });

  /* ---------- set it all up ---------- */
  apMeasure();
  const settle = () => {
    if (!alive) return;
    layout(true);
    apMeasure();
    sayCur = -1;
    hlTo(Math.max(0, ST.at));
    kick();
  };
  if (document.fonts) document.fonts.ready.then(settle).catch(() => {});
  else settle();
  paint();
  kick();

  return () => {
    for (const f of offs.splice(0)) {
      try {
        f();
      } catch {
        /* already gone */
      }
    }
  };
}
