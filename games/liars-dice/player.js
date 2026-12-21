import {
  FACE_NAMES,
  renderDieSvg,
  isHigherBid,
  minQtyForFace,
  lowestNextBid,
  quickRaises,
} from './dice.js';

export default function (ctx) {
  const { h } = ctx;
  const ensureCss = () => {
    if (!document.getElementById('ld-phone-css')) {
      document.head.append(h('link#ld-phone-css', { rel: 'stylesheet', href: ctx.asset('style.css') }));
    }
  };

  let latest = null;
  let draftQty = 1;
  let draftFace = 2;
  let lastTurnKey = '';
  let timerInterval = null;
  let deadline = 0;

  const sendAction = (action, extra = {}) => {
    if (!latest) return;
    ctx.send({
      type: 'ld-action',
      match: latest.match,
      round: latest.round,
      turn: latest.turn,
      action,
      ...extra,
    });
  };

  function syncDraftDefaults(v) {
    const key = `${v.match}:${v.round}:${v.turn}`;
    if (key === lastTurnKey) return;
    lastTurnKey = key;
    const next = lowestNextBid(v.bid, v.totalDice);
    if (next) {
      draftQty = next.qty;
      draftFace = next.face;
    } else if (v.bid) {
      draftQty = v.bid.qty;
      draftFace = v.bid.face;
    }
  }

  function startLocalClock(secs) {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (!secs) {
      deadline = 0;
      return;
    }
    deadline = Date.now() + secs * 1000;
    timerInterval = setInterval(() => {
      const el = ctx.el.querySelector('.ld-p-timer');
      if (!el || !deadline) return;
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      el.textContent = `⏱ ${left}s`;
    }, 300);
  }

  function render() {
    const v = latest;
    if (!v) return;

    const bidBar = h('div.ld-p-bidbar',
      h('div.ld-p-bidinfo',
        v.bid
          ? [
              h('span.ld-p-bidlabel', 'TABLE BID'),
              h('div.ld-p-bidval',
                h('strong', `${v.bid.qty} ×`),
                h('span.ld-p-biddie', renderDieSvg(v.bid.face, { highlight: true })),
                h('span.ld-p-bidder', `by ${v.bid.bidderName}`),
              ),
            ]
          : [
              h('span.ld-p-bidlabel', `ROUND ${Math.max(1, v.round)}`),
              h('div.ld-p-bidval', h('strong', v.phase === 'rolling' ? 'Rolling cups…' : 'Open the bidding!')),
            ],
      ),
      v.phase === 'bidding' && h('span.ld-p-timer', `⏱ ${v.secondsLeft || 0}s`),
    );

    const diceTray = !v.eliminated && v.dice?.length > 0 && h('div.ld-p-tray',
      h('div.ld-p-tray-head',
        h('span', `YOUR SECRET DICE (${v.dice.length})`),
        h('span.ld-p-wild-tag', '★ 1s = Wild'),
      ),
      h('div.ld-p-dice-row',
        v.dice.map((d) => {
          const highlight = v.phase === 'reveal' && v.reveal?.bid && (d === v.reveal.bid.face || d === 1);
          return h('div.ld-p-die-wrap',
            renderDieSvg(d, { highlight }),
            d === 1 && h('span.ld-p-wild-sub', '★ WILD'),
          );
        }),
      ),
    );

    let mainSection;

    if (v.phase === 'finished') {
      const won = v.winner?.id === ctx.me.id;
      mainSection = h('div.ld-p-card.ld-p-center',
        h('h2', won ? '🏆 You Rule the Table!' : `🏆 ${v.winner?.name || 'Champion'} Wins!`),
        h('p', won
          ? 'Every rival cup fell silent. The tavern pot is yours!'
          : 'Check the TV for final standings and next round options.'),
      );
    } else if (v.phase === 'reveal' && v.reveal) {
      const rv = v.reveal;
      const bidHolds = rv.totalMatching >= rv.bid.qty;
      mainSection = h('div.ld-p-card.ld-p-center',
        h('h2', bidHolds ? 'Bid Holds!' : 'Caught Bluffing!'),
        h('p', `${rv.challengerName} called LIAR! on ${rv.bidderName}'s ${rv.bid.qty}×${rv.bid.face}.`),
        h('p.ld-p-tally', `Found ${rv.totalMatching} (${rv.faceMatches} ${FACE_NAMES[rv.bid.face]} + ${rv.wildMatches} ★ Wild).`),
        h('p.ld-p-loss', `${rv.loserName} ${rv.loserEliminated ? 'is out of dice!' : 'loses 1 die!'}`),
      );
    } else if (v.eliminated) {
      mainSection = h('div.ld-p-card.ld-p-center',
        h('h2', '☠️ Out of Dice'),
        h('p', `You are watching as a spectator. ${v.activeName ? `${v.activeName} is up now.` : ''}`),
      );
    } else if (v.phase === 'rolling') {
      mainSection = h('div.ld-p-card.ld-p-center',
        h('h2', 'Shaking the Cups…'),
        h('p', 'Memorize your secret roll. Keep a steady poker face!'),
      );
    } else if (!v.isMyTurn) {
      mainSection = h('div.ld-p-card.ld-p-center',
        h('h2', `${v.activeName}'s Turn`),
        h('p', v.bid
          ? `Deciding whether to raise ${v.bid.qty}×${v.bid.face} or call LIAR!`
          : 'Opening the round with the first bid…'),
        h('p.ld-p-meta', `${v.totalDice} total dice in play across the table.`),
      );
    } else {
      // Active player's turn!
      const raises = quickRaises(v.bid, v.totalDice);
      const minQty = minQtyForFace(draftFace, v.bid);
      if (draftQty < minQty) draftQty = minQty;
      if (draftQty > v.totalDice) draftQty = v.totalDice;
      const canCustomBid = isHigherBid({ qty: draftQty, face: draftFace }, v.bid, v.totalDice);
      const canAnyRaise = lowestNextBid(v.bid, v.totalDice) !== null;

      mainSection = h('div.ld-p-controls',
        h('div.ld-p-turn-banner', v.bid ? 'YOUR TURN — Raise or Call LIAR!' : 'YOUR TURN — Open the Bidding!'),
        canAnyRaise && h('div.ld-p-quick-row',
          raises.map((r) =>
            h('button.ld-btn.ld-btn-quick', {
              type: 'button',
              onclick: () => sendAction('bid', { qty: r.qty, face: r.face }),
            }, `${v.bid ? 'Raise' : 'Open'} ${r.qty} × `, h('span.ld-btn-die', renderDieSvg(r.face))),
          ),
        ),
        canAnyRaise && h('div.ld-p-picker',
          h('div.ld-p-qty-row',
            h('span.ld-p-label', 'QTY'),
            h('button.ld-step-btn', {
              type: 'button',
              disabled: draftQty <= minQty,
              onclick: () => { draftQty = Math.max(minQty, draftQty - 1); render(); },
            }, '−'),
            h('span.ld-qty-val', String(draftQty)),
            h('button.ld-step-btn', {
              type: 'button',
              disabled: draftQty >= v.totalDice,
              onclick: () => { draftQty = Math.min(v.totalDice, draftQty + 1); render(); },
            }, '+'),
            h('button.ld-btn.ld-btn-bid', {
              type: 'button',
              disabled: !canCustomBid,
              onclick: () => sendAction('bid', { qty: draftQty, face: draftFace }),
            }, `Bid ${draftQty}×${draftFace}`),
          ),
          h('div.ld-p-face-row',
            [2, 3, 4, 5, 6].map((f) => {
              const faceMinQty = minQtyForFace(f, v.bid);
              const impossible = faceMinQty > v.totalDice;
              return h('button.ld-face-btn' + (draftFace === f ? '.is-on' : ''), {
                type: 'button',
                disabled: impossible,
                'aria-label': `Face ${f}`,
                onclick: () => {
                  draftFace = f;
                  draftQty = Math.max(draftQty, faceMinQty);
                  render();
                },
              }, renderDieSvg(f, { highlight: draftFace === f }));
            }),
          ),
        ),
        h('button.ld-btn.ld-btn-liar', {
          type: 'button',
          disabled: !v.bid,
          onclick: () => sendAction('liar'),
        }, v.bid ? `⚔️ CALL LIAR! on ${v.bid.qty} × ${v.bid.face}` : 'LIAR! (Wait for first bid)'),
      );
    }

    ctx.el.replaceChildren(
      h('section.ld-phone',
        bidBar,
        diceTray,
        mainSection,
      ),
    );
  }

  ctx.on('view', (view) => {
    const v = view?.ld;
    if (!v) {
      latest = null;
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
      document.getElementById('ld-phone-css')?.remove();
      return ctx.renderView(view);
    }
    ensureCss();
    latest = v;
    syncDraftDefaults(v);
    startLocalClock(v.phase === 'bidding' ? v.secondsLeft : 0);
    render();
  });
}
