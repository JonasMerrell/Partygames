// Two Rooms and a Boom phone screen. During a round the host sends a view with an
// `airlock` field: your card, the people in your room, leader votes and the
// cards people have shown you. Everything else is a standard view.
import { ROLES, TEAMS } from './roles.js';

export default function (ctx) {
  const { h } = ctx;
  const linkId = 'airlock-phone-css';
  if (!document.getElementById(linkId)) {
    document.head.append(h('link', { id: linkId, rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('al-game', 'al-phone');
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

