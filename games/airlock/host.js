// Two Rooms and a Boom: a two-room hidden-team game.
//
// Everyone gets a secret card. The group splits into two real rooms. Each room
// elects a leader; at the end of each round the leaders swap hostages to the
// other room. After the last round: if the Bomber is in the same room as the
// President, the Red Team wins (unless the Engineer never card-shared with the
// Bomber); otherwise the Blue Team wins (unless the Doctor never card-shared
// with the President). Phones handle cards, sharing, votes and picks; the TV
// shows the rooms, the rounds and the timer.
import { ROLES, TEAMS, MODULES, dealRoles, transfers } from './roles.js';

const LENGTHS = {
  quick: { label: 'Quick', rounds: [120, 90, 60] },
  standard: { label: 'Standard', rounds: [180, 120, 60] },
  long: { label: 'Long', rounds: [300, 180, 120] },
};
const ELECT_TIME = 45;
const PICK_TIME = 30;
const MOVE_TIME = 20;
const GAMBLE_TIME = 20;

export default async function (ctx) {
  const { h } = ctx;
  injectCss();
  try {
    const card = (role) => ctx.asset(`cards/${role}.png`);

    const everyone = ctx.shuffle(ctx.connected);
    const n = everyone.length;
    if (n < 6) return ctx.say('Not enough players', 'Two Rooms and a Boom needs at least 6 players.', 5000);

    // ---------- state ----------
    const S = {
      phase: 'intro',
      round: 0,
      rounds: 3,
      endsAt: 0,
      role: new Map(),     // id -> role key
      room: new Map(),     // id -> 'A' | 'B'
      chief: { A: null, B: null },
      votes: new Map(),    // id -> id they back as leader (same room)
      seen: new Map(),     // id -> [{ seq, from, what, role, team }] newest first
      shownTo: new Map(),  // id -> Map(to -> Set('card'|'team')) this round
      offers: new Map(),   // `${from}:${to}` -> { from, to, what, seq }
      doctorMet: false,
      engineerMet: false,
      shares: { A: 0, B: 0 },
      flash: null,         // short TV message
    };
    let seq = 0;
    const ids = everyone.map((p) => p.id);
    const name = (id) => ctx.player(id)?.name ?? '?';
    const color = (id) => ctx.player(id)?.color ?? '#888';
    const online = (id) => !!ctx.player(id)?.connected;
    const members = (r) => ids.filter((id) => S.room.get(id) === r);
    const other = (r) => (r === 'A' ? 'B' : 'A');
    const meOf = (id) => ({ role: S.role.get(id), room: S.room.get(id) });

    // ---------- phone actions ----------
    ctx.on('message', (p, d) => {
      if (!p || !d || S.phase !== 'round' || !S.role.has(p.id)) return;
      const me = p.id, r = S.room.get(me);
      const sameRoom = (x) => S.role.has(x) && x !== me && S.room.get(x) === r;
      if (d.a === 'propose' && sameRoom(d.to) && (d.what === 'card' || d.what === 'team')) {
        if (S.shownTo.get(me).get(d.to)?.has(d.what) && S.shownTo.get(d.to).get(me)?.has(d.what)) return;
        if (S.offers.get(`${d.to}:${me}`)?.what === d.what) {
          S.offers.delete(`${d.to}:${me}`);
          S.offers.delete(`${me}:${d.to}`);
          executeMutualShare(d.to, me, d.what);
        } else {
          S.offers.set(`${me}:${d.to}`, { from: me, to: d.to, what: d.what, seq: ++seq });
          ctx.show(d.to, { ...viewFor(d.to), buzz: true });
          ctx.show(me, viewFor(me));
        }
      } else if (d.a === 'accept' && sameRoom(d.from)) {
        const offer = S.offers.get(`${d.from}:${me}`);
        if (offer) {
          S.offers.delete(`${d.from}:${me}`);
          S.offers.delete(`${me}:${d.from}`);
          executeMutualShare(d.from, me, offer.what);
        }
      } else if (d.a === 'decline' && sameRoom(d.from)) {
        S.offers.delete(`${d.from}:${me}`);
        ctx.show(me, viewFor(me));
        ctx.show(d.from, viewFor(d.from));
      } else if (d.a === 'cancel' && sameRoom(d.to)) {
        S.offers.delete(`${me}:${d.to}`);
        ctx.show(me, viewFor(me));
        ctx.show(d.to, viewFor(d.to));
      } else if (d.a === 'vote' && (sameRoom(d.for) || d.for === me)) {
        S.votes.set(me, d.for);
        checkCoup(r);
        pushAll();
        drawRound();
      } else if (d.a === 'abdicate' && S.chief[r] === me && sameRoom(d.to)) {
        S.chief[r] = d.to;
        flash(`${name(me)} stepped down — ${name(d.to)} is the new leader of ${MODULES[r]}!`);
        sfx('ding');
        pushAll();
        drawRound();
      }
    });
    ctx.on('leave', (p) => {
      if (p?.id) {
        for (const [k, o] of S.offers) if (o.from === p.id || o.to === p.id) S.offers.delete(k);
      }
      if (S.phase === 'round') { pushAll(); drawRound(); }
    });
    ctx.on('join', () => { if (S.phase === 'round') { pushAll(); drawRound(); } });

    // ---------- intro + settings ----------
    const setup = await intro();
    const times = LENGTHS[setup.length].rounds;
    const hostages = transfers(n);
    S.rounds = times.length;

    // ---------- deal ----------
    dealRoles(n, ctx.shuffle, setup).forEach((r, i) => S.role.set(ids[i], r));
    ctx.shuffle(ids).forEach((id, i) => S.room.set(id, i % 2 ? 'B' : 'A'));
    for (const id of ids) S.seen.set(id, []), S.shownTo.set(id, new Map());

    S.phase = 'deal';
    put(h('div.al-say',
      h('img.al-back', { src: card('back') }),
      h('h1', 'Check your card'),
      h('p.sub', 'Keep it secret. Then look at which room you start in.')));
    await Promise.all(ids.map((id) => {
      const role = ROLES[S.role.get(id)];
      return ctx.ask(id, {
        title: `You are the ${role.name}`,
        image: card(S.role.get(id)),
        text: role.goal,
        choices: ['Got it'],
        me: meOf(id),
      }, { timeout: 40, clock: false, after: {
        title: `Go to ${MODULES[S.room.get(id)]}`,
        text: S.room.get(id) === 'A' ? 'Room A is the room with the TV.' : 'Room B is the other room.',
        wait: 'Waiting for everyone to read their card…',
        me: meOf(id),
      } });
    }));

    // ---------- split up ----------
    S.phase = 'split';
    for (const id of ids) {
      ctx.show(id, {
        title: `Go to ${MODULES[S.room.get(id)]}`,
        text: S.room.get(id) === 'A' ? 'Room A is the room with the TV.' : 'Room B is the other room. Take your phone!',
        wait: 'Round 1 starts in a moment…', buzz: true, me: meOf(id),
      });
    }
    drawModules('Split up!', 'Go to your room. Room A stays with the TV.');
    await ctx.countdown(MOVE_TIME);

    // ---------- election ----------
    S.phase = 'elect';
    S.endsAt = Date.now() + ELECT_TIME * 1000;
    drawModules('Elect your leaders', 'Vote on your phone. Leaders decide who swaps between rooms.');
    await Promise.all(['A', 'B'].map(async (r) => {
      const mem = members(r);
      const got = await ctx.ask(mem, {
        title: 'Elect your leader',
        text: `Who leads ${MODULES[r]}? The leader picks hostages to send to the other room. You can switch your vote later.`,
        choices: mem.map((id) => ({ label: name(id), value: id })),
        endsAt: S.endsAt,
      }, { timeout: ELECT_TIME, after: { wait: 'Vote in. Waiting for the others…', endsAt: S.endsAt } });
      for (const [voter, cand] of got) if (mem.includes(cand)) S.votes.set(voter, cand);
      S.chief[r] = plurality(r) ?? ctx.pick(mem.filter(online).length ? mem.filter(online) : mem);
    }));

    // ---------- rounds ----------
    for (let round = 1; round <= S.rounds; round++) {
      S.round = round;
      S.phase = 'round';
      S.shares = { A: 0, B: 0 };
      S.offers.clear();
      for (const id of ids) S.shownTo.get(id).clear();
      const secs = times[round - 1];
      S.endsAt = Date.now() + secs * 1000;
      pushAll();
      drawRound();
      sfx('start');
      const stop = ctx.clock(secs);
      await waitOrSkip(secs * 1000);
      stop();

      // leaders pick hostages
      S.phase = 'pick';
      S.endsAt = Date.now() + PICK_TIME * 1000;
      for (const r of ['A', 'B']) {
        if (!online(S.chief[r])) {
          const up = members(r).filter(online);
          if (up.length) S.chief[r] = ctx.pick(up);
        }
      }
      const k = Math.min(hostages[round - 1], members('A').length - 1, members('B').length - 1);
      for (const id of ids) {
        if (id !== S.chief.A && id !== S.chief.B) ctx.show(id, {
          title: 'Hostage exchange', wait: `Your leader, ${name(S.chief[S.room.get(id)])}, is choosing hostages…`, me: meOf(id), endsAt: S.endsAt,
        });
      }
      drawModules('Hostage exchange', `Leaders: pick ${k} ${k === 1 ? 'hostage' : 'hostages'} to send to the other room.`);
      const sent = {};
      await Promise.all(['A', 'B'].map(async (r) => {
        const chief = S.chief[r];
        const opts = members(r).filter((id) => id !== chief);
        const got = await ctx.ask(chief, {
          title: k === 1 ? 'Pick 1 hostage to send' : `Pick ${k} hostages to send`,
          text: `They move to ${MODULES[other(r)]}. You stay.`,
          choices: opts.map((id) => ({ label: name(id), value: id })),
          ...(k > 1 ? { multi: { min: k, max: k, submit: 'Send them' } } : {}),
          buzz: true, me: meOf(chief), endsAt: S.endsAt,
        }, { timeout: PICK_TIME, after: { wait: 'Hostages locked in…', me: meOf(chief), endsAt: S.endsAt } });
        let picks = got.get(chief);
        picks = (Array.isArray(picks) ? picks : picks != null ? [picks] : []).filter((id) => opts.includes(id));
        picks = [...new Set(picks)];
        for (const id of ctx.shuffle(opts)) if (picks.length < k && !picks.includes(id)) picks.push(id);
        sent[r] = picks.slice(0, k);
      }));

      // swap
      S.phase = 'move';
      for (const r of ['A', 'B']) for (const id of sent[r]) S.room.set(id, other(r));
      const moved = new Set([...sent.A, ...sent.B]);
      for (const [voter, cand] of [...S.votes]) {
        if (moved.has(voter) || S.room.get(voter) !== S.room.get(cand)) S.votes.delete(voter);
      }
      for (const id of ids) {
        ctx.show(id, moved.has(id)
          ? { title: 'Swap rooms!', text: `Walk to ${MODULES[S.room.get(id)]} now.`, buzz: true, color: '#ffd34d', me: meOf(id) }
          : { title: round < S.rounds ? 'Stay put' : 'Final swap complete', wait: round < S.rounds ? 'New arrivals are on their way…' : 'Look at the TV!', me: meOf(id) });
      }
      drawSwap(sent, round === S.rounds);
      sfx('whoosh');
      await ctx.countdown(round < S.rounds ? MOVE_TIME : 8);
    }

    // ---------- gambler bet ----------
    const gamblerId = ids.find((id) => S.role.get(id) === 'gambler');
    let gamblePick = null;
    if (gamblerId) {
      S.phase = 'gamble';
      S.endsAt = Date.now() + GAMBLE_TIME * 1000;
      put(h('div.al-say',
        h('img.al-back', { src: card('gambler') }),
        h('h1', 'The Gambler is placing their bet…'),
        h('p.sub', 'Blue Team, Red Team, or Neither team?')));
      for (const id of ids) {
        if (id !== gamblerId) {
          ctx.show(id, {
            title: 'Final bet',
            wait: 'The Gambler is placing their bet…',
            me: meOf(id),
            endsAt: S.endsAt,
          });
        }
      }
      const got = await ctx.ask(gamblerId, {
        title: 'Place your final bet!',
        text: 'Who won this game?',
        choices: [
          { label: 'Blue Team', value: 'crew' },
          { label: 'Red Team', value: 'swarm' },
          { label: 'Neither team', value: 'none' },
        ],
        me: meOf(gamblerId),
        endsAt: S.endsAt,
      }, { timeout: GAMBLE_TIME, after: { wait: 'Bet locked in. Look at the TV!', me: meOf(gamblerId), endsAt: S.endsAt } });
      gamblePick = got.get(gamblerId) ?? 'crew';
    }

    // ---------- reveal ----------
    S.phase = 'end';
    const captain = ids.find((id) => S.role.get(id) === 'captain');
    const mimic = ids.find((id) => S.role.get(id) === 'mimic');
    const doctorId = ids.find((id) => S.role.get(id) === 'doctor');
    const engineerId = ids.find((id) => S.role.get(id) === 'engineer');
    const together = S.room.get(captain) === S.room.get(mimic);
    let winner = together ? 'swarm' : 'crew';
    let conditionNote = null;
    if (setup.doctorEngineer) {
      if (winner === 'crew' && !S.doctorMet) {
        winner = 'none';
        conditionNote = 'The Doctor never card-shared with the President — Blue Team loses!';
      } else if (winner === 'swarm' && !S.engineerMet) {
        winner = 'none';
        conditionNote = 'The Engineer never card-shared with the Bomber — Red Team loses!';
      }
    }

    const won = (id) => {
      const r = S.role.get(id);
      if (r === 'gambler') return gamblePick === winner;
      if (r === 'drifter') return S.room.get(id) !== S.room.get(mimic);
      return winner !== 'none' && ROLES[r].team === winner;
    };

    const winTitle = winner === 'swarm' ? 'Red Team wins!' : winner === 'crew' ? 'Blue Team wins!' : 'Neither team wins!';
    const winColor = TEAMS[winner]?.color || '#9ca3af';
    const betLabel = gamblePick === 'crew' ? 'Blue Team' : gamblePick === 'swarm' ? 'Red Team' : 'Neither team';
    const docEngStatus = setup.doctorEngineer && doctorId && engineerId
      ? `Doctor (${name(doctorId)}) ${S.doctorMet ? 'card-shared with President ✓' : 'missed President ✗'} · Engineer (${name(engineerId)}) ${S.engineerMet ? 'card-shared with Bomber ✓' : 'missed Bomber ✗'}`
      : null;
    const gamblerStatus = gamblerId
      ? `Gambler (${name(gamblerId)}) bet on ${betLabel} — ${won(gamblerId) ? 'guessed right and wins!' : 'guessed wrong.'}`
      : null;
    const outcomeLine = winner === 'none'
      ? conditionNote
      : together ? 'The Bomber reached the President. Red Team wins.' : 'The President escaped the Bomber. Blue Team wins.';

    for (const id of ids) {
      const role = ROLES[S.role.get(id)];
      const parts = [outcomeLine, docEngStatus, gamblerStatus].filter(Boolean);
      ctx.show(id, {
        title: won(id) ? 'You won!' : 'You lost',
        image: card(S.role.get(id)),
        text: parts.join('\n'),
        color: won(id) ? TEAMS[role.team].color : '#9ca3af', buzz: true,
      });
    }
    put(h('div.al-say', h('h1', 'Where is the President?')));
    await ctx.sleep(2500);
    put(h('div.al-reveal',
      revealCard(captain, 'The President')),
    h('p.sub', `${name(captain)} ended in ${MODULES[S.room.get(captain)]}`));
    await ctx.sleep(3500);
    put(h('div.al-say', h('h1', 'And the Bomber?')));
    await ctx.sleep(2500);
    put(h('div.al-reveal', revealCard(captain, 'The President'), revealCard(mimic, 'The Bomber')),
      h('h1.al-result', { style: { color: winColor } }, winTitle),
      h('p.sub', together ? `Both in ${MODULES[S.room.get(captain)]}.` : 'They ended in different rooms.'),
      conditionNote ? h('p.al-note', conditionNote) : null,
      docEngStatus ? h('p.al-status', docEngStatus) : null,
      gamblerStatus ? h('p.al-status', gamblerStatus) : null);
    sfx('win');
    await ctx.sleep(6000);
    // everyone's cards, by room
    put(
      h('h1.al-result', { style: { color: winColor } }, winTitle),
      conditionNote ? h('p.al-note', conditionNote) : null,
      h('div.al-ship.al-final', ['A', 'B'].map((r) => h('div.al-mod',
        h('h2', MODULES[r]),
        h('div.al-cards', members(r).map((id) => h('div.al-mini' + (won(id) ? '.won' : ''),
          h('img', { src: card(S.role.get(id)) }),
          h('span', { style: { color: color(id) } }, name(id)))))))),
      docEngStatus ? h('p.al-status', docEngStatus) : null,
      gamblerStatus ? h('p.al-status', gamblerStatus) : null,
      ids.some((id) => S.role.get(id) === 'drifter')
        ? h('p.al-status', ids.filter((id) => S.role.get(id) === 'drifter').map((id) => `Survivor ${name(id)} ${won(id) ? 'got away from the Bomber and wins too.' : 'got stuck with the Bomber.'}`).join(' '))
        : null);
    await ctx.sleep(15000);

    // ================= helpers =================

    function sfx(name) { try { ctx.sfx?.(name); } catch {} }
    function put(...kids) { ctx.el.replaceChildren(...kids.filter(Boolean)); }

    function revealCard(id, label) {
      return h('div.al-big',
        h('p.sub', label),
        h('img', { src: card(S.role.get(id)) }),
        h('h2', { style: { color: color(id) } }, name(id)),
        h('p.al-where', MODULES[S.room.get(id)]));
    }

    async function intro() {
      let choose;
      const chosen = new Promise((r) => (choose = r));
      let doctorEngineer = n >= 10;
      let grey = 'gambler';
      const docBtn = h('button.ghost.sm' + (doctorEngineer ? '.al-toggle-on' : ''), {
        onclick: () => {
          doctorEngineer = !doctorEngineer;
          docBtn.textContent = `Doctor & Engineer: ${doctorEngineer ? 'On' : 'Off'}`;
          docBtn.classList.toggle('al-toggle-on', doctorEngineer);
        },
      }, `Doctor & Engineer: ${doctorEngineer ? 'On' : 'Off'}`);
      const greyBtn = n % 2 === 1 ? h('button.ghost.sm.al-toggle-grey', {
        onclick: () => {
          grey = grey === 'gambler' ? 'survivor' : 'gambler';
          greyBtn.textContent = `Grey role: ${grey === 'gambler' ? 'Gambler' : 'Survivor'}`;
        },
      }, 'Grey role: Gambler') : null;

      put(h('div.al-intro',
        h('div.al-introcards', ['captain', 'back', 'mimic'].map((r) => h('img', { src: card(r) }))),
        h('h1', 'Two Rooms and a Boom'),
        h('p.lead', 'The game is split into two rooms: this room and another one. Somewhere among you are the President and the Bomber.'),
        h('ul.al-rules',
          h('li', h('b', { style: { color: TEAMS.crew.color } }, 'Blue Team'), ' wins if the President ends up in a different room from the Bomber.'),
          h('li', h('b', { style: { color: TEAMS.swarm.color } }, 'Red Team'), ' wins if the Bomber ends up in the same room as the President.'),
          h('li', 'Propose a card or colour share with someone in your room — if they accept, you both reveal at the same time.'),
          h('li', 'Each room elects a leader. When the timer runs out, leaders swap hostages between rooms.'),
          h('li', 'Three rounds, then the final swap completes and the cards are revealed.')),
        h('div.al-opts', docBtn, greyBtn),
        h('p.sub', 'Pick a game length:'),
        h('div.row', Object.entries(LENGTHS).map(([k, v]) => h('button' + (k === 'standard' ? '.big' : '.ghost'),
          { onclick: () => choose({ length: k, doctorEngineer, grey }) }, `${v.label} · ${v.rounds.map(fmt).join(' / ')}`)))));
      ctx.show('all', { title: 'Two Rooms and a Boom', wait: 'The host is picking game settings…' });
      const stop = ctx.clock(30);
      const timer = ctx.sleep(30000).then(() => ({ length: 'standard', doctorEngineer, grey }));
      timer.catch(() => {});
      try { return await Promise.race([chosen, timer]); } finally { stop(); }
    }

    async function waitOrSkip(ms) {
      let skip;
      S.skip = new Promise((r) => (skip = r));
      S.doSkip = skip;
      const t = ctx.sleep(ms);
      t.catch(() => {});
      await Promise.race([t, S.skip]);
      S.doSkip = null;
    }

    function plurality(r) {
      const tally = new Map();
      for (const [voter, cand] of S.votes) {
        if (S.room.get(voter) === r && S.room.get(cand) === r) tally.set(cand, (tally.get(cand) || 0) + 1);
      }
      if (!tally.size) return null;
      const best = Math.max(...tally.values());
      return ctx.pick([...tally].filter(([, v]) => v === best).map(([k]) => k));
    }

    function voteCount(id) {
      let c = 0;
      for (const [voter, cand] of S.votes) if (cand === id && S.room.get(voter) === S.room.get(id)) c++;
      return c;
    }

    /** A challenger who gets more than half the room's votes takes over. */
    function checkCoup(r) {
      const mem = members(r);
      for (const id of mem) {
        if (id !== S.chief[r] && voteCount(id) > mem.length / 2) {
          S.chief[r] = id;
          flash(`${name(id)} is the new leader of ${MODULES[r]}!`);
          sfx('ding');
          return true;
        }
      }
      return false;
    }

    function flash(msg) {
      S.flash = msg;
      clearTimeout(S.flashT);
      S.flashT = ctx.setTimeout(() => { S.flash = null; if (S.phase === 'round') { pushAll(); drawRound(); } }, 5000);
    }

    function executeMutualShare(aId, bId, what) {
      const r = S.room.get(aId);
      const doneA = S.shownTo.get(aId).get(bId) || new Set();
      doneA.add(what);
      S.shownTo.get(aId).set(bId, doneA);
      const doneB = S.shownTo.get(bId).get(aId) || new Set();
      doneB.add(what);
      S.shownTo.get(bId).set(aId, doneB);

      const roleA = S.role.get(aId);
      const roleB = S.role.get(bId);
      const teamA = what === 'team' ? (ROLES[roleA].apparentTeam || ROLES[roleA].team) : ROLES[roleA].team;
      const teamB = what === 'team' ? (ROLES[roleB].apparentTeam || ROLES[roleB].team) : ROLES[roleB].team;

      if (what === 'card') {
        if ((roleA === 'doctor' && roleB === 'captain') || (roleA === 'captain' && roleB === 'doctor')) S.doctorMet = true;
        if ((roleA === 'engineer' && roleB === 'mimic') || (roleA === 'mimic' && roleB === 'engineer')) S.engineerMet = true;
      }

      S.seen.set(bId, [{ seq: ++seq, from: aId, name: name(aId), what, role: what === 'card' ? roleA : null, team: teamA }, ...S.seen.get(bId)]);
      S.seen.set(aId, [{ seq: ++seq, from: bId, name: name(bId), what, role: what === 'card' ? roleB : null, team: teamB }, ...S.seen.get(aId)]);
      S.shares[r]++;
      sfx('pop');
      ctx.show(aId, { ...viewFor(aId), buzz: true });
      ctx.show(bId, { ...viewFor(bId), buzz: true });
      drawRound();
    }

    function viewFor(id) {
      const r = S.room.get(id);
      return {
        airlock: {
          round: S.round, rounds: S.rounds, endsAt: S.endsAt,
          room: r, roomName: MODULES[r],
          role: S.role.get(id), chief: S.chief[r],
          vote: S.votes.get(id) ?? null,
          mates: members(r).filter((x) => x !== id).map((x) => ({
            id: x, name: name(x), color: color(x), chief: x === S.chief[r], votes: voteCount(x),
            shown: S.shownTo.get(id).has(x),
            shownCard: !!S.shownTo.get(id).get(x)?.has('card'),
            outgoing: S.offers.get(`${id}:${x}`)?.what || null,
          })),
          incoming: [...S.offers.values()]
            .filter((o) => o.to === id && S.room.get(o.from) === r)
            .map((o) => ({ seq: o.seq, from: o.from, name: name(o.from), color: color(o.from), what: o.what })),
          myVotes: voteCount(id),
          seen: S.seen.get(id).slice(0, 30),
          flash: S.flash,
        },
        me: meOf(id),
      };
    }

    function pushAll() {
      if (S.phase !== 'round') return;
      for (const id of ids) ctx.show(id, viewFor(id));
    }

    function drawRound() {
      if (S.phase !== 'round') return;
      const k = Math.min(hostages[S.round - 1], members('A').length - 1, members('B').length - 1);
      drawModules(`Round ${S.round} of ${S.rounds}`,
        `When time runs out, each leader sends ${k} ${k === 1 ? 'hostage' : 'hostages'} to the other room.`,
        h('div.row',
          S.round === S.rounds ? h('p.al-last', 'Last round! Final swap after this.') : null,
          h('button.ghost.sm', { onclick: () => S.doSkip?.() }, 'Swap hostages now')));
    }

    function drawModules(title, sub, extra) {
      put(
        h('h1', title),
        h('p.sub', sub),
        S.flash ? h('div.al-flash', S.flash) : null,
        h('div.al-ship',
          modPanel('A'),
          h('div.al-lock', h('img', { src: card('back') }), h('span', 'SWAP')),
          modPanel('B')),
        extra || null);
    }

    function modPanel(r) {
      return h('div.al-mod',
        h('h2', MODULES[r], h('small', r === 'A' ? ' (TV room)' : ' (other room)')),
        h('div.al-people', members(r).map((id) => h('div.chip.al-chip' + (online(id) ? '' : '.away'),
          { style: { '--c': color(id) } },
          S.chief[r] === id ? h('span.al-crown', '★') : null, name(id)))),
        S.phase === 'round' ? h('p.al-stat', `${S.shares[r]} reveal${S.shares[r] === 1 ? '' : 's'} this round`) : null);
    }

    function drawSwap(sent, last) {
      put(
        h('h1', last ? 'Final swap!' : 'Hostage swap'),
        h('div.al-ship.al-swap',
          h('div.al-mod', h('h2', 'A → B'), h('div.al-people', sent.A.map((id) => h('div.chip.al-chip.al-go', { style: { '--c': color(id) } }, name(id))))),
          h('div.al-lock.open', h('img', { src: card('back') })),
          h('div.al-mod', h('h2', 'B → A'), h('div.al-people', sent.B.map((id) => h('div.chip.al-chip.al-go', { style: { '--c': color(id) } }, name(id)))))),
        h('p.sub', last ? 'Final positions are locked in…' : 'Go to your new room now.'));
    }

  } finally {
    document.getElementById('airlock-css')?.remove();
  }
}

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function injectCss() {
  document.getElementById('airlock-css')?.remove();
  const css = Object.assign(document.createElement('style'), { id: 'airlock-css' });
  css.textContent = `
  .al-intro { display: flex; flex-direction: column; align-items: center; gap: 1.2vh; max-width: 1200px; }
  .al-intro h1 { font-size: 3.4em; letter-spacing: .03em; margin: 0; }
  .al-intro .lead { font-size: 1.3em; max-width: 900px; margin: 0; }
  .al-introcards { display: flex; gap: 2vw; }
  .al-introcards img { height: 22vh; filter: drop-shadow(0 10px 24px #0008); }
  .al-introcards img:first-child { transform: rotate(-8deg); }
  .al-introcards img:last-child { transform: rotate(8deg); }
  .al-rules { text-align: left; font-size: 1.05em; max-width: 1000px; margin: .4em 0; display: grid; gap: .3em; }
  .al-opts { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; margin: .2em 0; }
  .al-toggle-on { border-color: #3b82f6 !important; color: var(--fg) !important; background: color-mix(in srgb, #3b82f6 22%, var(--card)) !important; }
  .al-toggle-grey { border-color: #9ca3af !important; color: var(--fg) !important; background: color-mix(in srgb, #9ca3af 16%, var(--card)) !important; }
  .al-say { display: flex; flex-direction: column; align-items: center; gap: 2vh; }
  .al-say h1 { font-size: 3.2em; }
  .al-back { height: 34vh; animation: al-flip 1.6s ease-in-out infinite alternate; }
  @keyframes al-flip { from { transform: perspective(800px) rotateY(-18deg); } to { transform: perspective(800px) rotateY(18deg); } }
  .al-ship { display: grid; grid-template-columns: 1fr auto 1fr; gap: 2vw; width: 100%; max-width: 1500px; align-items: stretch; }
  .al-mod { background: var(--card); border: 3px solid var(--line); border-radius: 28px; padding: 2.5vh 1.5vw;
    display: flex; flex-direction: column; gap: 1.5vh; min-height: 34vh; }
  .al-mod h2 { font-size: 1.7em; margin: 0; }
  .al-mod small { color: var(--dim); font-size: .55em; font-weight: 700; }
  .al-people { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; align-content: flex-start; flex: 1; }
  .al-chip { font-size: 1.05em; padding: 8px 18px; }
  .al-crown { color: #ffd34d; font-size: 1.2em; }
  .al-stat { color: var(--dim); margin: 0; font-size: .85em; }
  .al-lock { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: #ffd34d; font-weight: 900; letter-spacing: .2em; font-size: .8em; }
  .al-lock img { height: 18vh; transition: transform .8s; }
  .al-lock.open img { animation: al-spin 2s ease-in-out infinite; }
  @keyframes al-spin { to { transform: rotate(360deg); } }
  .al-go { animation: pop .4s ease-out both; }
  .al-flash { background: #ffd34d; color: #120f1d; font-weight: 900; padding: .5em 1.2em; border-radius: 99px; animation: pop .3s ease-out; }
  .al-last { color: #ffd34d; font-weight: 900; margin: 0; }
  .al-reveal { display: flex; gap: 6vw; justify-content: center; }
  .al-big { display: flex; flex-direction: column; align-items: center; animation: pop .5s ease-out; }
  .al-big img { height: 42vh; filter: drop-shadow(0 10px 30px #000a); }
  .al-big h2 { font-size: 2em; margin: .3em 0 0; }
  .al-where { font-size: 1.3em; font-weight: 900; margin: 0; }
  .al-result { font-size: 3em; }
  .al-note { font-size: 1.25em; font-weight: 800; color: #ffd34d; margin: 0; }
  .al-status { font-size: 1.05em; color: var(--dim); margin: 0; max-width: 1100px; }
  .al-final { grid-template-columns: 1fr 1fr; }
  .al-cards { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; }
  .al-mini { display: flex; flex-direction: column; align-items: center; gap: 4px; font-weight: 900; font-size: .8em; opacity: .55; }
  .al-mini.won { opacity: 1; }
  .al-mini img { height: 15vh; }
  `;
  document.head.append(css);
}
