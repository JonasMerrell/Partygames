import { roseSvg, skullSvg, backSvg, lanternSvg } from './art.js';

export default async function (ctx) {
  const { h } = ctx;
  const connected = ctx.connected.slice(0, 6);
  if (connected.length < 3) {
    return ctx.say('Gather the Courtyard', 'Need at least 3 players to play Skull.', 3500);
  }

  const css = h('link', { rel: 'stylesheet', href: ctx.asset('style.css') });
  const loaded = new Promise((resolve) => {
    css.onload = resolve;
    css.onerror = resolve;
    setTimeout(resolve, 1500);
  });
  document.head.append(css);
  ctx.el.classList.add('sk-stage');

  const matchId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  const s = {
    match: matchId,
    round: 0,
    phase: 'opening',
    turnId: 0,
    firstPlayerIdx: 0,
    turnIdx: 0,
    bid: 0,
    bidderId: null,
    flips: [],
    discardPool: [],
    roundBanner: null,
    privateLoss: null,
    winnerId: null,
    winReason: '',
    log: [],
    players: [],
  };

  function initMatch() {
    s.round = 0;
    s.firstPlayerIdx = 0;
    s.turnId = 0;
    s.log = [];
    s.winnerId = null;
    s.winReason = '';
    s.players = ctx.shuffle(connected).map((cp) => ({
      id: cp.id,
      name: cp.name,
      color: cp.color,
      connected: Boolean(ctx.player(cp.id)?.connected),
      hand: ['rose', 'rose', 'rose', 'skull'],
      stack: [],
      points: 0,
      eliminated: false,
      passed: false,
      placedOpening: false,
    }));
  }

  initMatch();

  const sortHand = (hand) => hand.slice().sort((a, b) => (a === b ? 0 : a === 'rose' ? -1 : 1));
  const byId = (id) => s.players.find((p) => p.id === id);
  const activePlayers = () => s.players.filter((p) => !p.eliminated);
  const tableDiscs = () => s.players.reduce((sum, p) => sum + p.stack.length, 0);
  const captain = () => s.players.find((p) => ctx.player(p.id)?.connected) || s.players[0];

  function nextActiveIdx(fromIdx, pred = (p) => !p.eliminated) {
    const n = s.players.length;
    for (let step = 1; step <= n; step++) {
      const idx = (fromIdx + step) % n;
      if (pred(s.players[idx])) return idx;
    }
    return fromIdx;
  }

  function pushLog(msg) {
    s.log.push(msg);
    if (s.log.length > 3) s.log.shift();
  }

  let wakeFn = null;
  const wake = () => {
    if (wakeFn) {
      const f = wakeFn;
      wakeFn = null;
      f();
    }
  };

  async function waitUntil(seconds, pred) {
    const stop = ctx.clock(seconds);
    const deadline = Date.now() + seconds * 1000;
    try {
      while (!pred() && Date.now() < deadline) {
        const ms = Math.min(200, Math.max(20, deadline - Date.now()));
        await Promise.race([
          ctx.sleep(ms),
          new Promise((r) => { wakeFn = r; }),
        ]);
        wakeFn = null;
        await ctx.sleep(0);
      }
      return pred();
    } finally {
      wakeFn = null;
      stop();
    }
  }

  const sentViews = new Map();
  let phoneTimer = null;
  let lastPhoneAt = 0;

  function statusSummary() {
    const cur = s.players[s.turnIdx];
    const bidder = byId(s.bidderId);
    const total = tableDiscs();
    if (s.phase === 'opening') {
      const done = activePlayers().filter((p) => p.placedOpening).length;
      return {
        pill: 'Opening Placement',
        headline: 'Place Your First Coaster',
        sub: `Everyone secretly places 1 coaster face-down (${done}/${activePlayers().length} ready).`,
      };
    }
    if (s.phase === 'play') {
      return {
        pill: 'Place or Challenge',
        headline: `${cur?.name || ''}'s Turn`,
        sub: cur?.hand.length
          ? `${cur.name} can stack another coaster or start bidding (1–${total}).`
          : `${cur?.name || ''} has no coasters left in hand and must start bidding!`,
      };
    }
    if (s.phase === 'bid') {
      return {
        pill: 'Bidding War',
        headline: `${cur?.name || ''}: Raise or Pass?`,
        sub: `${bidder?.name || ''} bids ${s.bid} Rose${s.bid === 1 ? '' : 's'} · Max possible: ${total}.`,
      };
    }
    if (s.phase === 'flip_own') {
      return {
        pill: 'The Flip',
        headline: `${bidder?.name || ''} Must Flip ${s.bid}!`,
        sub: `Revealing ${bidder?.name || ''}'s own stack first (${s.flips.length}/${s.bid})…`,
      };
    }
    if (s.phase === 'flip_pick') {
      const left = s.bid - s.flips.length;
      if (left <= 0) {
        return {
          pill: 'The Flip',
          headline: `All ${s.bid} Roses Flipped!`,
          sub: `${bidder?.name || ''} cleared the challenge!`,
        };
      }
      return {
        pill: 'The Flip',
        headline: `${bidder?.name || ''} Needs ${left} More Rose${left === 1 ? '' : 's'}!`,
        sub: `${bidder?.name || ''} is picking an opponent’s top coaster on their phone.`,
      };
    }
    if (s.phase === 'discard') {
      return {
        pill: 'Own Skull Hit',
        headline: `💀 ${bidder?.name || ''} Hit Their Own Skull!`,
        sub: `${bidder?.name || ''} is choosing 1 coaster to discard permanently.`,
      };
    }
    if (s.phase === 'round_end') {
      return {
        pill: s.roundBanner?.kind === 'win' ? 'Challenge Won' : 'Skull Shattered',
        headline: s.roundBanner?.title || 'Round Over',
        sub: s.roundBanner?.sub || '',
      };
    }
    return { pill: 'Victory', headline: '', sub: '' };
  }

  function buildPhoneView(p) {
    const info = statusSummary();
    const cur = s.players[s.turnIdx];
    const bidder = byId(s.bidderId);
    const total = tableDiscs();
    const act = activePlayers();
    const targets = s.phase === 'flip_pick'
      ? act
        .filter((o) => o.id !== s.bidderId && o.stack.some((d) => !d.revealed))
        .map((o) => ({
          id: o.id,
          name: o.name,
          color: o.color,
          unflipped: o.stack.filter((d) => !d.revealed).length,
        }))
      : [];

    return {
      color: '#e63946',
      skull: {
        match: s.match,
        round: s.round,
        phase: s.phase,
        turnId: s.turnId,
        points: p.points,
        eliminated: p.eliminated,
        passed: p.passed,
        placedOpening: p.placedOpening,
        openPlacedCount: act.filter((x) => x.placedOpening).length,
        activeCount: act.length,
        hand: p.hand,
        myStack: p.stack.map((d) => d.type),
        totalOnTable: total,
        isMyTurn: cur?.id === p.id,
        turnName: cur?.name || '',
        bid: s.bid,
        bidderId: s.bidderId,
        bidderName: bidder?.name || '',
        flipsDone: s.flips.length,
        targets,
        discardPool: p.id === s.bidderId ? s.discardPool : [],
        roundBanner: s.roundBanner,
        privateLoss: s.privateLoss?.id === p.id ? s.privateLoss.type : null,
        winnerId: s.winnerId,
        winnerName: byId(s.winnerId)?.name || '',
        winReason: s.winReason,
        isCaptain: captain()?.id === p.id,
        statusHeadline: info.headline,
        statusSub: info.sub,
      },
    };
  }

  function flushPhones() {
    phoneTimer = null;
    lastPhoneAt = Date.now();
    const groups = new Map();
    for (const p of s.players) {
      const view = buildPhoneView(p);
      const key = JSON.stringify(view);
      if (sentViews.get(p.id) === key) continue;
      sentViews.set(p.id, key);
      if (!groups.has(key)) groups.set(key, { ids: [], view });
      groups.get(key).ids.push(p.id);
    }
    for (const { ids, view } of groups.values()) {
      ctx.show(ids, view);
    }
  }

  function schedulePhones(immediate = false) {
    if (immediate) {
      if (phoneTimer) { clearTimeout(phoneTimer); phoneTimer = null; }
      flushPhones();
      return;
    }
    if (!phoneTimer) {
      const delay = Math.max(0, 120 - (Date.now() - lastPhoneAt));
      phoneTimer = ctx.setTimeout(flushPhones, delay);
    }
  }

  function renderMat(p) {
    const cur = s.players[s.turnIdx];
    const isTurn = (s.phase === 'play' || s.phase === 'bid') && cur?.id === p.id && !p.eliminated;
    const isBidder = (s.phase === 'bid' || s.phase === 'flip_own' || s.phase === 'flip_pick' || s.phase === 'discard') && s.bidderId === p.id;

    let statusText = 'Ready';
    let statusCls = '';
    if (p.eliminated) {
      statusText = 'Eliminated';
      statusCls = '.out';
    } else if (!p.connected) {
      statusText = 'Offline';
      statusCls = '.out';
    } else if (s.phase === 'opening') {
      statusText = p.placedOpening ? 'Placed ✓' : 'Choosing…';
      statusCls = p.placedOpening ? '.done' : '.active';
    } else if (s.phase === 'play') {
      statusText = isTurn ? 'Active Turn' : 'Waiting';
      statusCls = isTurn ? '.active' : '';
    } else if (s.phase === 'bid') {
      if (isTurn) { statusText = 'Your Bid'; statusCls = '.active'; }
      else if (p.id === s.bidderId) { statusText = `High Bid: ${s.bid}`; statusCls = '.done'; }
      else if (p.passed) { statusText = 'Passed'; statusCls = '.passed'; }
      else { statusText = 'Waiting'; }
    } else if (s.phase === 'flip_own' || s.phase === 'flip_pick' || s.phase === 'discard') {
      if (p.id === s.bidderId) { statusText = `Challenger (${s.bid})`; statusCls = '.active'; }
      else {
        const left = p.stack.filter((d) => !d.revealed).length;
        statusText = left ? `${left} Unflipped` : 'All Flipped';
      }
    } else if (s.phase === 'round_end') {
      statusText = p.id === s.bidderId && s.roundBanner?.kind === 'win' ? '+1 Point!' : `${p.hand.length + p.stack.length} Left`;
      if (p.id === s.bidderId && s.roundBanner?.kind === 'win') statusCls = '.done';
    }

    const totalLeft = p.hand.length + p.stack.length;
    const countText = p.eliminated
      ? 'Spectating'
      : `${p.stack.length} on mat · ${p.hand.length} in hand`;

    const stackEl = p.stack.length
      ? p.stack.map((d) => h('div.sk-stack-coaster' + (d.revealed ? '.is-revealed' : ''),
          d.revealed
            ? (d.type === 'skull' ? skullSvg() : roseSvg())
            : backSvg('sk-svg-disc', p.color)))
      : h('span.sk-empty-mat', p.eliminated ? 'Out of Coasters' : `${totalLeft} in Hand`);

    return h('article.sk-mat' + (isTurn ? '.is-turn' : '') + (isBidder ? '.is-bidder' : '') + (p.eliminated ? '.is-out' : ''),
      h('div.sk-mat-head',
        h('div.sk-mat-id',
          h('span.sk-dot', { style: { '--pc': p.color } }),
          h('span.sk-mat-name', p.name)),
        h('div.sk-lanterns',
          lanternSvg(p.points >= 1),
          lanternSvg(p.points >= 2),
          h('span.sk-mat-pts', `${p.points}/2`))),
      h('div.sk-mat-stack', stackEl),
      h('div.sk-mat-foot',
        h('span.sk-mat-counts', countText),
        h('span.sk-mat-status' + statusCls, statusText)));
  }

  let replayChoice = null; // 'replay' | 'lobby'

  function renderTV(immediatePhones = false) {
    const info = statusSummary();
    const total = tableDiscs();
    const bidder = byId(s.bidderId);

    if (s.phase === 'victory') {
      const winner = byId(s.winnerId);
      const ranked = s.players.slice().sort((a, b) =>
        (b.points - a.points) || ((b.hand.length + b.stack.length) - (a.hand.length + a.stack.length)));
      ctx.el.replaceChildren(h('div.sk-host',
        h('header.sk-topbar',
          h('div.sk-brand-wrap', h('h1.sk-brand', 'SKULL'), h('span.sk-round-pill', `Round ${s.round}`)),
          h('span.sk-phase-pill', 'Courtyard Champion'),
          h('span.sk-table-pill', 'First to 2 Points')),
        h('section.sk-victory',
          h('div.sk-victory-emblem', roseSvg(), skullSvg(), roseSvg()),
          h('p.sk-victory-eyebrow', 'Champion of the Courtyard'),
          h('h2.sk-victory-title', `${winner?.name || 'Someone'} Claims Victory!`),
          h('p.sk-victory-sub', s.winReason),
          h('div.sk-standings', ranked.map((p, idx) =>
            h('div.sk-standings-row' + (p.id === s.winnerId ? '.first' : ''),
              h('span.sk-dot', { style: { '--pc': p.color } }),
              h('span.sk-standings-name', `${idx + 1}. ${p.name}`),
              h('span.sk-standings-meta', `${p.points}/2 ★ · ${p.hand.length + p.stack.length} discs`)))),
          h('div.sk-tv-actions',
            h('button.sk-tv-btn', { onclick: () => { replayChoice = 'replay'; wake(); } }, 'Play Again (Same Players)'),
            h('button.sk-tv-btn.secondary', { onclick: () => { replayChoice = 'lobby'; wake(); } }, 'Back to Lobby')))));
      schedulePhones(true);
      return;
    }

    const showTrail = ['flip_own', 'flip_pick', 'discard', 'round_end'].includes(s.phase) && s.bid > 0;
    const trailOffset = s.bid > 10 ? Math.max(0, s.flips.length - 10) : 0;
    const trailCount = Math.min(s.bid - trailOffset, 10);
    const centerVisual = showTrail
      ? h('div.sk-flip-trail-wrap',
          h('span.sk-bid-label', `Flips ${s.flips.length} / ${s.bid}`),
          h('div.sk-flip-trail', Array.from({ length: trailCount }, (_, i) => {
            const idx = trailOffset + i;
            const f = s.flips[idx];
            if (!f) return h('div.sk-flip-slot', String(idx + 1));
            return h('div.sk-flip-slot.filled', f.type === 'skull' ? skullSvg() : roseSvg());
          })))
      : h('div.sk-bid-box',
          h('span.sk-bid-label', s.bid > 0 ? 'Current Bid' : 'On Table'),
          h('span.sk-bid-num', String(s.bid > 0 ? s.bid : total)),
          h('span.sk-bid-label', s.bid > 0 ? (bidder?.name || '') : 'Coasters'));

    const centerCls = s.phase === 'round_end'
      ? (s.roundBanner?.kind === 'win' ? '.is-win' : '.is-skull')
      : s.phase === 'discard' ? '.is-skull' : '';

    ctx.el.replaceChildren(h('div.sk-host',
      h('header.sk-topbar',
        h('div.sk-brand-wrap',
          h('h1.sk-brand', 'SKULL'),
          h('span.sk-round-pill', `Round ${s.round}`)),
        h('span.sk-phase-pill', info.pill),
        h('span.sk-table-pill', `${total} Coaster${total === 1 ? '' : 's'} on Table`)),
      h('section.sk-center' + centerCls,
        h('div.sk-center-copy',
          h('h2.sk-headline', info.headline),
          h('p.sk-subline', info.sub),
          s.log.length > 0 && h('p.sk-log', s.log.join('  ·  '))),
        h('div.sk-center-visual', centerVisual)),
      h('section.sk-mats', { 'data-count': String(s.players.length) }, s.players.map(renderMat))));

    schedulePhones(immediatePhones);
  }

  function placeDisc(p, idx, isOpening) {
    const i = Number.isInteger(idx) && idx >= 0 && idx < p.hand.length ? idx : Math.floor(Math.random() * p.hand.length);
    const [disc] = p.hand.splice(i, 1);
    p.stack.push({ type: disc, revealed: false });
    if (isOpening) p.placedOpening = true;
    ctx.sfx('pop');
  }

  function startBid(p, rawBid) {
    const max = tableDiscs();
    const bid = Math.max(1, Math.min(max, Number(rawBid) || 1));
    s.bid = bid;
    s.bidderId = p.id;
    for (const pl of s.players) pl.passed = false;
    ctx.sfx('ding');
    ctx.music('tense');
    pushLog(`${p.name} opened bid at ${bid}`);
  }

  ctx.on('message', (player, data) => {
    if (!player || data?.type !== 'skull-action' || data.match !== s.match) return;
    const p = byId(player.id);
    if (!p) return;

    if (s.phase === 'victory' && player.id === captain()?.id) {
      if (data.action === 'replay' || data.action === 'lobby') {
        replayChoice = data.action;
        wake();
      }
      return;
    }

    if (data.turnId !== s.turnId || p.eliminated) return;

    if (s.phase === 'opening' && data.action === 'place_open' && !p.placedOpening && p.hand.length > 0) {
      placeDisc(p, data.index, true);
      renderTV(false);
      wake();
      return;
    }

    const cur = s.players[s.turnIdx];
    if (s.phase === 'play' && cur?.id === p.id) {
      if (data.action === 'place' && p.hand.length > 0) {
        placeDisc(p, data.index, false);
        pushLog(`${p.name} stacked a coaster`);
        s.turnIdx = nextActiveIdx(s.turnIdx);
        s.turnId++;
        renderTV(true);
        wake();
      } else if (data.action === 'start_bid') {
        startBid(p, data.bid);
        s.turnId++;
        wake();
      }
      return;
    }

    if (s.phase === 'bid' && cur?.id === p.id) {
      const max = tableDiscs();
      if (data.action === 'raise' && Number.isInteger(data.bid) && data.bid > s.bid && data.bid <= max) {
        s.bid = data.bid;
        s.bidderId = p.id;
        ctx.sfx('ding');
        pushLog(`${p.name} raised to ${s.bid}`);
        s.turnId++;
        wake();
      } else if (data.action === 'pass') {
        p.passed = true;
        ctx.sfx('tock');
        pushLog(`${p.name} passed`);
        s.turnId++;
        wake();
      }
      return;
    }

    if (s.phase === 'flip_pick' && p.id === s.bidderId && data.action === 'pick_flip') {
      const target = byId(data.targetId);
      if (!target || target.id === p.id || !target.stack.some((d) => !d.revealed)) return;
      for (let i = target.stack.length - 1; i >= 0; i--) {
        if (!target.stack[i].revealed) {
          target.stack[i].revealed = true;
          s.flips.push({ ownerId: target.id, type: target.stack[i].type });
          break;
        }
      }
      s.turnId++;
      wake();
      return;
    }

    if (s.phase === 'discard' && p.id === s.bidderId && data.action === 'discard') {
      const idx = Number.isInteger(data.index) && data.index >= 0 && data.index < s.discardPool.length ? data.index : -1;
      if (idx < 0) return;
      s.discardChosen = idx;
      s.turnId++;
      wake();
    }
  });

  ctx.on('join', (p) => {
    const sp = p && byId(p.id);
    if (sp) {
      sp.connected = true;
      sentViews.delete(sp.id);
      renderTV(true);
    }
  });

  ctx.on('leave', (p) => {
    const sp = p && byId(p.id);
    if (sp) {
      sp.connected = false;
      renderTV(true);
      wake();
    }
  });

  async function runOpeningPhase() {
    s.phase = 'opening';
    s.turnId++;
    renderTV(true);

    const allDone = await waitUntil(30, () => activePlayers().every((p) => p.placedOpening));
    for (const p of activePlayers()) {
      if (!p.placedOpening && p.hand.length > 0) placeDisc(p, -1, true);
    }
    if (!allDone) ctx.sfx('timeup');
    pushLog('Opening coasters placed');
  }

  async function runPlayPhase() {
    s.phase = 'play';
    s.turnIdx = s.firstPlayerIdx;
    if (s.players[s.turnIdx]?.eliminated) s.turnIdx = nextActiveIdx(s.turnIdx);
    s.turnId++;

    while (s.phase === 'play') {
      const cur = s.players[s.turnIdx];
      const beforeTurn = s.turnId;
      renderTV(true);
      const secs = ctx.player(cur.id)?.connected ? 30 : 5;
      await waitUntil(secs, () => s.turnId !== beforeTurn);

      if (s.turnId === beforeTurn) {
        if (cur.hand.length > 0) {
          placeDisc(cur, -1, false);
          pushLog(`${cur.name} stacked a coaster`);
          s.turnIdx = nextActiveIdx(s.turnIdx);
          s.turnId++;
        } else {
          startBid(cur, 1);
          s.turnId++;
        }
      }
      if (s.bid > 0) break;
    }
  }

  async function runBidPhase() {
    if (s.bid >= tableDiscs()) return;
    s.phase = 'bid';
    s.turnIdx = nextActiveIdx(s.turnIdx, (p) => !p.eliminated && !p.passed);
    s.turnId++;

    while (true) {
      const remaining = s.players.filter((p) => !p.eliminated && !p.passed);
      if (remaining.length <= 1 || s.bid >= tableDiscs()) break;
      if (s.players[s.turnIdx]?.id === s.bidderId || s.players[s.turnIdx]?.passed || s.players[s.turnIdx]?.eliminated) {
        s.turnIdx = nextActiveIdx(s.turnIdx, (p) => !p.eliminated && !p.passed && p.id !== s.bidderId);
        if (s.players[s.turnIdx]?.id === s.bidderId) break;
      }

      const cur = s.players[s.turnIdx];
      const beforeTurn = s.turnId;
      renderTV(true);
      const secs = ctx.player(cur.id)?.connected ? 25 : 5;
      await waitUntil(secs, () => s.turnId !== beforeTurn);

      if (s.turnId === beforeTurn) {
        cur.passed = true;
        ctx.sfx('tock');
        pushLog(`${cur.name} passed`);
        s.turnId++;
      }

      if (s.bid >= tableDiscs()) break;
      const left = s.players.filter((p) => !p.eliminated && !p.passed);
      if (left.length <= 1) break;
      s.turnIdx = nextActiveIdx(s.turnIdx, (p) => !p.eliminated && !p.passed);
    }
  }

  async function finishRoundWithWin(bidder) {
    bidder.points++;
    ctx.sfx('win');
    s.firstPlayerIdx = s.players.indexOf(bidder);
    if (bidder.points >= 2) {
      s.winnerId = bidder.id;
      s.winReason = 'Completed 2 fearless challenges!';
      s.phase = 'victory';
      ctx.music('party');
      renderTV(true);
      return;
    }
    s.roundBanner = {
      kind: 'win',
      title: `🌹 ${bidder.name} Wins the Challenge!`,
      sub: `Flipped ${s.bid} Rose${s.bid === 1 ? '' : 's'}! (+1 Point · ${bidder.points}/2)`,
    };
    s.phase = 'round_end';
    s.turnId++;
    renderTV(true);
    await ctx.sleep(3400);
  }

  async function finishRoundWithSkull(bidder, owner) {
    const ownSkull = owner.id === bidder.id;
    const pool = sortHand([...bidder.hand, ...bidder.stack.map((d) => d.type)]);
    let lostType;

    if (ownSkull && pool.length >= 2) {
      s.phase = 'discard';
      s.discardPool = pool;
      s.discardChosen = null;
      s.turnId++;
      renderTV(true);
      const secs = ctx.player(bidder.id)?.connected ? 25 : 5;
      await waitUntil(secs, () => s.discardChosen !== null);
      const idx = s.discardChosen !== null ? s.discardChosen : Math.floor(Math.random() * pool.length);
      lostType = pool.splice(idx, 1)[0];
      bidder.hand = sortHand(pool);
      bidder.stack = [];
    } else {
      const idx = Math.floor(Math.random() * pool.length);
      lostType = pool.splice(idx, 1)[0];
      bidder.hand = sortHand(pool);
      bidder.stack = [];
      s.privateLoss = { id: bidder.id, type: lostType };
    }

    // Return everyone else's coasters to hand
    for (const p of s.players) {
      if (p.id !== bidder.id) {
        p.hand = sortHand([...p.hand, ...p.stack.map((d) => d.type)]);
        p.stack = [];
      }
    }

    if (bidder.hand.length === 0) {
      bidder.eliminated = true;
      ctx.sfx('lose');
    }

    // Next first player: Skull owner if opponent & active, else bidder if active, else next clockwise
    if (!ownSkull && !owner.eliminated) {
      s.firstPlayerIdx = s.players.indexOf(owner);
    } else if (!bidder.eliminated) {
      s.firstPlayerIdx = s.players.indexOf(bidder);
    } else {
      s.firstPlayerIdx = nextActiveIdx(s.players.indexOf(bidder));
    }

    const survivors = activePlayers();
    if (survivors.length <= 1) {
      const champ = survivors[0] || owner;
      s.winnerId = champ.id;
      s.winReason = 'Last player with coasters remaining!';
      s.phase = 'victory';
      ctx.sfx('win');
      ctx.music('party');
      renderTV(true);
      return;
    }

    s.roundBanner = {
      kind: 'skull',
      title: ownSkull ? `💀 ${bidder.name} Hit Their Own Skull!` : `💀 ${bidder.name} Hit ${owner.name}'s Skull!`,
      sub: bidder.eliminated
        ? `${bidder.name} lost their final coaster and is eliminated!`
        : `${bidder.name} permanently lost 1 coaster (${bidder.hand.length} left).`,
    };
    s.phase = 'round_end';
    s.turnId++;
    renderTV(true);
    await ctx.sleep(3400);
  }

  async function runFlipPhase() {
    const bidder = byId(s.bidderId);
    s.flips = [];
    s.phase = 'flip_own';
    s.turnId++;
    renderTV(true);

    // 1. Auto-flip bidder's own stack top-to-bottom dramatically
    for (let i = bidder.stack.length - 1; i >= 0; i--) {
      await ctx.sleep(850);
      const disc = bidder.stack[i];
      disc.revealed = true;
      s.flips.push({ ownerId: bidder.id, type: disc.type });
      if (disc.type === 'skull') {
        ctx.sfx('buzz');
        renderTV(true);
        await ctx.sleep(1000);
        await finishRoundWithSkull(bidder, bidder);
        return;
      }
      ctx.sfx('pop');
      renderTV(true);
      if (s.flips.length >= s.bid) {
        await ctx.sleep(750);
        await finishRoundWithWin(bidder);
        return;
      }
    }

    // 2. Bidder picks opponents' top coasters
    while (s.flips.length < s.bid) {
      s.phase = 'flip_pick';
      s.turnId++;
      const beforeFlips = s.flips.length;
      renderTV(true);

      const secs = ctx.player(bidder.id)?.connected ? 25 : 5;
      await waitUntil(secs, () => s.flips.length > beforeFlips);

      if (s.flips.length === beforeFlips) {
        const avail = activePlayers().filter((o) => o.id !== bidder.id && o.stack.some((d) => !d.revealed));
        if (!avail.length) break;
        const target = ctx.pick(avail);
        for (let i = target.stack.length - 1; i >= 0; i--) {
          if (!target.stack[i].revealed) {
            target.stack[i].revealed = true;
            s.flips.push({ ownerId: target.id, type: target.stack[i].type });
            break;
          }
        }
      }

      const lastFlip = s.flips[s.flips.length - 1];
      if (lastFlip?.type === 'skull') {
        ctx.sfx('buzz');
        renderTV(true);
        await ctx.sleep(1100);
        await finishRoundWithSkull(bidder, byId(lastFlip.ownerId));
        return;
      }
      ctx.sfx('pop');
      renderTV(true);
      await ctx.sleep(650);
    }

    await finishRoundWithWin(bidder);
  }

  try {
    await loaded;
    while (true) {
      // Play rounds until a winner is crowned
      while (s.phase !== 'victory') {
        s.round++;
        for (const p of s.players) {
          if (!p.eliminated) {
            p.hand = sortHand([...p.hand, ...p.stack.map((d) => d.type)]);
            p.stack = [];
            p.passed = false;
            p.placedOpening = false;
          }
        }
        if (s.players[s.firstPlayerIdx]?.eliminated) {
          s.firstPlayerIdx = nextActiveIdx(s.firstPlayerIdx);
        }
        s.bid = 0;
        s.bidderId = null;
        s.flips = [];
        s.discardPool = [];
        s.roundBanner = null;
        s.privateLoss = null;
        s.log = [];
        ctx.music('party');

        await runOpeningPhase();
        await runPlayPhase();
        await runBidPhase();
        await runFlipPhase();
      }

      replayChoice = null;
      await waitUntil(25, () => replayChoice !== null);
      if (replayChoice === 'replay') {
        initMatch();
        s.phase = 'opening';
        continue;
      }
      break;
    }
    ctx.end();
  } finally {
    if (phoneTimer) clearTimeout(phoneTimer);
    css.remove();
    ctx.el.classList.remove('sk-stage');
  }
}
