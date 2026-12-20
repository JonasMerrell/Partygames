import {
  FACE_NAMES,
  renderDieSvg,
  renderCupSvg,
  isHigherBid,
} from './dice.js';

const STARTING_DICE = 5;
const TURN_SECONDS = 25;

const rollDie = () => Math.floor(Math.random() * 6) + 1;
const rollHand = (count) => Array.from({ length: count }, rollDie).sort((a, b) => a - b);

export default async function (ctx) {
  const { h } = ctx;
  const connected = ctx.connected;
  if (connected.length < 2 || connected.length > 10) {
    return ctx.say("Liar's Dice", 'Gather 2–10 players to take a seat at the table.', 3500);
  }

  const css = h('link', { rel: 'stylesheet', href: ctx.asset('style.css') });
  const loaded = new Promise((resolve, reject) => {
    css.onload = resolve;
    css.onerror = () => reject(new Error("Could not load Liar's Dice styles."));
  });
  document.head.append(css);
  ctx.el.classList.add('ld-stage');

  const matchId = crypto.randomUUID();
  const seats = ctx.shuffle(connected).map((p, idx) => ({
    id: p.id,
    name: p.name,
    color: p.color,
    seatNum: idx + 1,
    connected: true,
    diceCount: STARTING_DICE,
    dice: [],
    eliminatedOrder: 0,
  }));

  const state = {
    match: matchId,
    round: 0,
    turn: 0,
    phase: 'rolling', // rolling | bidding | reveal | finished
    activeIdx: 0,
    bid: null,        // { qty, face, bidderId, bidderName }
    history: [],      // last few bids this round
    reveal: null,     // { challengerId, bidderId, bid, totalMatching, faceMatches, wildMatches, loserId, loserEliminated }
    winnerId: null,
    elimCounter: 0,
  };

  let turnDeadline = 0;
  let turnTimer = null;
  let phaseTimeout = null;
  let stopBarClock = null;
  let done = false;
  const sentViews = new Map();

  const livingSeats = () => seats.filter((s) => s.diceCount > 0);
  const totalDiceOnTable = () => seats.reduce((sum, s) => sum + s.diceCount, 0);
  const seatById = (id) => seats.find((s) => s.id === id);

  function clearPhaseTimeout() {
    if (phaseTimeout) {
      clearTimeout(phaseTimeout);
      phaseTimeout = null;
    }
  }

  function schedulePhase(fn, ms) {
    clearPhaseTimeout();
    phaseTimeout = ctx.setTimeout(() => {
      phaseTimeout = null;
      fn();
    }, ms);
  }

  function clearTurnTimers() {
    if (turnTimer) {
      clearInterval(turnTimer);
      turnTimer = null;
    }
    if (stopBarClock) {
      stopBarClock();
      stopBarClock = null;
    }
    turnDeadline = 0;
  }

  function nextLivingIndex(fromIdx) {
    for (let step = 1; step <= seats.length; step++) {
      const idx = (fromIdx + step) % seats.length;
      if (seats[idx].diceCount > 0) return idx;
    }
    return fromIdx;
  }

  function phonePayloadFor(seat) {
    const active = seats[state.activeIdx];
    const isMyTurn = state.phase === 'bidding' && active?.id === seat.id && seat.diceCount > 0;
    return {
      ld: {
        match: state.match,
        round: state.round,
        turn: state.turn,
        phase: state.phase,
        totalDice: totalDiceOnTable(),
        dice: seat.dice,
        diceCount: seat.diceCount,
        eliminated: seat.diceCount <= 0,
        isMyTurn,
        activeName: active?.name || '',
        activeId: active?.id || '',
        bid: state.bid,
        reveal: state.reveal,
        winner: state.winnerId ? { id: state.winnerId, name: seatById(state.winnerId)?.name || '' } : null,
        secondsLeft: turnDeadline ? Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)) : 0,
        seats: seats.map((s) => ({
          id: s.id,
          name: s.name,
          diceCount: s.diceCount,
        })),
      },
      color: '#d4a373',
    };
  }

  function sendPhones(force = false) {
    for (const seat of seats) {
      const payload = phonePayloadFor(seat);
      const key = JSON.stringify(payload);
      if (!force && sentViews.get(seat.id) === key) continue;
      sentViews.set(seat.id, key);
      ctx.show([seat.id], payload);
    }
  }

  function updateTvTimerText() {
    const left = turnDeadline ? Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)) : 0;
    const el = ctx.el.querySelector('.ld-timer');
    if (el) {
      el.textContent = `⏱ ${left}s`;
      el.classList.toggle('is-urgent', left <= 5);
    }
    const phoneLeft = left;
    return phoneLeft;
  }

  function startTurnClock() {
    clearTurnTimers();
    turnDeadline = Date.now() + TURN_SECONDS * 1000;
    stopBarClock = ctx.clock(TURN_SECONDS);
    const expectedTurn = state.turn;
    turnTimer = ctx.setInterval(() => {
      if (state.phase !== 'bidding' || state.turn !== expectedTurn) {
        clearTurnTimers();
        return;
      }
      const left = updateTvTimerText();
      if (left <= 0) {
        clearTurnTimers();
        // Auto-resolve so games never stall: call LIAR! if a bid exists, else open with 1x2
        const active = seats[state.activeIdx];
        if (!active) return;
        if (state.bid) {
          resolveLiar(active);
        } else {
          applyBid(active, 1, 2);
        }
      }
    }, 250);
  }

  function renderBidVisual(bid) {
    if (!bid) return null;
    return h('div.ld-bid-chip',
      h('span.ld-bid-qty', `${bid.qty} ×`),
      h('span.ld-bid-die', renderDieSvg(bid.face, { highlight: true })),
      h('span.ld-bid-face', FACE_NAMES[bid.face]),
    );
  }

  function render() {
    const totalDice = totalDiceOnTable();
    const active = seats[state.activeIdx];
    const cols = seats.length <= 5 ? seats.length : seats.length <= 6 ? 3 : seats.length <= 8 ? 4 : 5;
    const leftSecs = turnDeadline ? Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)) : 0;

    let bannerLeft;
    let bannerRight;

    if (state.phase === 'rolling') {
      bannerLeft = h('div.ld-banner-main',
        h('div.ld-banner-kicker', `ROUND ${state.round} · SHAKING THE CUPS`),
        h('h2.ld-banner-title', 'Eyes on your own cup!'),
        h('p.ld-banner-sub', 'Each sailor rolls in secret. Ones (★) are wild for every bid.'),
      );
      bannerRight = h('div.ld-banner-status',
        h('span.ld-pill.is-amber', `${totalDice} Dice on Table`),
      );
    } else if (state.phase === 'bidding') {
      bannerLeft = h('div.ld-banner-main',
        h('div.ld-banner-kicker', state.bid ? 'CURRENT TABLE BID' : 'OPENING BID'),
        state.bid
          ? h('div.ld-bid-hero',
              renderBidVisual(state.bid),
              h('div.ld-bid-by', 'Called by ', h('span.pname', { style: { '--pc': seatById(state.bid.bidderId)?.color || '#d4a373' } }, state.bid.bidderName)),
            )
          : h('h2.ld-banner-title', 'Open the bidding!'),
        state.history.length > 1
          ? h('div.ld-history', 'Recent: ', ...state.history.slice(-4, -1).reverse().map((b) =>
              h('span.ld-hist-item', `${b.bidderName}: ${b.qty}×${b.face}`),
            ))
          : h('p.ld-banner-sub', state.bid
              ? 'Next player must raise the bid or call LIAR!'
              : 'Pick a quantity and face (2–6) on your phone.'),
      );
      bannerRight = h('div.ld-turn-card',
        h('span.ld-turn-label', 'ON THE CLOCK'),
        h('span.pname.ld-turn-name', { style: { '--pc': active.color } }, active.name),
        h('span.ld-timer' + (leftSecs <= 5 ? '.is-urgent' : ''), `⏱ ${leftSecs}s`),
      );
    } else if (state.phase === 'reveal') {
      const rv = state.reveal;
      const challenger = seatById(rv.challengerId);
      const bidder = seatById(rv.bidderId);
      const loser = seatById(rv.loserId);
      const bidHolds = rv.totalMatching >= rv.bid.qty;
      bannerLeft = h('div.ld-banner-main',
        h('div.ld-banner-kicker', 'CUPS UP! THE TRUTH ON THE OAK'),
        h('div.ld-reveal-headline',
          h('span.pname', { style: { '--pc': challenger.color } }, challenger.name),
          ' called ',
          h('strong.ld-liar-word', 'LIAR!'),
          ' on ',
          h('span.pname', { style: { '--pc': bidder.color } }, bidder.name),
          `’s ${rv.bid.qty} × `,
          h('span.ld-inline-die', renderDieSvg(rv.bid.face, { highlight: true })),
        ),
        h('p.ld-reveal-tally',
          `Table count: `,
          h('strong.ld-gold-num', `${rv.totalMatching}`),
          ` (${rv.faceMatches} ${FACE_NAMES[rv.bid.face]} + ${rv.wildMatches} ★ Wild) vs bid of `,
          h('strong', `${rv.bid.qty}`),
        ),
      );
      bannerRight = h('div.ld-verdict-card' + (bidHolds ? '.is-holds' : '.is-caught'),
        h('span.ld-verdict-badge', bidHolds ? 'BID HOLDS!' : 'CAUGHT BLUFFING!'),
        h('div.ld-verdict-loss',
          h('span.pname', { style: { '--pc': loser.color } }, loser.name),
          rv.loserEliminated ? ' loses final die — OUT!' : ' loses 1 die!',
        ),
      );
    } else {
      const winner = seatById(state.winnerId);
      bannerLeft = h('div.ld-banner-main',
        h('div.ld-banner-kicker', 'LAST CUP STANDING'),
        h('h2.ld-banner-title', '🏆 ', h('span.pname', { style: { '--pc': winner.color } }, winner.name), ' rules the tavern!'),
        h('p.ld-banner-sub', `Survived ${state.round} rounds with ${winner.diceCount} ${winner.diceCount === 1 ? 'die' : 'dice'} left.`),
      );
      bannerRight = h('div.ld-banner-status',
        h('button.ld-finish-btn', { onclick: () => { done = true; } }, 'Continue →'),
      );
    }

    const seatCards = seats.map((s) => {
      const isActive = state.phase === 'bidding' && active?.id === s.id;
      const isLastBidder = state.phase === 'bidding' && state.bid?.bidderId === s.id;
      const isOut = s.diceCount <= 0;
      const isReveal = state.phase === 'reveal';
      const isLoser = isReveal && state.reveal?.loserId === s.id;
      const isChallenger = isReveal && state.reveal?.challengerId === s.id;
      const isWinner = state.phase === 'finished' && state.winnerId === s.id;

      let statusLabel = 'Waiting';
      if (!s.connected && !isOut) statusLabel = 'Away';
      else if (isWinner) statusLabel = '🏆 Winner';
      else if (isOut) statusLabel = '☠️ Spectator';
      else if (isLoser) statusLabel = '−1 Die';
      else if (isChallenger) statusLabel = 'Called LIAR!';
      else if (isActive) statusLabel = 'Bidding Now';
      else if (isLastBidder) statusLabel = `Bid ${state.bid.qty}×${state.bid.face}`;
      else statusLabel = `${s.diceCount} ${s.diceCount === 1 ? 'die' : 'dice'}`;

      let bodyEl;
      if (isOut && !(isReveal && state.reveal?.loserId === s.id && state.reveal?.loserEliminated)) {
        bodyEl = h('div.ld-seat-out',
          h('span.ld-out-mark', '☠️'),
          h('span.ld-out-text', 'No dice left'),
        );
      } else if (isReveal) {
        const bidFace = state.reveal.bid.face;
        const matchCount = s.dice.filter((d) => d === bidFace || d === 1).length;
        bodyEl = h('div.ld-seat-revealed',
          h('div.ld-seat-dice', s.dice.map((d) => {
            const match = d === bidFace || d === 1;
            return h('div.ld-seat-die', renderDieSvg(d, { highlight: match, muted: !match }));
          })),
          h('div.ld-seat-match-tally', matchCount > 0 ? `${matchCount} matching` : '0 matches'),
        );
      } else {
        bodyEl = h('div.ld-seat-cup-wrap',
          renderCupSvg(isActive),
          h('div.ld-cup-pips',
            Array.from({ length: s.diceCount }, () => h('span.ld-pip-dot')),
          ),
          h('span.ld-cup-count', `${s.diceCount} hidden`),
        );
      }

      return h('div.ld-seat', {
        className: [
          'ld-seat',
          isActive && 'is-active',
          isLastBidder && 'is-bidder',
          isOut && 'is-out',
          isLoser && 'is-loser',
          isWinner && 'is-winner',
        ].filter(Boolean).join(' '),
      },
        h('div.ld-seat-head',
          h('span.pname', { style: { '--pc': s.color } }, s.name),
          h('span.ld-seat-badge', statusLabel),
        ),
        bodyEl,
      );
    });

    ctx.el.replaceChildren(
      h('div.ld-host',
        h('header.ld-header',
          h('div.ld-brand',
            h('span.ld-anchor', '⚓'),
            h('h1.ld-title', "LIAR'S DICE"),
            h('span.ld-pill', `Round ${Math.max(1, state.round)}`),
            h('span.ld-pill.is-wild-pill', '★ 1s = Wild'),
          ),
          h('div.ld-header-meta',
            h('span.ld-pill', `🎲 ${totalDice} Dice Left`),
          ),
        ),
        h('section.ld-table-banner', bannerLeft, bannerRight),
        h('section.ld-seats', { style: { '--cols': cols } }, seatCards),
        h('footer.ld-footer',
          h('span', 'CLOCKWISE TURNS · ★ ONES COUNT AS ANY BID FACE'),
          h('span', 'CANDLELIT MARITIME TAVERN'),
        ),
      ),
    );
  }

  function applyBid(seat, qty, face) {
    if (state.phase !== 'bidding') return false;
    if (seats[state.activeIdx]?.id !== seat.id) return false;
    const total = totalDiceOnTable();
    if (!isHigherBid({ qty, face }, state.bid, total)) return false;

    clearTurnTimers();
    const entry = { qty, face, bidderId: seat.id, bidderName: seat.name };
    state.bid = entry;
    state.history.push(entry);
    state.turn += 1;
    state.activeIdx = nextLivingIndex(state.activeIdx);

    ctx.sfx('pop');
    startTurnClock();
    render();
    sendPhones();
    return true;
  }

  function resolveLiar(challengerSeat) {
    if (state.phase !== 'bidding' || !state.bid) return false;
    if (seats[state.activeIdx]?.id !== challengerSeat.id) return false;

    clearTurnTimers();
    state.phase = 'reveal';
    state.turn += 1;

    const bid = state.bid;
    let faceMatches = 0;
    let wildMatches = 0;
    for (const s of seats) {
      for (const d of s.dice) {
        if (d === bid.face) faceMatches += 1;
        else if (d === 1) wildMatches += 1;
      }
    }
    const totalMatching = faceMatches + wildMatches;
    const bidHolds = totalMatching >= bid.qty;
    const loser = bidHolds ? challengerSeat : seatById(bid.bidderId);
    const loserEliminated = loser.diceCount <= 1;

    state.reveal = {
      challengerId: challengerSeat.id,
      challengerName: challengerSeat.name,
      bidderId: bid.bidderId,
      bidderName: bid.bidderName,
      bid,
      faceMatches,
      wildMatches,
      totalMatching,
      loserId: loser.id,
      loserName: loser.name,
      loserEliminated,
    };

    ctx.sfx('buzz');
    ctx.setTimeout(() => ctx.sfx(bidHolds ? 'ding' : 'lose'), 450);
    render();
    sendPhones();

    // Schedule applying the die loss and moving to next round / victory
    schedulePhase(() => {
      if (state.phase !== 'reveal') return;
      const loserIdx = seats.findIndex((s) => s.id === loser.id);
      loser.diceCount = Math.max(0, loser.diceCount - 1);
      if (loser.diceCount === 0) {
        state.elimCounter += 1;
        loser.eliminatedOrder = state.elimCounter;
      }

      const alive = livingSeats();
      if (alive.length <= 1) {
        const winner = alive[0] || seats[0];
        state.phase = 'finished';
        state.winnerId = winner.id;
        ctx.music('party');
        ctx.sfx('win');
        render();
        sendPhones();
        schedulePhase(() => { done = true; }, 7000);
        return;
      }

      if (alive.length === 2) ctx.music('tense');
      const nextStarter = loser.diceCount > 0 ? loserIdx : nextLivingIndex(loserIdx);
      beginRound(nextStarter);
    }, 4500);

    return true;
  }

  function beginRound(starterIdx) {
    state.round += 1;
    state.phase = 'rolling';
    state.bid = null;
    state.history = [];
    state.reveal = null;
    state.activeIdx = starterIdx;
    state.turn += 1;

    for (const s of seats) {
      s.dice = s.diceCount > 0 ? rollHand(s.diceCount) : [];
    }

    ctx.sfx('whoosh');
    render();
    sendPhones();

    schedulePhase(() => {
      if (state.phase !== 'rolling') return;
      state.phase = 'bidding';
      state.turn += 1;
      startTurnClock();
      render();
      sendPhones();
    }, 1100);
  }

  ctx.on('message', (p, data) => {
    if (data?.type !== 'ld-action' || data.match !== state.match) return;
    if (data.turn !== state.turn || state.phase !== 'bidding') return;
    const seat = seatById(p.id);
    if (!seat || seats[state.activeIdx]?.id !== seat.id) return;

    if (data.action === 'bid') {
      applyBid(seat, Number(data.qty), Number(data.face));
    } else if (data.action === 'liar') {
      resolveLiar(seat);
    }
  });

  ctx.on('join', (p) => {
    const seat = seatById(p.id);
    if (!seat) return;
    seat.connected = true;
    sentViews.delete(p.id);
    render();
    sendPhones(true);
  });

  ctx.on('leave', (p) => {
    if (!p) return;
    const seat = seatById(p.id);
    if (!seat) return;
    seat.connected = false;
    render();
  });

  try {
    await loaded;
    beginRound(0);
    while (!done) await ctx.sleep(200);
    const winner = seatById(state.winnerId);
    if (winner) {
      ctx.el.replaceChildren(
        h('div.say',
          h('h1', `🏆 ${winner.name} Wins!`),
          h('p', "Last sailor standing at the Liar's Dice table."),
        ),
      );
    }
  } finally {
    clearPhaseTimeout();
    clearTurnTimers();
    css.remove();
    ctx.el.classList.remove('ld-stage');
  }
}
