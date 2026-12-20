const CONTROL_POOL = {
  toggle: [
    'Flux Condenser', 'Warp Dampener', 'Quark Boiler', 'Ion Scrubber',
    'Aether Valve', 'Tachyon Choke', 'Plasma Baffle', 'Gyro Stabilizer',
    'Neutrino Brake', 'Steam Siphon', 'Muon Shield', 'Gravity Anchor',
    'Dark-Matter Vent', 'Helium Clutch', 'Positron Fuse', 'Void Shutter',
    'Coil Polarity', 'Hull Magnet',
  ],
  push: [
    'Hyper-Horn', 'Photon Igniter', 'Brass Piston', 'Eject Coolant',
    'Purge Exhaust', 'Ping Sonar', 'Zap Gremlins', 'Flush Thrusters',
    'Vent Core', 'Ring Bridge Bell', 'Degauss Hull', 'Cycle Airlock',
    'Flare Decoy', 'Reset Manifold', 'Kick Reactor', 'Snap Relay',
    'Prime Turbines', 'Dump Static',
  ],
  dial: [
    'Astro-Bellows', 'Chrono-Knob', 'Subspace Dial', 'Boiler Pressure',
    'Warp Throttle', 'Nebula Trim', 'Torque Wheel', 'Laser Focus',
    'Cryo Regulator', 'Rad-Shield Gain', 'Gearbox Ratio', 'Deflector Pitch',
    'Fusion Mixer', 'Pulse Cadence', 'Copper Rheostat', 'Phase Shifter',
    'Orbit Vernier', 'Valve Manifold',
  ],
};

const SECTORS = [
  'SPACEDOCK DEPARTURE',
  'ASTEROID SLALOM',
  'NEBULA STATIC',
  'SOLAR CORONA',
  'SINGULARITY RUN',
];

const ALERTS = [
  { id: 'asteroid', title: 'ASTEROID FIELD!', prompt: 'Everyone press BRACE!', button: 'BRACE!' },
  { id: 'solar', title: 'SOLAR FLARE!', prompt: 'Everyone raise SHIELDS!', button: 'SHIELDS UP!' },
  { id: 'gravity', title: 'GRAVITY WELL!', prompt: 'Everyone fire THRUSTERS!', button: 'BURN ENGINES!' },
  { id: 'ion', title: 'ION STORM!', prompt: 'Everyone purge CAPACITORS!', button: 'PURGE CORE!' },
  { id: 'wormhole', title: 'WORMHOLE WAKE!', prompt: 'Everyone hold ON!', button: 'HOLD FAST!' },
];

export default async function (ctx) {
  const { h } = ctx;
  if (ctx.connected.length < 2 || ctx.connected.length > 8) {
    return ctx.say('Spaceteam', 'Gather 2–8 crewmates on their phones to launch.', 3500);
  }

  const css = h('link', { rel: 'stylesheet', href: ctx.asset('style.css') });
  const loaded = new Promise((resolve, reject) => {
    css.onload = resolve;
    css.onerror = () => reject(new Error('Could not load Spaceteam bridge styles.'));
  });
  document.head.append(css);
  ctx.el.classList.add('st-stage');

  let done = false;
  let tickTimer = null;
  let phaseTimeout = null;
  let logSeq = 0;
  let orderSeq = 0;
  let ctrlSeq = 0;

  const s = createState();

  function createState() {
    const crew = new Map();
    for (const p of ctx.connected) {
      crew.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.color,
        connected: true,
        controls: [],
        completed: 0,
        relayed: 0,
        alerts: 0,
        missed: 0,
        totalReactMs: 0,
      });
    }
    return {
      match: crypto.randomUUID(),
      phase: 'sector-intro',
      sector: 1,
      maxSectors: 5,
      hull: 100,
      sectorGoal: 8,
      sectorDone: 0,
      sectorPlayStart: 0,
      totalOrders: 0,
      totalMissed: 0,
      alertsCleared: 0,
      alertCountThisSector: 0,
      alert: null,
      victory: false,
      endedAt: 0,
      hullFlashUntil: 0,
      goodFlashUntil: 0,
      players: crew,
      orders: new Map(),
      logs: [],
    };
  }

  function addLog(kind, text) {
    const now = new Date();
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    s.logs.unshift({ id: ++logSeq, kind, text, time: `${mm}:${ss}` });
    if (s.logs.length > 6) s.logs.length = 6;
  }

  function captainId() {
    for (const p of ctx.connected) {
      if (s.players.has(p.id)) return p.id;
    }
    return [...s.players.keys()][0] || null;
  }

  function connectedCrew() {
    return [...s.players.values()].filter((p) => p.connected);
  }

  function dealControls() {
    const toggles = ctx.shuffle([...CONTROL_POOL.toggle]);
    const pushes = ctx.shuffle([...CONTROL_POOL.push]);
    const dials = ctx.shuffle([...CONTROL_POOL.dial]);
    const types = ['toggle', 'push', 'dial'];
    const makeCtrl = (type, ownerId) => {
      const pool = type === 'toggle' ? toggles : type === 'push' ? pushes : dials;
      const name = pool.pop() || `${type.toUpperCase()} #${++ctrlSeq}`;
      const value = type === 'toggle'
        ? (Math.random() < 0.5 ? 'OFF' : 'ON')
        : type === 'push'
          ? 0
          : (1 + Math.floor(Math.random() * 4));
      return { id: `c${++ctrlSeq}`, name, type, value, ownerId, lastFlashAt: 0 };
    };
    const members = [...s.players.values()];
    members.forEach((p, idx) => {
      const extraType = types[idx % types.length];
      p.controls = ctx.shuffle([
        makeCtrl('toggle', p.id),
        makeCtrl('push', p.id),
        makeCtrl('dial', p.id),
        makeCtrl(extraType, p.id),
      ]);
    });
  }

  function formatOrderText(ctrl, target) {
    const up = ctrl.name.toUpperCase();
    if (ctrl.type === 'toggle') return `SET ${up} → ${target}`;
    if (ctrl.type === 'push') return `PRESS ${up}!`;
    return `DIAL ${up} → ${target}`;
  }

  function issueOrder(holderId, staggerMs = 0) {
    const holder = s.players.get(holderId);
    if (!holder || !holder.connected) return false;
    const crew = connectedCrew();
    if (!crew.length) return false;
    const others = crew.filter((p) => p.id !== holderId);
    const owners = others.length ? others : crew;

    const activeCtrlIds = new Set([...s.orders.values()].map((o) => o.controlId));
    let candidates = [];
    for (const owner of owners) {
      for (const ctrl of owner.controls) {
        if (!activeCtrlIds.has(ctrl.id)) candidates.push(ctrl);
      }
    }
    if (!candidates.length) {
      for (const owner of owners) candidates.push(...owner.controls);
    }
    if (!candidates.length) return false;

    const ctrl = ctx.pick(candidates);
    let target;
    if (ctrl.type === 'toggle') {
      target = ctrl.value === 'ON' ? 'OFF' : 'ON';
    } else if (ctrl.type === 'push') {
      target = 'PRESS';
    } else {
      const choices = [1, 2, 3, 4].filter((v) => v !== ctrl.value);
      target = ctx.pick(choices);
    }

    const durationMs = Math.max(10000, (16 - s.sector) * 1000) + staggerMs;
    const now = Date.now();
    s.orders.set(holderId, {
      id: ++orderSeq,
      holderId,
      ownerId: ctrl.ownerId,
      controlId: ctrl.id,
      controlName: ctrl.name,
      type: ctrl.type,
      target,
      text: formatOrderText(ctrl, target),
      issuedAt: now,
      expiresAt: now + durationMs,
      durationMs,
    });
    return true;
  }

  function startSector(sectorNum) {
    clearTimeout(phaseTimeout);
    s.sector = sectorNum;
    s.phase = 'sector-intro';
    s.sectorDone = 0;
    const crewCount = Math.max(2, connectedCrew().length);
    s.sectorGoal = Math.min(14, Math.max(6, crewCount + 3 + sectorNum));
    s.alertCountThisSector = 0;
    s.alert = null;
    s.orders.clear();
    dealControls();
    addLog('info', `SECTOR ${sectorNum}: ${SECTORS[sectorNum - 1]}`);
    ctx.sfx('start');
    syncPhones();
    renderTV();

    phaseTimeout = ctx.setTimeout(() => {
      if (done || s.phase !== 'sector-intro') return;
      s.phase = 'play';
      s.sectorPlayStart = Date.now();
      connectedCrew().forEach((p, idx) => issueOrder(p.id, idx * 600));
      syncPhones();
      renderTV();
    }, 2000);
  }

  function completeSector() {
    clearTimeout(phaseTimeout);
    s.orders.clear();
    s.alert = null;
    if (s.sector >= s.maxSectors) {
      endGame(true);
      return;
    }
    s.phase = 'sector-clear';
    const repaired = Math.min(100 - s.hull, 15);
    s.hull = Math.min(100, s.hull + 15);
    addLog('ok', `SECTOR ${s.sector} CLEARED!${repaired ? ` (+${repaired}% HULL)` : ''}`);
    ctx.sfx('win');
    syncPhones();
    renderTV();

    phaseTimeout = ctx.setTimeout(() => {
      if (done || s.phase !== 'sector-clear') return;
      startSector(s.sector + 1);
    }, 2400);
  }

  function endGame(victory) {
    clearTimeout(phaseTimeout);
    s.phase = 'ended';
    s.victory = victory;
    s.endedAt = Date.now();
    s.orders.clear();
    s.alert = null;
    addLog(victory ? 'ok' : 'err', victory ? 'ALL 5 SECTORS CLEARED!' : `HULL BREACH IN SECTOR ${s.sector}!`);
    ctx.sfx(victory ? 'win' : 'lose');
    syncPhones();
    renderTV();

    // Unlock replay button on captain's phone after a short read-the-results pause
    phaseTimeout = ctx.setTimeout(() => {
      if (done || s.phase !== 'ended') return;
      syncPhones();
      renderTV();
    }, 4000);
  }

  function triggerAlert() {
    const pick = ctx.pick(ALERTS);
    const now = Date.now();
    const durationMs = 8500;
    s.alertCountThisSector++;
    s.alert = {
      ...pick,
      issuedAt: now,
      expiresAt: now + durationMs,
      durationMs,
      acked: new Set(),
    };
    ctx.sfx('glitch');
    addLog('warn', `⚠ ${pick.title} ${pick.prompt}`);
    syncPhones();
    renderTV();
  }

  function handleControl(player, controlId) {
    if (s.phase !== 'play') return;
    const pState = s.players.get(player.id);
    if (!pState) return;
    const ctrl = pState.controls.find((c) => c.id === controlId);
    if (!ctrl) return;

    const now = Date.now();
    if (ctrl.type === 'toggle') ctrl.value = ctrl.value === 'ON' ? 'OFF' : 'ON';
    else if (ctrl.type === 'dial') ctrl.value = (ctrl.value % 4) + 1;
    else ctrl.value = (ctrl.value || 0) + 1;
    ctrl.lastFlashAt = now;

    const affected = new Set([pState.id]);
    let matchedOrder = null;
    for (const order of s.orders.values()) {
      if (order.controlId !== ctrl.id) continue;
      if (ctrl.type === 'push' || ctrl.value === order.target) {
        matchedOrder = order;
        break;
      }
    }

    if (matchedOrder) {
      s.orders.delete(matchedOrder.holderId);
      pState.completed++;
      pState.totalReactMs += Math.max(0, now - matchedOrder.issuedAt);
      const holder = s.players.get(matchedOrder.holderId);
      if (holder && holder.id !== pState.id) holder.relayed++;
      s.sectorDone++;
      s.totalOrders++;
      s.goodFlashUntil = now + 450;
      ctx.sfx('ding');
      const desc = ctrl.type === 'push' ? `${pState.name} hit ${ctrl.name}` : `${pState.name}: ${ctrl.name} → ${matchedOrder.target}`;
      addLog('ok', `✓ ${desc}`);

      if (s.sectorDone >= s.sectorGoal) {
        completeSector();
        return;
      }
      if (holder && holder.connected) {
        issueOrder(holder.id);
        affected.add(holder.id);
      }
    } else {
      ctx.sfx('tick');
    }

    syncPhones([...affected]);
    renderTV();
  }

  function handleAlertAck(player) {
    if (s.phase !== 'play' || !s.alert) return;
    if (s.alert.acked.has(player.id)) return;
    const pState = s.players.get(player.id);
    if (!pState) return;
    s.alert.acked.add(player.id);
    pState.alerts++;
    ctx.sfx('pop');

    const crew = connectedCrew();
    if (crew.length && crew.every((p) => s.alert.acked.has(p.id))) {
      s.alertsCleared++;
      const heal = Math.min(100 - s.hull, 5);
      s.hull = Math.min(100, s.hull + 5);
      s.goodFlashUntil = Date.now() + 600;
      s.alert = null;
      ctx.sfx('ding');
      addLog('ok', `✓ CREW BRACED!${heal ? ` (+${heal}% HULL)` : ''}`);
      syncPhones();
    } else {
      syncPhones([player.id]);
    }
    renderTV();
  }

  function restartGame() {
    clearTimeout(phaseTimeout);
    const fresh = createState();
    Object.assign(s, fresh);
    startSector(1);
  }

  function syncPhones(onlyIds = null) {
    const now = Date.now();
    const cap = captainId();
    const replayReady = s.phase === 'ended' && (now - s.endedAt >= 3800);
    const targets = onlyIds ? onlyIds.map((id) => s.players.get(id)).filter(Boolean) : [...s.players.values()];
    for (const pState of targets) {
      if (!pState.connected) continue;
      const order = s.orders.get(pState.id);
      ctx.show(pState.id, {
        color: '#ff6b35',
        st: {
          match: s.match,
          phase: s.phase,
          sector: s.sector,
          maxSectors: s.maxSectors,
          sectorName: SECTORS[s.sector - 1] || '',
          hull: s.hull,
          sectorDone: s.sectorDone,
          sectorGoal: s.sectorGoal,
          victory: s.victory,
          captain: pState.id === cap,
          replayReady,
          order: order ? {
            id: order.id,
            text: order.text,
            type: order.type,
            remainingMs: Math.max(0, order.expiresAt - now),
            durationMs: order.durationMs,
          } : null,
          alert: s.alert ? {
            id: s.alert.id,
            title: s.alert.title,
            prompt: s.alert.prompt,
            button: s.alert.button,
            acked: s.alert.acked.has(pState.id),
            remainingMs: Math.max(0, s.alert.expiresAt - now),
            durationMs: s.alert.durationMs,
          } : null,
          controls: pState.controls.map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type,
            value: c.value,
          })),
          stats: {
            completed: pState.completed,
            relayed: pState.relayed,
            alerts: pState.alerts,
          },
          summary: s.phase === 'ended' ? {
            totalOrders: s.totalOrders,
            alertsCleared: s.alertsCleared,
            sectorsCleared: s.victory ? s.maxSectors : Math.max(0, s.sector - 1),
          } : null,
        },
      });
    }
  }

  function hullTier(hull) {
    if (hull <= 30) return 'danger';
    if (hull <= 60) return 'warn';
    return 'good';
  }

  function computeAwards() {
    const crew = [...s.players.values()];
    if (!crew.length) return [];
    const byDone = [...crew].sort((a, b) => b.completed - a.completed || b.alerts - a.alerts);
    const byRelay = [...crew].sort((a, b) => b.relayed - a.relayed || b.completed - a.completed);
    const withReact = crew.filter((p) => p.completed > 0).sort((a, b) => (a.totalReactMs / a.completed) - (b.totalReactMs / b.completed));
    const byAlert = [...crew].sort((a, b) => b.alerts - a.alerts || b.completed - a.completed);

    const awards = [
      { badge: '🏆 MVP ENGINEER', player: byDone[0], stat: `${byDone[0].completed} orders fixed` },
      { badge: '📢 CHIEF BROADCASTER', player: byRelay[0], stat: `${byRelay[0].relayed} orders relayed` },
    ];
    if (withReact.length) {
      const fast = withReact[0];
      const avg = (fast.totalReactMs / fast.completed / 1000).toFixed(1);
      awards.push({ badge: '⚡ FASTEST REFLEX', player: fast, stat: `${avg}s avg response` });
    } else {
      awards.push({ badge: '🛡️ DAMAGE CONTROL', player: byAlert[0], stat: `${byAlert[0].alerts} alerts answered` });
    }
    return awards;
  }

  function renderTV() {
    const now = Date.now();
    const hullCls = hullTier(s.hull);
    const flashingDamage = now < s.hullFlashUntil;
    const flashingGood = now < s.goodFlashUntil;
    const warpPct = Math.round((s.sectorDone / Math.max(1, s.sectorGoal)) * 100);
    const crew = [...s.players.values()];

    const header = h('header.st-header',
      h('div.st-brand',
        h('span.st-badge', `SECTOR ${s.sector} / ${s.maxSectors}`),
        h('div.st-title-col',
          h('h1', 'SPACETEAM'),
          h('p.st-sub', SECTORS[s.sector - 1] || 'DEEP SPACE'))),
      h('div.st-gauges',
        h('div.st-gauge',
          h('div.st-gauge-head', h('span', 'WARP CHARGE'), h('strong', `${s.sectorDone} / ${s.sectorGoal}`)),
          h('div.st-bar', h('div.st-bar-fill.warp', { style: { width: `${warpPct}%` } }))),
        h('div.st-gauge',
          h('div.st-gauge-head', h('span', 'HULL INTEGRITY'), h('strong', { className: hullCls }, `${s.hull}%`)),
          h('div.st-bar', h('div', { className: `st-bar-fill ${hullCls}`, style: { width: `${s.hull}%` } })))));

    let body;
    if (s.phase === 'sector-intro' || s.phase === 'sector-clear') {
      const clearing = s.phase === 'sector-clear';
      body = h('main.st-interstitial',
        h('div.st-inter-card',
          h('p.st-kicker', clearing ? 'WARP JUMP ENGAGED' : `ENTERING SECTOR ${s.sector} OF ${s.maxSectors}`),
          h('h2', clearing ? `SECTOR ${s.sector} CLEARED!` : SECTORS[s.sector - 1]),
          h('p.st-inter-sub', clearing
            ? `Hull stabilized at ${s.hull}%. Preparing next sector coordinates…`
            : `Dealing 4 fresh ship controls to each crewmate. Complete ${s.sectorGoal} orders to jump!`)));
    } else if (s.phase === 'ended') {
      const awards = computeAwards();
      const sectorsCleared = s.victory ? s.maxSectors : Math.max(0, s.sector - 1);
      body = h('main.st-ended',
        h('div.st-end-hero',
          h('p.st-kicker', s.victory ? 'MISSION ACCOMPLISHED' : `HULL BREACH IN SECTOR ${s.sector}`),
          h('h2', { className: s.victory ? 'win' : 'lose' }, s.victory ? '🚀 ALL 5 SECTORS SURVIVED!' : '💥 STARSHIP LOST!'),
          h('div.st-end-kpis',
            h('div.st-kpi', h('span', 'SECTORS'), h('strong', `${sectorsCleared} / 5`)),
            h('div.st-kpi', h('span', 'HULL'), h('strong', `${s.hull}%`)),
            h('div.st-kpi', h('span', 'ORDERS'), h('strong', `${s.totalOrders}`)),
            h('div.st-kpi', h('span', 'ALERTS'), h('strong', `${s.alertsCleared}`)))),
        h('div.st-awards', awards.map((a) => h('div.st-award',
          h('span.st-award-badge', a.badge),
          h('div.st-award-who', h('span.st-dot', { style: { background: a.player.color } }), h('strong', a.player.name)),
          h('span.st-award-stat', a.stat)))),
        h('div.st-end-crew', { style: { '--cols': Math.min(4, Math.max(2, crew.length)) } },
          crew.map((p) => h('div.st-end-row',
            h('span.st-dot', { style: { background: p.color } }),
            h('b', p.name),
            h('span', `${p.completed} fixed · ${p.alerts} alerts`)))),
        h('div.st-end-actions',
          h('button.st-btn', { onclick: restartGame }, '🚀 Launch New Mission'),
          h('button.st-btn.secondary', { onclick: () => { done = true; } }, 'Return to Lobby')));
    } else {
      const alertLeft = s.alert ? Math.max(0, (s.alert.expiresAt - now) / 1000).toFixed(1) : null;
      const alertPct = s.alert ? Math.max(0, Math.min(100, ((s.alert.expiresAt - now) / s.alert.durationMs) * 100)) : 0;
      const statusBanner = s.alert
        ? h('div.st-alert-banner',
            h('div.st-alert-top',
              h('strong', `⚠ ${s.alert.title} ${s.alert.prompt}`),
              h('span.st-alert-sec', `${alertLeft}s`)),
            h('div.st-alert-chips', connectedCrew().map((p) => {
              const ok = s.alert.acked.has(p.id);
              return h('span', { className: `st-alert-chip ${ok ? 'ok' : ''}` }, `${ok ? '✓' : '⏳'} ${p.name}`);
            })),
            h('div.st-bar.thin', h('div.st-bar-fill.danger.js-alert-bar', { style: { width: `${alertPct}%` } })))
        : h('div.st-status-strip',
            h('span.st-status-pill', `BRIDGE ACTIVE · ${connectedCrew().length} CREW ONLINE`),
            h('span.st-status-hint', 'SHOUT ORDERS FROM YOUR PHONES TO THE RIGHT ENGINEER!'));

      const activeOrders = [...s.orders.values()];
      body = h('main.st-bridge',
        statusBanner,
        h('div.st-console',
          h('section.st-panel.st-crew-panel',
            h('div.st-panel-head', h('h2', 'CREW STATIONS'), h('span', `${activeOrders.length} ACTIVE ORDERS`)),
            h('div.st-crew-grid', { style: { '--cols': crew.length <= 4 ? 2 : crew.length <= 6 ? 3 : 4 } },
              crew.map((p) => {
                const holding = s.orders.get(p.id);
                const pct = holding ? Math.max(0, Math.min(100, ((holding.expiresAt - now) / holding.durationMs) * 100)) : 0;
                return h('div', { className: `st-crew-card ${p.connected ? '' : 'away'}` },
                  h('div.st-crew-top',
                    h('span.st-dot', { style: { background: p.color } }),
                    h('strong', p.name),
                    h('span.st-crew-score', `${p.completed}✓`)),
                  h('div.st-crew-leds', p.controls.map((c) => {
                    const hot = (now - c.lastFlashAt) < 500;
                    const active = c.type === 'toggle' ? c.value === 'ON' : c.type === 'dial' ? true : hot;
                    return h('span', { className: `st-led ${hot ? 'hot' : active ? 'on' : ''}`, title: c.name });
                  })),
                  h('div.st-crew-bar',
                    holding
                      ? h('div.st-bar.thin', h('div.st-bar-fill.warp.js-order-bar', { 'data-holder': p.id, style: { width: `${pct}%` } }))
                      : h('span.st-crew-state', p.connected ? 'STANDBY' : 'OFFLINE')));
              }))),
          h('section.st-panel.st-log-panel',
            h('div.st-panel-head', h('h2', 'BRIDGE TELEMETRY'), h('span', `MISSED: ${s.totalMissed}`)),
            h('div.st-logs', s.logs.map((entry) =>
              h('div', { className: `st-log ${entry.kind}` },
                h('span.st-log-time', entry.time),
                h('span.st-log-msg', entry.text)))))));
    }

    const tvClasses = [
      'st-tv',
      flashingDamage ? 'flash-damage' : '',
      flashingGood ? 'flash-good' : '',
      s.alert ? 'has-alert' : '',
    ].filter(Boolean).join(' ');

    ctx.el.replaceChildren(
      h('div', { className: tvClasses },
        header,
        body,
        h('footer.st-footer',
          h('span', 'U.S.S. IMPROVISATION · BRIDGE DECK 01'),
          h('span', `ORDERS COMPLETED: ${s.totalOrders} · ALERTS SURVIVED: ${s.alertsCleared}`))));
  }

  function tickBarsOnly() {
    const now = Date.now();
    const tv = ctx.el.querySelector('.st-tv');
    if (tv) {
      tv.classList.toggle('flash-damage', now < s.hullFlashUntil);
      tv.classList.toggle('flash-good', now < s.goodFlashUntil);
    }
    const alertBar = ctx.el.querySelector('.js-alert-bar');
    if (alertBar && s.alert) {
      const pct = Math.max(0, Math.min(100, ((s.alert.expiresAt - now) / s.alert.durationMs) * 100));
      alertBar.style.width = `${pct}%`;
      const secEl = ctx.el.querySelector('.st-alert-sec');
      if (secEl) secEl.textContent = `${Math.max(0, (s.alert.expiresAt - now) / 1000).toFixed(1)}s`;
    }
    for (const bar of ctx.el.querySelectorAll('.js-order-bar')) {
      const holderId = bar.getAttribute('data-holder');
      const ord = s.orders.get(holderId);
      if (ord) {
        const pct = Math.max(0, Math.min(100, ((ord.expiresAt - now) / ord.durationMs) * 100));
        bar.style.width = `${pct}%`;
      }
    }
  }

  function onTick() {
    if (done || s.phase !== 'play') return;
    const now = Date.now();
    let changed = false;
    const dirtyPhones = new Set();

    for (const [holderId, ord] of [...s.orders.entries()]) {
      if (now < ord.expiresAt) continue;
      s.orders.delete(holderId);
      s.totalMissed++;
      const dmg = s.sector >= 4 ? 15 : 12;
      s.hull = Math.max(0, s.hull - dmg);
      s.hullFlashUntil = now + 700;
      const holder = s.players.get(holderId);
      if (holder) holder.missed++;
      ctx.sfx('buzz');
      addLog('err', `✕ MISSED: ${ord.text} (-${dmg}% HULL)`);
      changed = true;
      if (s.hull <= 0) {
        endGame(false);
        return;
      }
      if (holder?.connected) {
        issueOrder(holderId);
        dirtyPhones.add(holderId);
      }
    }

    if (s.alert && now >= s.alert.expiresAt) {
      const missing = connectedCrew().filter((p) => !s.alert.acked.has(p.id)).length;
      const dmg = Math.min(18, Math.max(8, missing * 5));
      s.hull = Math.max(0, s.hull - dmg);
      s.hullFlashUntil = now + 800;
      s.alert = null;
      ctx.sfx('buzz');
      addLog('err', `✕ IMPACT! -${dmg}% HULL (${missing} UNBRACED)`);
      changed = true;
      if (s.hull <= 0) {
        endGame(false);
        return;
      }
      syncPhones();
    } else if (!s.alert && s.alertCountThisSector === 0 && connectedCrew().length >= 2) {
      if (s.sectorDone >= Math.ceil(s.sectorGoal / 2) || (now - s.sectorPlayStart >= 8500)) {
        triggerAlert();
        return;
      }
    }

    if (changed) {
      if (dirtyPhones.size) syncPhones([...dirtyPhones]);
      renderTV();
    } else {
      tickBarsOnly();
    }
  }

  ctx.on('message', (player, data) => {
    if (!data || data.type !== 'st-act' || data.match !== s.match) return;
    if (data.action === 'control') handleControl(player, data.controlId);
    else if (data.action === 'alert') handleAlertAck(player);
    else if (data.action === 'replay' && s.phase === 'ended' && player.id === captainId() && Date.now() - s.endedAt >= 3800) {
      restartGame();
    } else if (data.action === 'lobby' && s.phase === 'ended' && player.id === captainId()) {
      done = true;
    }
  });

  ctx.on('join', (player) => {
    let pState = s.players.get(player.id);
    if (!pState) return;
    pState.connected = true;
    if (s.phase === 'play' && !s.orders.has(player.id)) {
      issueOrder(player.id);
    }
    syncPhones([player.id]);
    renderTV();
  });

  ctx.on('leave', (player) => {
    if (!player) return;
    const pState = s.players.get(player.id);
    if (!pState) return;
    pState.connected = false;
    s.orders.delete(player.id);
    const affected = [];
    for (const [holderId, ord] of [...s.orders.entries()]) {
      if (ord.ownerId === player.id) {
        s.orders.delete(holderId);
        if (issueOrder(holderId)) affected.push(holderId);
      }
    }
    if (affected.length) syncPhones(affected);
    renderTV();
  });

  try {
    await loaded;
    startSector(1);
    tickTimer = ctx.setInterval(onTick, 200);
    while (!done) await ctx.sleep(200);
  } finally {
    clearInterval(tickTimer);
    clearTimeout(phaseTimeout);
    css.remove();
    ctx.el.classList.remove('st-stage');
  }
}
