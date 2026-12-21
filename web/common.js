// Shared helpers for the host screen, the phones and game code.

/** Build an element: h('div.card#main', {onclick}, 'text', child, [more]) */
export function h(tag, attrs, ...kids) {
  const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(tag) || [];
  const el = document.createElement(m[1] || 'div');
  for (const part of (m[2] || '').match(/[.#][\w-]+/g) || []) {
    if (part[0] === '.') el.classList.add(part.slice(1)); else el.id = part.slice(1);
  }
  if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    kids.unshift(attrs); attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv);
    }
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  const add = (k) => {
    if (k == null || k === false) return;
    if (Array.isArray(k)) k.forEach(add);
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  };
  kids.forEach(add);
  return el;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const PLAYER_COLORS = ['#ff5d73', '#ffb84d', '#ffe14d', '#5df08a', '#4dd8ff', '#7d8cff',
  '#c77dff', '#ff7dd6', '#ff8a4d', '#b8f04d', '#4dffd2', '#4d9dff', '#e04dff', '#ffd6a5', '#a5ffd6', '#d6a5ff'];
export const colorOf = (id) => PLAYER_COLORS[(id - 1) % PLAYER_COLORS.length];

/**
 * A WebSocket that reconnects. `hello()` returns the first message to send on
 * every (re)connect. Calls onMsg(obj) for each message and onState(open).
 */
export function socket({ hello, onMsg, onState }) {
  let ws, closed = false, retry = 500, pingTimer, retryTimer, lastHeard = Date.now();
  const url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  const open = () => {
    clearTimeout(retryTimer);
    ws = new WebSocket(url);
    lastHeard = Date.now();
    ws.onopen = () => {
      retry = 500;
      ws.send(JSON.stringify(hello()));
      onState?.(true);
      clearInterval(pingTimer);
      pingTimer = setInterval(() => send({ t: 'ping' }), 25000);
    };
    ws.onmessage = (e) => {
      lastHeard = Date.now();
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t !== 'pong') onMsg(m);
    };
    ws.onclose = (e) => {
      if (e.target !== ws) return; // an old socket we already replaced
      clearInterval(pingTimer);
      onState?.(false);
      if (!closed) retryTimer = setTimeout(open, retry = Math.min(retry * 2, 8000));
    };
  };
  const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  // Phones freeze pages in the background and drop or silently kill the
  // socket. When the page comes back (or the network does), reconnect now
  // instead of waiting out the backoff, and replace a socket that went quiet.
  const wake = () => {
    if (closed || document.visibilityState === 'hidden') return;
    if (!ws || ws.readyState >= 2) { retry = 500; open(); return; }
    if (ws.readyState === 0) return;
    const asked = Date.now();
    send({ t: 'ping' });
    setTimeout(() => {
      if (closed || lastHeard >= asked || ws.readyState !== 1) return;
      const dead = ws; ws = null; dead.onclose = null; try { dead.close(); } catch {}
      clearInterval(pingTimer); onState?.(false); retry = 500; open();
    }, 4000);
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', wake);
  open();
  return {
    send,
    close() {
      closed = true; clearTimeout(retryTimer); clearInterval(pingTimer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('pageshow', wake);
      ws?.close();
    },
  };
}

/**
 * Keep the screen awake while a room is open (Screen Wake Lock API). Needs
 * HTTPS (or localhost); browsers drop the lock when the tab is hidden, so it
 * is taken again whenever the tab comes back.
 */
export function keepAwake(on) {
  keepAwake.want = on;
  if (!('wakeLock' in navigator)) return;
  if (on && !keepAwake.lock && document.visibilityState === 'visible') {
    navigator.wakeLock.request('screen').then((l) => {
      keepAwake.lock = l;
      l.addEventListener('release', () => { keepAwake.lock = null; });
      if (!keepAwake.want) l.release();
    }).catch(() => {});
  } else if (!on && keepAwake.lock) {
    keepAwake.lock.release().catch(() => {});
    keepAwake.lock = null;
  }
}
document.addEventListener('visibilitychange', () => {
  if (keepAwake.want && document.visibilityState === 'visible') keepAwake(true);
});

/**
 * Keeps text readable on the light page background. Player and game colours
 * were picked for dark screens, so a name drawn in a pale player colour on a
 * light card can vanish. This watches `root` and, for any text whose colour is
 * too faint for the light background behind it, darkens that colour (same hue)
 * until it passes WCAG AA. Text on dark or patterned backgrounds is left alone.
 */
export function inkGuard(root, { pageBg = [246, 242, 234] } = {}) {
  const parse = (c) => { const v = (c.match(/[\d.]+/g) || []).map(Number); return c.startsWith('color(') ? [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1] : v; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (fg, bg) => { const a = fg[3] ?? 1; return [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a)); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const bgOf = (el) => {
    const stack = [];
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      if (e.id === 'app' || e === document.body) { stack.push([...page(), 1]); break; }
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // gradient or picture: can't tell
      const c = parse(cs.backgroundColor);
      if ((c[3] ?? 1) > 0) { stack.push(c); if ((c[3] ?? 1) >= 1) break; }
    }
    let bg = page();
    for (const c of stack.reverse()) bg = blend(c, bg);
    return bg;
  };
  const page = () => (document.body.classList.contains('dark-game') ? [20, 17, 31] : pageBg);
  const INK = [45, 42, 38];
  const fix = (el) => {
    if (el.closest('.t-overlay, canvas')) return;
    const svg = el instanceof SVGElement;
    const cs = getComputedStyle(el);
    const prop = svg ? 'fill' : 'color';
    const cur = cs[prop];
    if (el.dataset.inkFor === cur) return; // already ours
    if (el.dataset.inkFor) { el.style.removeProperty(prop); delete el.dataset.inkFor; } // colour changed underneath us: start over
    const raw = getComputedStyle(el)[prop];
    if (!raw || raw === 'none' || raw.startsWith('url')) return;
    const bg = bgOf(el);
    if (!bg || lum(bg) < 0.4) return;
    let op = 1; for (let e = el; e && e !== document.documentElement; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
    if (op < 0.35) op = 1; // fading in: judge it as it will look once shown
    const fc = parse(raw);
    const fg = blend(fc, bg);
    const seen = (c) => blend([...c, op], bg);
    const px = parseFloat(cs.fontSize);
    const need = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700) ? 3.1 : 4.6;
    if (ratio(seen(fg), bg) >= need) return;
    let c = fg;
    for (let t = 0.1; t <= 1.01 && ratio(seen(c), bg) < need; t += 0.1) c = fg.map((v, i) => v * (1 - t) + INK[i] * t);
    const out = `rgb(${c.map(Math.round).join(', ')})`;
    el.style.setProperty(prop, out);
    el.dataset.inkFor = getComputedStyle(el)[prop];
  };
  const hasText = (n) => [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
  const scan = (el) => {
    if (!(el instanceof Element) || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
    if (hasText(el)) fix(el);
    for (const n of el.querySelectorAll('*')) if (hasText(n)) fix(n);
  };
  // Runs in the mutation callback (before the next paint), and only over what changed.
  new MutationObserver((list) => {
    const todo = new Set();
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach((n) => todo.add(n.nodeType === 3 ? n.parentElement : n));
      else if (m.type === 'characterData') todo.add(m.target.parentElement);
      else todo.add(m.target);
    }
    for (const n of todo) if (n && n.isConnected) scan(n);
  }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style'] });
  scan(root);
}
