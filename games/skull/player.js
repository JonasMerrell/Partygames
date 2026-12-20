import { roseSvg, skullSvg, backSvg } from './art.js';

export default function (ctx) {
  const { h } = ctx;
  const CSS_ID = 'skull-phone-css';
  let latest = null;
  let lastTurnId = null;
  let biddingMode = false;
  let actedTurnId = null;

  function setActiveStyle(on) {
    let link = document.getElementById(CSS_ID);
    if (on) {
      document.body.classList.add('sk-phone-body');
      if (!link) {
        link = h('link#' + CSS_ID, { rel: 'stylesheet', href: ctx.asset('style.css') });
        document.head.append(link);
      }
    } else {
      document.body.classList.remove('sk-phone-body');
      if (link) link.remove();
    }
  }

  function sendAction(v, action, extra = {}) {
    if (!v || actedTurnId === v.turnId) return;
    actedTurnId = v.turnId;
    ctx.send({
      type: 'skull-action',
      match: v.match,
      round: v.round,
      phase: v.phase,
      turnId: v.turnId,
      action,
      ...extra,
    });
    render(v);
  }

  function discButton(v, type, index, action) {
    const busy = actedTurnId === v.turnId;
    return h('button.sk-disc-btn' + (type === 'skull' ? '.is-skull' : ''), {
      disabled: busy,
      onclick: () => sendAction(v, action, { index }),
    }, type === 'skull' ? skullSvg() : roseSvg(), h('span', type === 'skull' ? 'Skull' : 'Rose'));
  }

  function stackSummary(v) {
    if (!v.myStack?.length) return null;
    const labels = v.myStack.map((t) => (t === 'skull' ? '💀 Skull' : '🌹 Rose')).join(' → ');
    return h('div.sk-p-stack-strip', h('strong', 'Your stack (bottom → top): '), labels);
  }

  function render(v) {
    const busy = actedTurnId === v.turnId;
    const handCountText = v.eliminated
      ? 'Eliminated'
      : `${v.hand.length + v.myStack.length} coaster${v.hand.length + v.myStack.length === 1 ? '' : 's'} left`;

    const topBar = h('div.sk-p-bar',
      h('span.sk-p-bar-gold', `★ ${v.points} / 2 pts`),
      h('span', handCountText),
      h('span', `${v.totalOnTable} on table`));

    const body = [];

    if (v.phase === 'victory') {
      body.push(
        h('div.sk-p-card.is-highlight',
          h('h2.sk-p-title', v.winnerId === ctx.me.id ? '🏆 You Win!' : `🏆 ${v.winnerName} Wins!`),
          h('p.sk-p-sub', v.winReason)),
        h('div.sk-p-card',
          h('span', `Your final score: ${v.points} / 2 points`),
          h('span', `Coasters remaining: ${v.hand.length + v.myStack.length}`)),
      );
      if (v.isCaptain) {
        body.push(
          h('button.sk-p-bid-btn', { disabled: busy, onclick: () => sendAction(v, 'replay') }, 'Play Again (Same Players)'),
          h('button.sk-back-btn', { disabled: busy, onclick: () => sendAction(v, 'lobby') }, 'Back to Lobby'),
        );
      } else {
        body.push(h('p.sk-p-sub', 'Waiting for the host or first player…'));
      }
    } else if (v.eliminated) {
      body.push(
        h('div.sk-p-card.is-danger',
          h('h2.sk-p-title', 'Out of Coasters'),
          h('p.sk-p-sub', 'You have no coasters left and are spectating this round.')),
        h('div.sk-p-card',
          h('span', v.statusHeadline),
          h('span.sk-p-sub', v.statusSub)),
      );
    } else if (v.phase === 'opening') {
      if (v.placedOpening) {
        const placedType = v.myStack[0];
        body.push(
          h('h2.sk-p-title', 'Coaster Placed!'),
          h('div.sk-p-wait-disc',
            backSvg('sk-svg-disc', ctx.color),
            h('span', `You placed a ${placedType === 'skull' ? '💀 Skull' : '🌹 Rose'} face-down.`),
            h('span.sk-p-sub', `Waiting for the rest of the table (${v.openPlacedCount}/${v.activeCount})…`)),
        );
      } else {
        body.push(
          h('h2.sk-p-title', 'Opening Placement'),
          h('p.sk-p-sub', 'Secretly place 1 coaster face-down on your mat.'),
          h('div.sk-p-hand', v.hand.map((type, idx) => discButton(v, type, idx, 'place_open'))),
        );
      }
    } else if (v.phase === 'play') {
      if (v.isMyTurn) {
        if (v.hand.length > 0 && !biddingMode) {
          body.push(
            h('h2.sk-p-title', 'Your Turn'),
            h('p.sk-p-sub', 'Place another coaster on your stack, or start bidding!'),
            h('div.sk-p-hand', v.hand.map((type, idx) => discButton(v, type, idx, 'place'))),
            h('button.sk-p-bid-btn', {
              disabled: busy,
              onclick: () => { biddingMode = true; render(latest); },
            }, `Start Bidding (1–${v.totalOnTable}) →`),
          );
        } else {
          const nums = Array.from({ length: v.totalOnTable }, (_, i) => i + 1);
          body.push(
            h('h2.sk-p-title', v.hand.length === 0 ? 'Hand Empty — Must Bid!' : 'Name Opening Bid'),
            h('p.sk-p-sub', `How many Roses can you flip? (Max ${v.totalOnTable})`),
            h('div.sk-num-grid', nums.map((n) => h('button.sk-num-btn', {
              disabled: busy,
              onclick: () => sendAction(v, 'start_bid', { bid: n }),
            }, String(n)))),
            v.hand.length > 0 && h('button.sk-back-btn', {
              disabled: busy,
              onclick: () => { biddingMode = false; render(latest); },
            }, '← Back to Coasters'),
          );
        }
      } else {
        body.push(
          h('h2.sk-p-title', `Waiting for ${v.turnName}`),
          h('div.sk-p-card',
            h('span', `${v.turnName} is deciding whether to stack a coaster or start bidding.`),
            h('span.sk-p-sub', `${v.hand.length} coaster${v.hand.length === 1 ? '' : 's'} still in your hand.`)),
          stackSummary(v),
        );
      }
    } else if (v.phase === 'bid') {
      if (v.isMyTurn) {
        const raises = [];
        for (let n = v.bid + 1; n <= v.totalOnTable; n++) raises.push(n);
        body.push(
          h('h2.sk-p-title', 'Raise or Pass?'),
          h('div.sk-p-card.is-highlight',
            h('span', `Current Bid: ${v.bid} by ${v.bidderName}`),
            h('span.sk-p-sub', `${v.totalOnTable} total coasters on the table.`)),
          raises.length > 0 && h('div.sk-num-grid', raises.map((n) => h('button.sk-num-btn', {
            disabled: busy,
            onclick: () => sendAction(v, 'raise', { bid: n }),
          }, String(n)))),
          h('button.sk-pass-btn', {
            disabled: busy,
            onclick: () => sendAction(v, 'pass'),
          }, 'Pass — Drop Out'),
        );
      } else {
        body.push(
          h('h2.sk-p-title', v.passed ? 'You Passed' : v.bidderId === ctx.me.id ? `You Hold Bid: ${v.bid}` : `${v.turnName} Is Bidding`),
          h('div.sk-p-card',
            h('span', `Current Bid: ${v.bid} by ${v.bidderName}`),
            h('span.sk-p-sub', v.passed
              ? `Waiting for remaining bidders (${v.turnName}'s turn).`
              : v.bidderId === ctx.me.id
                ? `Waiting for ${v.turnName} to raise or pass…`
                : `${v.turnName} is choosing to raise or pass.`)),
          stackSummary(v),
        );
      }
    } else if (v.phase === 'flip_own') {
      body.push(
        h('h2.sk-p-title', v.bidderId === ctx.me.id ? 'Flipping Your Stack!' : `${v.bidderName} Is Flipping!`),
        h('div.sk-p-wait-disc',
          backSvg('sk-svg-disc', ctx.color),
          h('span', `Revealing ${v.bidderName}'s own coasters first (${v.flipsDone}/${v.bid})…`),
          h('span.sk-p-sub', 'Watch the TV screen!')),
      );
    } else if (v.phase === 'flip_pick') {
      const left = v.bid - v.flipsDone;
      if (left <= 0) {
        body.push(
          h('h2.sk-p-title', `All ${v.bid} Roses Flipped!`),
          h('div.sk-p-card.is-highlight',
            h('span', `${v.bidderName} cleared the challenge!`),
            h('span.sk-p-sub', 'Awarding point…')),
        );
      } else if (v.bidderId === ctx.me.id) {
        body.push(
          h('h2.sk-p-title', `Flip ${left} More Rose${left === 1 ? '' : 's'}!`),
          h('p.sk-p-sub', 'Tap an opponent to flip their top coaster:'),
          h('div.sk-opp-list', v.targets.map((t) => h('button.sk-opp-btn', {
            style: { '--pc': t.color },
            disabled: busy,
            onclick: () => sendAction(v, 'pick_flip', { targetId: t.id }),
          },
          h('span.sk-opp-left', h('span.sk-dot', { style: { '--pc': t.color } }), h('span', `Flip ${t.name}`)),
          h('span.sk-opp-badge', `${t.unflipped} left`)))),
        );
      } else {
        body.push(
          h('h2.sk-p-title', `${v.bidderName} Needs ${left} More`),
          h('div.sk-p-card',
            h('span', `${v.bidderName} has flipped ${v.flipsDone} of ${v.bid} Roses safely.`),
            h('span.sk-p-sub', 'Picking the next opponent’s coaster…')),
          stackSummary(v),
        );
      }
    } else if (v.phase === 'discard') {
      if (v.bidderId === ctx.me.id) {
        body.push(
          h('h2.sk-p-title', 'You Hit Your Own Skull!'),
          h('p.sk-p-sub', 'Choose 1 coaster to discard permanently:'),
          h('div.sk-p-hand', v.discardPool.map((type, idx) => discButton(v, type, idx, 'discard'))),
        );
      } else {
        body.push(
          h('h2.sk-p-title', 'Own Skull Hit!'),
          h('div.sk-p-card.is-danger',
            h('span', `${v.bidderName} flipped their own Skull!`),
            h('span.sk-p-sub', 'Choosing which coaster to lose permanently…')),
        );
      }
    } else if (v.phase === 'round_end') {
      const isWin = v.roundBanner?.kind === 'win';
      body.push(
        h('div.sk-p-card' + (isWin ? '.is-highlight' : '.is-danger'),
          h('h2.sk-p-title', v.roundBanner?.title || 'Round Over'),
          h('p.sk-p-sub', v.roundBanner?.sub || ''),
          v.privateLoss && h('p.sk-p-sub', `You permanently lost a ${v.privateLoss === 'skull' ? '💀 Skull' : '🌹 Rose'}.`)),
        h('p.sk-p-sub', 'Next round starting shortly…'),
      );
    }

    ctx.el.replaceChildren(h('section.sk-phone', topBar, ...body));
  }

  ctx.on('view', (view) => {
    const v = view?.skull;
    if (!v) {
      latest = null;
      setActiveStyle(false);
      return ctx.renderView(view);
    }
    setActiveStyle(true);
    if (v.turnId !== lastTurnId) {
      lastTurnId = v.turnId;
      biddingMode = false;
      actedTurnId = null;
    }
    latest = v;
    render(v);
  });
}
