// Two Rooms and a Boom phone screen. During a round the host sends a view with an
// `airlock` field: your card, the people in your room, leader votes and the
// cards people have shown you. Everything else is a standard view.
import { ROLES, TEAMS } from './roles.js';

export default function (ctx) {
  const { h } = ctx;
  injectCss();
  ctx.el.classList.add('al-game');
  const card = (role) => ctx.asset(`cards/${role}.png`);
  const teamCard = (team) => ctx.asset(`cards/team-${team}.svg`);
  const KEY = `airlock.seen.${ctx.me.id}`;
  let dismissed = 0;
  try { dismissed = Number(sessionStorage.getItem(KEY)) || 0; } catch {}
  let tick = null;
  let peek = false;
  let sheet = null;       // { id, name } of the person you're about to show something to
  let abdicating = false;
  let last = null;

  function startClock(el, endsAt) {
    const upd = () => {
      const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      el.classList.toggle('urgent', left <= 10);
    };
    upd();
    tick = setInterval(upd, 500);
  }

  ctx.on('view', (view) => {
    clearInterval(tick);
    if (view?.airlock) {
      // Keep an open share/abdicate sheet across live updates, unless that person left.
      if (sheet) sheet = view.airlock.mates.find((m) => m.id === sheet.id) || null;
      if (abdicating && (view.airlock.chief !== ctx.me.id || !view.airlock.mates.length)) abdicating = false;
      last = view; drawRound(view.airlock);
    } else {
      sheet = null; abdicating = false; last = null;
      ctx.renderView(view);
      if (view?.endsAt) {
        const subclock = h('div.al-subclock');
        startClock(subclock, view.endsAt);
        ctx.el.prepend(subclock);
      }
      if (view?.me?.role) ctx.el.append(myCardFooter(view.me.role));
    }
  });

  function myCardFooter(role) {
    let open = false;
    const img = h('img.al-pcard.hidden', { src: card(role) });
    const btn = h('button.ghost.sm', { onclick: () => { open = !open; img.classList.toggle('hidden', !open); btn.textContent = open ? 'Hide my card' : 'My card'; } }, 'My card');
    return h('div.al-foot', btn, img);
  }

  function drawRound(a) {
    const role = ROLES[a.role];
    const clock = h('span.al-clock');
    startClock(clock, a.endsAt);

    const iAmChief = a.chief === ctx.me.id;
    const chiefName = iAmChief ? 'You' : a.mates.find((m) => m.chief)?.name || '?';

    const mine = h('button.al-mycard', { onclick: () => { peek = !peek; redraw(); } },
      h('img', { src: peek ? card(a.role) : card('back') }),
      h('div',
        h('b', peek ? role.name : 'Your card'),
        h('span', peek ? role.goal : 'Tap to peek. Keep your screen hidden!')));

    const rows = a.mates.map((m) => h('div.al-row',
      h('span.al-name', { style: { color: m.color } }, m.chief ? '★ ' : '', m.name,
        m.votes ? h('small', ` ${m.votes} vote${m.votes === 1 ? '' : 's'}`) : null),
      h('button.al-btn' + (m.shown ? '.done' : m.outgoing ? '.pending' : ''), { onclick: () => { sheet = m; redraw(); } },
        m.shownCard ? 'Card ✓' : m.shown ? 'Colour ✓' : m.outgoing ? 'Pending…' : 'Share'),
      h('button.al-btn.vote' + (a.vote === m.id ? '.on' : ''), {
        onclick: () => ctx.send({ a: 'vote', for: m.id }),
      }, a.vote === m.id ? 'Backed' : 'Back')));

    const seen = a.seen.length ? a.seen.map((s) => h('button.al-seen', { onclick: () => popup(s, true) },
      h('img', { src: s.what === 'card' ? card(s.role) : teamCard(s.team) }),
      h('span', h('b', s.name), h('br'),
        s.what === 'card' ? `${ROLES[s.role].name} (${TEAMS[s.team].name})` : `${TEAMS[s.team].name} colour`))) : [h('p.al-dim', 'Nobody has shown you anything yet.')];

    const incoming = (a.incoming || []).length ? h('div.al-offers', a.incoming.map((inc) => h('div.al-offer',
      h('div.al-offer-txt', h('b', { style: { color: inc.color } }, inc.name),
        inc.what === 'card' ? ' wants to share cards with you' : ' wants to share colours with you'),
      h('div.al-offer-btns',
        h('button.al-btn', { onclick: () => ctx.send({ a: 'accept', from: inc.from }) },
          inc.what === 'card' ? 'Accept Card Share' : 'Accept Colour Share'),
        h('button.al-btn.al-alt', { onclick: () => ctx.send({ a: 'decline', from: inc.from }) }, 'Decline'))))) : null;

    ctx.el.replaceChildren(h('div.al-phone', { style: { '--accent': '#3b82f6' } },
      h('div.al-head',
        h('div', h('b', a.roomName), h('span.al-dim', ` · Round ${a.round}/${a.rounds}`)),
        clock),
      h('div.al-chief',
        h('div', '★ Leader: ', h('b', chiefName),
          iAmChief ? h('span.al-dim', ' · you pick who leaves') : null,
          a.myVotes ? h('span.al-dim', ` · ${a.myVotes} back${a.myVotes === 1 ? 's' : ''} you`) : null),
        iAmChief && a.mates.length ? h('button.al-btn.al-abdicate', { onclick: () => { abdicating = true; redraw(); } }, 'Abdicate') : null),
      a.flash ? h('div.al-flash', a.flash) : null,
      incoming,
      mine,
      h('h3', 'In your room'),
      a.mates.length ? h('div.al-rows', rows) : h('p.al-dim', 'Nobody else is here.'),
      h('button.al-btn.vote.self' + (a.vote === ctx.me.id ? '.on' : ''), { onclick: () => ctx.send({ a: 'vote', for: ctx.me.id }) },
        a.vote === ctx.me.id ? 'You back yourself as leader' : 'Back yourself as leader'),
      h('p.al-dim.al-tip', 'A player backed by more than half the room becomes leader.'),
      h('h3', 'Shown to you'),
      h('div.al-seenlist', seen)));

    if (sheet) ctx.el.append(shareSheet(sheet));
    else if (abdicating) ctx.el.append(abdicateSheet(a));
    else {
      const fresh = a.seen[0];
      if (fresh && fresh.seq > dismissed) popup(fresh, false);
    }
  }

  function redraw() { if (last) { clearInterval(tick); drawRound(last.airlock); } }

  function overlay(...kids) {
    return h('div.al-over', { onclick: (e) => { if (e.target === e.currentTarget) close(); } }, h('div.al-sheet', ...kids));
  }
  function close() { sheet = null; abdicating = false; redraw(); }

  function shareSheet(m) {
    const send = (what) => { ctx.send({ a: 'propose', to: m.id, what }); sheet = null; redraw(); };
    const cancelProposal = () => { ctx.send({ a: 'cancel', to: m.id }); sheet = null; redraw(); };
    return overlay(
      h('h2', `Propose share with ${m.name}`),
      h('p.al-dim', "If they accept, you both see each other's card or colour at the same time."),
      h('button.big', { onclick: () => send('card') }, 'Propose Card Share'),
      h('button.big.al-alt', { onclick: () => send('team') }, 'Propose Colour Share'),
      m.outgoing ? h('button.big.al-alt', { onclick: cancelProposal }, 'Cancel proposal') : null,
      h('button.ghost', { onclick: close }, m.outgoing ? 'Close' : 'Cancel'));
  }

  function abdicateSheet(a) {
    return overlay(
      h('h2', 'Step down as leader'),
      h('p.al-dim', 'Choose who takes over leadership of your room.'),
      h('div.choices', a.mates.map((m) => h('button.choice', {
        onclick: () => { ctx.send({ a: 'abdicate', to: m.id }); abdicating = false; redraw(); },
      }, m.name))),
      h('button.ghost', { onclick: close }, 'Cancel'));
  }

  function popup(s, manual) {
    let el = null;
    const done = () => {
      if (manual) return el.remove();
      dismissed = Math.max(dismissed, s.seq);
      try { sessionStorage.setItem(KEY, String(dismissed)); } catch {}
      redraw();
    };
    el = h('div.al-over', { onclick: (e) => { if (manual && e.target === e.currentTarget) el.remove(); } },
      h('div.al-sheet.al-reveal',
        h('h2', manual ? `${s.name} (shared)` : `You & ${s.name} shared`),
        h('img.al-pcard', { src: s.what === 'card' ? card(s.role) : teamCard(s.team) }),
        h('p', s.what === 'card' ? `${ROLES[s.role].name}, ${TEAMS[s.team].name}` : `Their colour: ${TEAMS[s.team].name}`),
        h('button.big', { onclick: done }, 'OK')));
    ctx.el.append(el);
    if (!manual && navigator.vibrate) navigator.vibrate([60, 40, 60]);
  }
}

function injectCss() {
  if (document.getElementById('airlock-phone-css')) return;
  const css = Object.assign(document.createElement('style'), { id: 'airlock-phone-css' });
  css.textContent = `
  .al-game .view-img { max-height: 46vh; width: auto; align-self: center; }
  .al-subclock { text-align: center; width: fit-content; margin: 0 auto 10px; padding: 4px 14px; border-radius: 99px;
    background: var(--bg2); border: 1px solid var(--line); font-weight: 900; font-size: 1.35em; font-variant-numeric: tabular-nums; }
  .al-subclock.urgent { color: var(--err); border-color: var(--err); }
  .al-phone { display: flex; flex-direction: column; gap: 12px; }
  .al-head { display: flex; justify-content: space-between; align-items: center; font-size: 1.1em; }
  .al-clock { font-weight: 900; font-size: 1.5em; font-variant-numeric: tabular-nums; }
  .al-clock.urgent { color: var(--err); }
  .al-dim { color: var(--dim); }
  .al-tip { font-size: .8em; margin: 0; }
  .al-chief { background: var(--bg2); border-radius: 12px; padding: 8px 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  .al-chief b { color: #ffd34d; }
  .al-abdicate { background: var(--card); color: var(--fg); border: 1px solid var(--line); padding: 6px 12px; font-size: .85em; flex: none; }
  .al-flash { background: #ffd34d; color: #120f1d; font-weight: 800; padding: 8px 12px; border-radius: 12px; }
  .al-offers { display: flex; flex-direction: column; gap: 8px; }
  .al-offer { background: var(--card); border: 2px solid var(--accent); border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
  .al-offer-txt { font-size: .95em; }
  .al-offer-btns { display: flex; gap: 8px; flex-wrap: wrap; }
  .al-offer-btns .al-btn { flex: 1; }
  .al-btn.pending { background: var(--bg2); color: #ffd34d; border: 1px solid #ffd34d55; }
  .al-mycard { display: flex; gap: 14px; align-items: center; text-align: left; background: var(--card);
    border: 2px solid var(--line); border-radius: 16px; padding: 10px; cursor: pointer; }
  .al-mycard img { width: 76px; flex: none; }
  .al-mycard b { display: block; font-size: 1.2em; }
  .al-mycard span { font-size: .85em; color: var(--dim); }
  .al-phone h3 { margin: 10px 0 0; font-size: 1em; color: var(--dim); text-transform: uppercase; letter-spacing: .08em; }
  .al-rows { display: flex; flex-direction: column; gap: 8px; }
  .al-row { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; align-items: center; background: var(--card);
    border-radius: 14px; padding: 8px 8px 8px 14px; }
  .al-name { font-weight: 900; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .al-name small { color: var(--dim); font-weight: 700; }
  .al-btn { background: var(--accent); color: #ffffff; border: 0; border-radius: 10px; padding: 10px 14px; font-weight: 800; cursor: pointer; }
  .al-btn.done { background: var(--bg2); color: var(--dim); }
  .al-btn.vote { background: var(--bg2); color: var(--fg); border: 2px solid #ffd34d55; }
  .al-btn.vote.on { background: #ffd34d; color: #120f1d; }
  .al-btn.self { width: 100%; }
  .al-seenlist { display: flex; flex-direction: column; gap: 8px; }
  .al-seen { display: flex; gap: 12px; align-items: center; text-align: left; background: var(--card); border: 0;
    border-radius: 14px; padding: 8px; cursor: pointer; }
  .al-seen img { width: 44px; }
  .al-over { position: fixed; inset: 0; background: #000b; display: flex; align-items: flex-end; justify-content: center; z-index: 10;
    padding: 16px; animation: pop .2s ease-out; }
  .al-sheet { background: var(--bg2); border: 2px solid var(--line); border-radius: 22px; padding: 20px; width: 100%; max-width: 480px;
    display: flex; flex-direction: column; gap: 12px; max-height: 90vh; overflow: auto; }
  .al-sheet.al-reveal { align-items: center; text-align: center; }
  .al-sheet p { margin: 0; font-size: 1.2em; font-weight: 800; }
  .al-alt { background: var(--card) !important; color: var(--fg) !important; }
  .al-pcard { width: min(62vw, 240px); }
  .al-foot { display: flex; flex-direction: column; align-items: center; gap: 10px; margin-top: 18px; }
  `;
  document.head.append(css);
}
