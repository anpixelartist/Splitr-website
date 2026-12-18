// ── Site config: change these in one place ───────────────────────────────────
// appUrl:  where the Splitr web app is deployed (Firebase Hosting).
// mcpUrl:  the AI connector's endpoint (Cloudflare Worker + /mcp).
// connectorLive: set to false to show "In development" badges and callouts
//                instead of "Available", e.g. during an outage.
const SPLITR = {
  appUrl: 'https://splitr-bills.web.app',
  repoUrl: 'https://github.com/anpixelartist/Splitr',
  mcpUrl: 'https://splitr-mcp.splitr.workers.dev/mcp',
  connectorLive: true,
  statsUrl: 'https://splitr-stats.splitr.workers.dev/e',
};

const issues = `${SPLITR.repoUrl}/issues/new`;
const LINKS = {
  app: SPLITR.appUrl,
  repo: SPLITR.repoUrl,
  bug: `${issues}?labels=bug&title=${encodeURIComponent('Bug: ')}`,
  feature: `${issues}?labels=enhancement&title=${encodeURIComponent('Idea: ')}`,
  question: `${issues}?labels=question&title=${encodeURIComponent('Question: ')}`,
  security: `${SPLITR.repoUrl}/security/advisories/new`,
  deployment: `${SPLITR.repoUrl}/blob/main/DEPLOYMENT.md`,
  rules: `${SPLITR.repoUrl}/blob/main/firestore.rules`,
  license: `${SPLITR.repoUrl}/blob/main/LICENSE`,
  mcpReadme: `${SPLITR.repoUrl}/blob/main/mcp/README.md`,
};

// <a data-link="app"> gets its href from LINKS
document.querySelectorAll('[data-link]').forEach((a) => {
  const href = LINKS[a.dataset.link];
  if (href) a.href = href;
});
document.querySelectorAll('[data-mcp-url]').forEach((el) => { el.textContent = SPLITR.mcpUrl; });
document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

document.querySelectorAll('[data-connector-status]').forEach((el) => {
  el.textContent = SPLITR.connectorLive ? 'Available' : 'In development';
  el.classList.toggle('green', SPLITR.connectorLive);
  el.classList.toggle('amber', !SPLITR.connectorLive);
});
document.querySelectorAll('[data-when-live]').forEach((el) => { el.hidden = !SPLITR.connectorLive; });
document.querySelectorAll('[data-when-not-live]').forEach((el) => { el.hidden = SPLITR.connectorLive; });

// ── Brand: "Splitr" is never shown in capitals, even inside uppercase labels ─
{
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (/Splitr/.test(n.nodeValue)
      && !n.parentElement.closest('.brand-name, script, style, code, pre')
      && getComputedStyle(n.parentElement).textTransform !== 'none'
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((n) => {
    const parts = n.nodeValue.split('Splitr');
    const frag = document.createDocumentFragment();
    parts.forEach((part, i) => {
      if (i) {
        const span = document.createElement('span');
        span.className = 'brand-name';
        span.textContent = 'Splitr';
        frag.appendChild(span);
      }
      if (part) frag.appendChild(document.createTextNode(part));
    });
    n.replaceWith(frag);
  });
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── Page loader: the app's coin, briefly ─────────────────────────────────────
// The markup and the 1.2 s hard cap live in each page's <head> (so it works
// even if this file is slow). Here: spin the coin like the app does (SpinEngine
// ported from src/lib/spinMotion.ts, no-progress rhythm), then snap shut with a
// check as soon as the page is ready, and fade. Reduced motion: whole and still.
class SpinEngine {
  constructor() { this.angle = 0; this.speed = 0; this.split = 0; this.target = 0; this.bursting = false; this.phaseEndsAt = 0; this.startedAt = undefined; }
  between(lo, hi) { return lo + Math.random() * (hi - lo); }
  step(dt, now, finishing) {
    const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
    const approach = (from, to, rate, d) => from + (to - from) * (1 - Math.exp(-rate * d));
    dt = clamp(dt, 0, 0.05);
    if (this.startedAt === undefined) this.startedAt = now;
    if (finishing) {
      this.target = 0;
    } else if (now >= this.phaseEndsAt) {
      const patience = 1 + clamp((now - this.startedAt) / 10000, 0, 1);
      this.bursting = !this.bursting;
      this.phaseEndsAt = now + (this.bursting ? this.between(240, 520) : this.between(260, 820) * patience);
      this.target = this.bursting ? this.between(260, 560) : this.between(10, 45);
    }
    const rate = finishing ? 9 : this.target > this.speed ? 6 : 2.4;
    this.speed = approach(this.speed, this.target, rate, dt);
    this.angle = (this.angle + this.speed * dt) % 360;
    this.split = approach(this.split, finishing ? 0 : clamp((this.speed - 60) / 380, 0, 1), finishing ? 20 : 9, dt);
    return { angle: this.angle, split: this.split, energy: clamp(this.speed / 560, 0, 1) };
  }
}

{
  const root = document.documentElement;
  const loader = document.querySelector('.page-loader');
  if (loader && root.classList.contains('loading')) {
    const MIN_MS = 450;   // long enough to be seen, never a flicker
    const FINISH_MS = 320; // snap shut and the check, then fade (220 ms in CSS)
    const started = performance.now();
    const spinner = loader.querySelector('.split-loader');
    const coin = loader.querySelector('[data-coin]');
    const glow = loader.querySelector('.split-loader__glow');
    const slices = [...loader.querySelectorAll('.split-loader__slice')];
    const dirs = [[-1, -1], [1, -1], [-1, 1], [1, 1]]; // tl, tr, bl, br
    let finishing = false;
    let raf = 0;

    if (!reducedMotion) {
      const engine = new SpinEngine();
      let last = started;
      raf = requestAnimationFrame(function frame(now) {
        const f = engine.step((now - last) / 1000, now, finishing);
        last = now;
        coin.style.transform = `rotate(${f.angle.toFixed(2)}deg)`;
        slices.forEach((el, i) => {
          el.style.transform = `translate(${(dirs[i][0] * f.split * 9).toFixed(2)}px, ${(dirs[i][1] * f.split * 9).toFixed(2)}px)`;
        });
        glow.style.opacity = (0.35 + 0.65 * f.energy).toFixed(3);
        glow.style.transform = `scale(${(0.8 + 0.35 * f.energy).toFixed(3)})`;
        raf = requestAnimationFrame(frame);
      });
    }

    const finish = () => {
      if (finishing || !root.classList.contains('loading')) return;
      finishing = true;
      spinner.classList.add('split-loader--done');
      setTimeout(() => {
        root.classList.remove('loading');
        setTimeout(() => cancelAnimationFrame(raf), 300);
      }, FINISH_MS);
    };
    const ready = () => setTimeout(finish, Math.max(0, MIN_MS - (performance.now() - started)));
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
    else ready();
  }
}

// ── Mobile nav: bottom sheet with backdrop ───────────────────────────────────
const toggle = document.querySelector('.nav-toggle');
const links = document.querySelector('.nav-links');
if (toggle && links) {
  const backdrop = document.createElement('div');
  backdrop.className = 'nav-backdrop';
  document.body.appendChild(backdrop);
  const setOpen = (open) => {
    links.classList.toggle('open', open);
    backdrop.classList.toggle('open', open);
    document.documentElement.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) links.querySelector('a')?.focus({ preventScroll: true });
  };
  toggle.addEventListener('click', () => setOpen(!links.classList.contains('open')));
  backdrop.addEventListener('click', () => setOpen(false));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && links.classList.contains('open')) { setOpen(false); toggle.focus(); }
  });
}

// ── Android: the hero's install button downloads the app directly ───────────
const APK = '/download/splitr.apk';
const isAndroid = /Android/.test(navigator.userAgent);
if (isAndroid) {
  const btn = document.querySelector('[data-install]');
  if (btn) {
    btn.href = APK;
    btn.setAttribute('download', 'Splitr-1.0.1.apk');
    const label = btn.querySelector('[data-install-label]');
    if (label) label.textContent = 'Download for Android';
  }
}

// ── Tabs (install instructions); preselect the visitor's platform ────────────
function detectPlatform() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}
document.querySelectorAll('[role="tablist"]').forEach((list) => {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  const select = (tab) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      const next = tabs[(i + d + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
  const preferred = list.dataset.autoselect === 'platform'
    ? tabs.find((t) => t.dataset.platform === detectPlatform())
    : null;
  select(preferred || tabs[0]);
});

// ── Copy buttons on <pre> blocks ─────────────────────────────────────────────
document.querySelectorAll('pre[data-copy]').forEach((pre) => {
  const wrap = document.createElement('div');
  wrap.className = 'copy-wrap';
  pre.replaceWith(wrap);
  wrap.appendChild(pre);
  const btn = document.createElement('button');
  btn.className = 'copy-btn';
  btn.type = 'button';
  btn.textContent = 'Copy';
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.innerText.trim());
      btn.textContent = 'Copied';
    } catch {
      btn.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
  });
  wrap.appendChild(btn);
});

// ── Docs table of contents: highlight the section in view ────────────────────
// On phones the TOC is a sticky bar showing the current section; tap to expand.
const toc = document.querySelector('.toc');
const tocLinks = [...document.querySelectorAll('.toc a[href^="#"]')];
let tocCurrent = null;
if (toc && tocLinks.length) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toc-toggle';
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<small>On this page</small><span></span>'
    + '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  tocCurrent = btn.querySelector('span');
  tocCurrent.textContent = tocLinks[0].textContent;
  toc.prepend(btn);
  toc.classList.add('enhanced');
  btn.addEventListener('click', () => {
    const open = toc.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  });
  toc.addEventListener('click', (e) => {
    if (e.target.closest('a')) { toc.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
  });
}
if (tocLinks.length && 'IntersectionObserver' in window) {
  const byId = new Map(tocLinks.map((a) => [a.getAttribute('href').slice(1), a]));
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      tocLinks.forEach((a) => a.classList.remove('active'));
      const link = byId.get(entry.target.id);
      link?.classList.add('active');
      if (link && tocCurrent) tocCurrent.textContent = link.textContent;
    });
  }, { rootMargin: '-80px 0px -70% 0px' });
  byId.forEach((_, id) => { const el = document.getElementById(id); if (el) observer.observe(el); });
}

// ── Hero: notifications pop in and the balances update ───────────────────────
const notif = document.querySelector('.notif');
if (notif) {
  const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
  const inr0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  const fields = {
    balance: { el: document.querySelector('[data-amount="balance"]'), fmt: inr },
    priya: { el: document.querySelector('[data-amount="priya"]'), fmt: inr0 },
    rahul: { el: document.querySelector('[data-amount="rahul"]'), fmt: inr0 },
  };
  const start = { balance: 2350, priya: 1600, rahul: 750 };
  // Each event moves the numbers the way the app would
  const events = [
    { color: '#16a34a', icon: '✓', title: 'Priya paid you ₹500', sub: 'Goa Trip · confirmed', set: { balance: 1850, priya: 1100 } },
    { color: '#2563eb', icon: '+', title: 'Rahul added “Fuel”', sub: '₹800 · split 4 ways', set: { balance: 1650, rahul: 550 }, row: true },
    { color: '#b45309', icon: 'A', title: 'Ananya joined Goa Trip', sub: 'Claimed their spot · balances carried over', set: {} },
  ];
  const newRow = document.querySelector('[data-new-row]');
  const values = { ...start };
  const tween = (key, to) => {
    const f = fields[key];
    const from = values[key];
    values[key] = to;
    if (!f.el) return;
    if (reducedMotion) { f.el.textContent = f.fmt.format(to); return; }
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 700);
      f.el.textContent = f.fmt.format(Math.round(from + (to - from) * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const show = (ev) => {
    notif.querySelector('.notif-icon').textContent = ev.icon;
    notif.querySelector('.notif-icon').style.background = ev.color;
    notif.querySelector('.notif-title').textContent = ev.title;
    notif.querySelector('.notif-sub').textContent = ev.sub;
    notif.classList.add('show');
    Object.entries(ev.set).forEach(([k, v]) => tween(k, v));
    if (newRow && ev.row) newRow.classList.add('in');
  };

  if (reducedMotion) {
    show(events[0]);
  } else {
    // Loop only while the hero is on screen and the tab is visible
    let i = 0;
    let timer = null;
    let visible = true;
    const tick = () => {
      notif.classList.remove('show');
      timer = setTimeout(() => {
        if (i === events.length) { i = 0; newRow?.classList.remove('in'); Object.entries(start).forEach(([k, v]) => tween(k, v)); }
        show(events[i++]);
        timer = setTimeout(tick, 3200);
      }, i === events.length ? 900 : 450);
    };
    const run = () => { if (!timer && visible && !document.hidden) timer = setTimeout(tick, 1200); };
    const stop = () => { clearTimeout(timer); timer = null; };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? run() : stop(); })
      .observe(document.querySelector('.hero'));
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()));
  }
}

// ── Chat demo plays once when scrolled into view ─────────────────────────────
const chat = document.querySelector('.chat');
if (chat && !reducedMotion && 'IntersectionObserver' in window) {
  const items = [...chat.querySelectorAll(':scope > .bubble, :scope > .tool-call')];
  chat.classList.add('playing');
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    let t = 300;
    items.forEach((item) => {
      const isAi = item.classList.contains('ai');
      setTimeout(() => {
        item.classList.add('shown');
        if (isAi) {
          item.classList.add('typing');
          setTimeout(() => item.classList.remove('typing'), 900);
        }
      }, t);
      t += isAi ? 1500 : item.classList.contains('tool-call') ? 600 : 800;
    });
  }, { threshold: 0.4 });
  io.observe(chat);
}

// ── Wordmark: letters rise in, then "Splitr" splits along the logo's diagonal ─
const wordmark = document.querySelector('[data-wordmark]');
if (wordmark) {
  const text = wordmark.textContent.trim();
  const letters = [...text].map((c, i) =>
    `<span class="wm-ch${i === text.length - 1 ? ' wm-accent' : ''}" style="--i:${i}">${c}</span>`).join('');
  wordmark.innerHTML = `<span class="sr-only">${text}</span>`
    + `<span class="wm-layer wm-top" aria-hidden="true">${letters}</span>`
    + `<span class="wm-layer wm-bottom" aria-hidden="true">${letters}</span>`;

  if (!reducedMotion) {
    const split = () => {
      if (wordmark.classList.contains('cut')) return;
      wordmark.classList.add('cut', 'split');
      setTimeout(() => wordmark.classList.remove('split'), 750);
      setTimeout(() => wordmark.classList.remove('cut'), 1400);
    };
    wordmark.classList.add('intro');
    requestAnimationFrame(() => requestAnimationFrame(() => wordmark.classList.add('play')));
    setTimeout(() => { wordmark.classList.remove('intro', 'play'); split(); }, 1200);
    wordmark.addEventListener('pointerenter', split);
    wordmark.addEventListener('click', split);
    // Repeat now and then, only while the hero is on screen
    let loop = null;
    new IntersectionObserver(([e]) => {
      clearInterval(loop);
      if (e.isIntersecting) loop = setInterval(() => { if (!document.hidden) split(); }, 6500);
    }).observe(wordmark);
  }
}

// ── Use-case marquee: duplicate once for a seamless loop, pause off-screen ───
const marquee = document.querySelector('.marquee');
if (marquee && !reducedMotion) {
  const track = marquee.querySelector('.marquee-track');
  [...track.children].forEach((li) => {
    const copy = li.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    track.appendChild(copy);
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => marquee.classList.toggle('paused', !e.isIntersecting)).observe(marquee);
  }
}

// ── Statement: words light up as it scrolls through the screen ───────────────
const scrollText = document.querySelector('[data-scroll-text]');
if (scrollText && !reducedMotion && 'IntersectionObserver' in window) {
  const words = scrollText.textContent.trim().split(/\s+/);
  scrollText.setAttribute('aria-label', scrollText.textContent.trim());
  scrollText.innerHTML = words
    .map((w) => `<span class="sw${/fair|good|part/.test(w) ? ' hl' : ''}" aria-hidden="true">${w}</span>`)
    .join(' ');
  const spans = [...scrollText.querySelectorAll('.sw')];
  let ticking = false;
  const update = () => {
    ticking = false;
    const r = scrollText.getBoundingClientRect();
    // 0 when the text's top reaches 85% down the screen, 1 when it reaches 35%
    const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (innerHeight * 0.5)));
    const lit = Math.round(p * spans.length);
    spans.forEach((s, i) => s.classList.toggle('lit', i < lit));
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { addEventListener('scroll', onScroll, { passive: true }); update(); }
    else removeEventListener('scroll', onScroll);
  }).observe(scrollText);
}

// ── Fade sections up as they scroll in (below the fold only) ─────────────────
if (!reducedMotion && 'IntersectionObserver' in window) {
  const targets = [...document.querySelectorAll(
    'main .section-head, .bento-card, main .grid > .card, .step, .split > div:first-child, .chat, .install-steps, .faq details, .cta-box'
  )].filter((el) => el.getBoundingClientRect().top > window.innerHeight);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  targets.forEach((el) => {
    const siblings = [...el.parentElement.children].filter((c) => targets.includes(c));
    el.style.setProperty('--d', `${Math.min(siblings.indexOf(el), 5) * 70}ms`);
    el.classList.add('reveal');
    io.observe(el);
  });

  // Section headings rise word by word
  targets.filter((el) => el.matches('.section-head')).forEach((head) => {
    const h2 = head.querySelector('h2');
    if (!h2 || h2.children.length) return;
    h2.setAttribute('aria-label', h2.textContent);
    h2.innerHTML = h2.textContent.split(' ')
      .map((w, i) => `<span class="hw" style="--w:${i}" aria-hidden="true">${w}</span>`).join(' ');
  });

  // Bento previews act themselves out once their card is in view
  targets.filter((el) => el.matches('.bento-card')).forEach((card) => {
    const parts = card.querySelectorAll(
      '.mini, .split-arrow, .code-boxes span, .chips span, .settle-viz .col > span, .status-row > *, .offline-viz > *'
    );
    parts.forEach((part, i) => {
      part.classList.add('pop');
      part.style.setProperty('--pd', `${200 + i * 90}ms`);
    });
    card.querySelectorAll('.strike').forEach((s, i) => s.style.setProperty('--sd', `${700 + i * 160}ms`));
  });

  // Steps: draw the line connecting the numbers
  const steps = document.querySelector('.steps');
  if (steps && steps.getBoundingClientRect().top > window.innerHeight) {
    steps.classList.add('draw');
    const sio = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { steps.classList.add('drawn'); sio.disconnect(); }
    }, { rootMargin: '0px 0px -15% 0px' });
    sio.observe(steps);
  }
}

// ── Phones: sticky "Open Splitr" bar once the hero buttons scroll away ───────
const heroButtons = document.querySelector('.hero .btn-row');
if (heroButtons && 'IntersectionObserver' in window) {
  const bar = document.createElement('div');
  bar.className = 'mobile-cta';
  bar.innerHTML = isAndroid
    ? `<a class="btn btn-secondary" href="${APK}" download="Splitr-1.0.1.apk">Get the app</a><a class="btn btn-primary" href="${LINKS.app}">Open Splitr</a>`
    : `<a class="btn btn-secondary" href="#install">Install</a><a class="btn btn-primary" href="${LINKS.app}">Open Splitr</a>`;
  bar.inert = true;
  document.body.appendChild(bar);
  document.body.classList.add('has-mobile-cta');
  const cta = document.querySelector('.cta-box');
  let pastHero = false;
  let atCta = false;
  const update = () => { const on = pastHero && !atCta; bar.classList.toggle('show', on); bar.inert = !on; };
  new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting && e.boundingClientRect.top < 0; update(); }).observe(heroButtons);
  if (cta) new IntersectionObserver(([e]) => { atCta = e.isIntersecting; update(); }).observe(cta);
}

// ── Visit counts (Splitr Stats) ─────────────────────────────────────────────
const sendStat = (e, p = location.pathname) => {
  if (!/^https:$/.test(location.protocol) || /^(localhost|127\.)/.test(location.hostname)) return;
  try { navigator.sendBeacon?.(SPLITR.statsUrl, JSON.stringify({ s: 'web', e, p, r: e === 'view' ? document.referrer : '' })); } catch { /* ignore */ }
};
sendStat('view');
document.addEventListener('click', (ev) => {
  const a = ev.target.closest && ev.target.closest('a[href$=".apk"]');
  if (a) sendStat('download', new URL(a.href, location.href).pathname);
});

// Meet Splitr: the dark poster in dark mode (it only plays when asked, with sound)
for (const video of document.querySelectorAll('.meet-video video')) {
  if (matchMedia('(prefers-color-scheme: dark)').matches) video.poster = 'assets/video/meet-splitr-dark.jpg?v=1';
}

// UPI receipts demo: the dark poster in dark mode, and no autoplay for people
// who asked for less motion (they get the controls instead)
for (const video of document.querySelectorAll('.receipt-video video')) {
  if (matchMedia('(prefers-color-scheme: dark)').matches) video.poster = 'assets/video/share-receipt-dark.jpg?v=3';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    video.removeAttribute('autoplay');
    video.pause();
    video.controls = true;
  }
}
