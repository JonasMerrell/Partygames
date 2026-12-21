export default function (ctx) {
  const { h } = ctx;
  if (!document.getElementById('st-phone-css')) {
    document.head.append(h('link#st-phone-css', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  }

  let latest = null;
  let renderedKey = '';
  let orderDeadline = 0;
  let orderDuration = 1;
  let alertDeadline = 0;
  let alertDuration = 1;
  let barTimer = null;
  const pushFlashes = new Map();

  function stopTimer() {
    if (barTimer) {
      clearInterval(barTimer);
      barTimer = null;
    }
  }

  function startTimer() {
    if (barTimer) return;
    barTimer = setInterval(updateBars, 100);
  }

  function updateBars() {
    const root = ctx.el.querySelector('.st-phone');
    if (!root) return stopTimer();
    const now = Date.now();
    const ordBar = root.querySelector('.js-p-order-bar');
    const ordSec = root.querySelector('.js-p-order-sec');
    if (ordBar && orderDeadline > 0) {
      const rem = Math.max(0, orderDeadline - now);
      const pct = Math.max(0, Math.min(100, (rem / orderDuration) * 100));
      ordBar.style.width = `${pct}%`;
      ordBar.classList.toggle('danger', pct <= 30);
      ordBar.classList.toggle('warn', pct > 30 && pct <= 55);
      if (ordSec) ordSec.textContent = `${(rem / 1000).toFixed(1)}s`;
    }
    const altBar = root.querySelector('.js-p-alert-bar');
    const altSec = root.querySelector('.js-p-alert-sec');
    if (altBar && alertDeadline > 0) {
      const rem = Math.max(0, alertDeadline - now);
      const pct = Math.max(0, Math.min(100, (rem / alertDuration) * 100));
      altBar.style.width = `${pct}%`;
      if (altSec) altSec.textContent = `${(rem / 1000).toFixed(1)}s`;
    }
  }

  function send(action, extra = {}) {
    if (!latest) return;
    ctx.send({ type: 'st-act', match: latest.match, action, ...extra });
  }

  function renderControlState(btn, c) {
    const valEl = btn.querySelector('.st-ctrl-val');
    const hintEl = btn.querySelector('.st-ctrl-hint');
    btn.classList.remove('is-on', 'is-off', 'is-push', 'is-dial', 'is-flashing');

    if (c.type === 'toggle') {
      const on = c.value === 'ON';
      btn.classList.add(on ? 'is-on' : 'is-off');
      if (valEl) valEl.textContent = on ? '● ON' : '○ OFF';
      if (hintEl) hintEl.textContent = 'TAP TO FLIP';
    } else if (c.type === 'push') {
      const flashing = (pushFlashes.get(c.id) || 0) > Date.now();
      btn.classList.add('is-push');
      if (flashing) btn.classList.add('is-flashing');
      if (valEl) valEl.textContent = flashing ? 'ENGAGED!' : 'PRESS!';
      if (hintEl) hintEl.textContent = 'MOMENTARY';
    } else {
      btn.classList.add('is-dial');
      const pips = [1, 2, 3, 4].map((n) => h('span', { className: `st-pip ${c.value === n ? 'active' : ''}` }, String(n)));
      if (valEl) valEl.replaceChildren(...pips);
      if (hintEl) hintEl.textContent = `SETTING ${c.value} · TAP TO STEP`;
    }
  }

  function buildPlayDeck(st) {
    const hullCls = st.hull <= 30 ? 'danger' : st.hull <= 60 ? 'warn' : 'good';
    const topStrip = h('div.st-p-head',
      h('span.st-p-sector', `SEC ${st.sector}/${st.maxSectors}`),
      h('div.st-p-hull',
        h('span', 'HULL'),
        h('strong', { className: `js-p-hull ${hullCls}` }, `${st.hull}%`)),
      h('span.st-p-prog.js-p-prog', `WARP ${st.sectorDone}/${st.sectorGoal}`));

    const alertBox = h('div.st-p-alert-slot.js-p-alert-slot');
    const cmdBox = h('div.st-p-cmd.js-p-cmd',
      h('div.st-p-cmd-head',
        h('span', '📢 SHOUT THIS ORDER'),
        h('span.st-p-cmd-sec.js-p-order-sec', '')),
      h('div.st-p-cmd-text.js-p-order-text', 'STANDING BY…'),
      h('div.st-bar.thin', h('div.st-bar-fill.warp.js-p-order-bar', { style: { width: '100%' } })));

    const grid = h('div.st-p-grid', st.controls.map((c) => {
      const btn = h('button.st-ctrl', {
        type: 'button',
        'data-cid': c.id,
        onclick: () => {
          if (c.type === 'push') {
            pushFlashes.set(c.id, Date.now() + 260);
            renderControlState(btn, c);
            setTimeout(() => {
              const cur = latest?.controls?.find((x) => x.id === c.id);
              if (cur && btn.isConnected) renderControlState(btn, cur);
            }, 280);
          }
          send('control', { controlId: c.id });
        },
      },
      h('span.st-ctrl-name', c.name),
      h('span.st-ctrl-val'),
      h('span.st-ctrl-hint'));
      renderControlState(btn, c);
      return btn;
    }));

    return h('section.st-phone', topStrip, alertBox, cmdBox, grid);
  }

  function updatePlayDeck(st) {
    const root = ctx.el.querySelector('.st-phone');
    if (!root) return;

    const hullEl = root.querySelector('.js-p-hull');
    if (hullEl) {
      hullEl.textContent = `${st.hull}%`;
      hullEl.className = `js-p-hull ${st.hull <= 30 ? 'danger' : st.hull <= 60 ? 'warn' : 'good'}`;
    }
    const progEl = root.querySelector('.js-p-prog');
    if (progEl) progEl.textContent = `WARP ${st.sectorDone}/${st.sectorGoal}`;

    const alertSlot = root.querySelector('.js-p-alert-slot');
    if (alertSlot) {
      if (st.alert) {
        const rem = Math.max(0, alertDeadline - Date.now());
        const pct = Math.max(0, Math.min(100, (rem / alertDuration) * 100));
        alertSlot.replaceChildren(
          h('div.st-p-alert-box',
            h('button.st-alert-btn', {
              type: 'button',
              disabled: st.alert.acked,
              onclick: () => send('alert'),
            }, st.alert.acked ? `✓ ${st.alert.button} CONFIRMED` : `⚠ ${st.alert.title} ${st.alert.button}`),
            h('div.st-p-alert-meta',
              h('span', st.alert.prompt),
              h('span.js-p-alert-sec', `${(rem / 1000).toFixed(1)}s`)),
            h('div.st-bar.thin', h('div.st-bar-fill.danger.js-p-alert-bar', { style: { width: `${pct}%` } }))));
      } else {
        alertSlot.replaceChildren();
      }
    }

    const orderTextEl = root.querySelector('.js-p-order-text');
    const orderSecEl = root.querySelector('.js-p-order-sec');
    const orderBarEl = root.querySelector('.js-p-order-bar');
    if (orderTextEl && orderSecEl && orderBarEl) {
      if (st.order) {
        const rem = Math.max(0, orderDeadline - Date.now());
        const pct = Math.max(0, Math.min(100, (rem / orderDuration) * 100));
        orderTextEl.textContent = st.order.text;
        orderSecEl.textContent = `${(rem / 1000).toFixed(1)}s`;
        orderBarEl.style.width = `${pct}%`;
      } else {
        orderTextEl.textContent = 'AWAITING TRANSMISSION…';
        orderSecEl.textContent = '—';
        orderBarEl.style.width = '100%';
      }
    }

    for (const c of st.controls) {
      const btn = root.querySelector(`.st-ctrl[data-cid="${c.id}"]`);
      if (btn) renderControlState(btn, c);
    }
    updateBars();
  }

  ctx.on('view', (view) => {
    const st = view?.st;
    if (!st) {
      latest = null;
      renderedKey = '';
      stopTimer();
      return ctx.renderView(view);
    }

    latest = st;
    const now = Date.now();
    if (st.order) {
      orderDeadline = now + st.order.remainingMs;
      orderDuration = Math.max(1, st.order.durationMs);
    } else {
      orderDeadline = 0;
    }
    if (st.alert) {
      alertDeadline = now + st.alert.remainingMs;
      alertDuration = Math.max(1, st.alert.durationMs);
    } else {
      alertDeadline = 0;
    }

    if (st.phase === 'play') {
      const key = `${st.match}:play:${st.sector}`;
      if (renderedKey !== key || !ctx.el.querySelector('.st-p-grid')) {
        renderedKey = key;
        ctx.el.replaceChildren(buildPlayDeck(st));
      }
      updatePlayDeck(st);
      startTimer();
      return;
    }

    stopTimer();
    renderedKey = `${st.match}:${st.phase}:${st.sector}`;

    if (st.phase === 'sector-intro' || st.phase === 'sector-clear') {
      const clearing = st.phase === 'sector-clear';
      ctx.el.replaceChildren(
        h('section.st-phone.st-p-status',
          h('div.st-p-head',
            h('span.st-p-sector', `SEC ${st.sector}/${st.maxSectors}`),
            h('div.st-p-hull', h('span', 'HULL'), h('strong', `${st.hull}%`))),
          h('div.st-p-banner',
            h('p.st-p-kicker', clearing ? 'WARP JUMP COMPLETE' : `ENTERING SECTOR ${st.sector}`),
            h('h2', clearing ? `SECTOR ${st.sector} CLEARED!` : st.sectorName),
            h('p', clearing
              ? 'Stand by for new sector coordinates…'
              : 'Your 4 ship controls are coming online. Get ready to shout!')),
          h('div.st-p-preview', st.controls.map((c) =>
            h('div.st-p-chip', h('strong', c.name), h('span', c.type.toUpperCase()))))));
      return;
    }

    // Ended screen
    ctx.el.replaceChildren(
      h('section.st-phone.st-p-end',
        h('div.st-p-head',
          h('span.st-p-sector', 'MISSION LOG'),
          h('div.st-p-hull', h('span', 'HULL'), h('strong', `${st.hull}%`))),
        h('div.st-p-banner',
          h('p.st-p-kicker', st.victory ? 'VICTORY' : 'HULL BREACH'),
          h('h2', st.victory ? '🚀 ALL 5 SECTORS CLEARED!' : '💥 STARSHIP LOST!'),
          h('p', 'Check the TV for crew awards and final telemetry.')),
        h('div.st-p-stats',
          h('div.st-p-stat', h('span', 'FIXED'), h('strong', String(st.stats.completed))),
          h('div.st-p-stat', h('span', 'RELAYED'), h('strong', String(st.stats.relayed))),
          h('div.st-p-stat', h('span', 'ALERTS'), h('strong', String(st.stats.alerts)))),
        st.captain
          ? h('div.st-p-actions',
              h('button.st-btn', {
                type: 'button',
                disabled: !st.replayReady,
                onclick: () => send('replay'),
              }, st.replayReady ? '🚀 Launch New Mission' : 'Reviewing Telemetry…'),
              h('button.st-btn.secondary', {
                type: 'button',
                disabled: !st.replayReady,
                onclick: () => send('lobby'),
              }, 'Return to Lobby'))
          : h('p.st-p-note', 'Host or Captain can launch another mission from the TV.')));
  });
}
