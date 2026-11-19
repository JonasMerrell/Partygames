// Bracket Brawl: everyone writes an entry, then entries are seeded into a
// knockout bracket (house entries fill empty slots). Before the first match,
// everyone bets on the champion (+800), with a Double-Down (+1200 / -200) or
// Finalist Side Bet (+400) right before the Final. Bracket 2 is a Blind Bracket
// with secret twists revealed before betting and before the Final.
//   +100 per vote your entry gets, +1000 if your entry is champion
//   +800 for champion bet (+1200 / -200 if doubled down), +400 finalist side bet
import { TOPICS, BLIND_TOPICS } from './topics.js';

const WRITE_TIME = 50;
const BET_TIME = 25;
const FINAL_BET_TIME = 18;
const VOTE_TIME = 15;

export default async function (ctx) {
  const { h } = ctx;
  installCss();
  try {
    const score = new Map(ctx.players.map((p) => [p.id, 0]));
    const add = (id, n) => score.set(id, Math.max(0, (score.get(id) || 0) + n));
    const topics = ctx.shuffle(TOPICS);
    const blindTopics = ctx.shuffle(BLIND_TOPICS);
    const brackets = 2;
    const satOut = new Set(); // authors whose entry missed the last bracket (more than 8 entries)

    await ctx.say('Bracket Brawl', 'Your answers fight it out. Bet on the champion.', 3500);

    for (let b = 1; b <= brackets; b++) {
      const players = ctx.connected;
      if (players.length < 3) return await ctx.say('Not enough players', 'Bracket Brawl needs at least 3 people.', 5000);
      const isBlind = b === 2;
      const topic = isBlind ? blindTopics.pop() : topics.pop();
      const writeQ = isBlind ? topic.setup : topic.q;

      // --- entries (two each in small games) ---
      ctx.music?.('think');
      const per = players.length <= 3 ? 2 : 1;
      const entries = [];
      const done = new Set();
      const board = () => ctx.el.replaceChildren(
        h('div.bb-num', `Bracket ${b} of ${brackets}`),
        h('h1.bb-topic', writeQ),
        isBlind ? h('p.bb-dim', 'BLIND BRACKET — write anything that fits. The REAL question is a secret!') : null,
        h('div.chips', players.map((p) => h('div.chip' + (done.has(p.id) ? '' : '.away'),
          { style: { '--c': p.color } }, (done.has(p.id) ? '✓ ' : '') + p.name))));
      board();
      const deadline = Date.now() + WRITE_TIME * 1000;
      const stop = ctx.clock(WRITE_TIME);
      try {
        await Promise.all(players.map(async (p) => {
          for (let k = 0; k < per && Date.now() < deadline; k++) {
            let note = '';
            while (Date.now() < deadline) {
              const got = await ctx.ask(p, {
                title: per > 1 ? `Entry ${k + 1} of ${per}` : 'Your entry',
                text: writeQ + (isBlind ? '\n\nBLIND BRACKET — write anything that fits. The REAL question is a secret!' : '') + (note ? `\n\n${note}` : ''),
                input: { placeholder: 'A contender', max: 40, submit: 'Enter the ring' },
              }, { timeout: (deadline - Date.now()) / 1000, clock: false, onAnswer: () => ctx.sfx?.('pop'), after: { wait: 'Entered! Waiting for the others…' } });
              if (!got.has(p.id)) break;
              const v = got.get(p.id).trim();
              if (!v) { note = 'Please type an entry.'; continue; }
              if (entries.some((e) => e.text.toLowerCase() === v.toLowerCase())) {
                note = 'Someone already entered that! Try another.';
                continue;
              }
              entries.push({ text: v, by: p });
              break;
            }
          }
          done.add(p.id); board();
        }));
      } finally {
        stop();
      }

      // Fill to 4 or 8 with house entries.
      const size = entries.length <= 4 ? 4 : 8;
      for (const x of ctx.shuffle(topic.house)) {
        if (entries.length >= size) break;
        if (!entries.some((e) => e.text.toLowerCase() === x.toLowerCase())) entries.push({ text: x, by: null });
      }
      // More than 8 entries: those who sat out last time go first.
      const seeded = ctx.shuffle(entries).sort((x, y) => (satOut.has(y.by?.id) ? 1 : 0) - (satOut.has(x.by?.id) ? 1 : 0));
      let field = ctx.shuffle(seeded.slice(0, size));
      satOut.clear();
      for (const e of seeded.slice(size)) if (e.by) satOut.add(e.by.id);
      const rounds = [field];

      const drawBracket = (hl) => h('div.bb-bracket', rounds.map((r, ri) => h('div.bb-col', r.map((e) =>
        h('div.bb-slot' + (hl && hl.includes(e) ? '.bb-hl' : '') + (rounds[ri + 1] && !rounds[ri + 1].includes(e) ? '.bb-out' : ''),
          { style: { '--c': e.by?.color || '#8a83a8' } }, e.text)))));

      let activeQ = isBlind ? topic.twist : topic.q;
      if (isBlind) await revealTwist(ctx, 'PLOT TWIST!', topic.twist);

      // --- initial bets ---
      const cut = [...satOut].map((id) => ctx.player(id)?.name).filter(Boolean);
      ctx.el.replaceChildren(h('h2.bb-topic', activeQ), drawBracket(), h('p.bb-dim', 'Place your bets: who wins it all?'),
        cut.length ? h('p.bb-dim', `Didn't make the cut this time (first in next time): ${cut.join(', ')}`) : null);
      const bets = new Map();
      const stopB = ctx.clock(BET_TIME);
      try {
        await Promise.all(players.map(async (p) => {
          const got = await ctx.ask(p, {
            title: 'Bet on the champion', text: activeQ,
            choices: field.map((e, i) => ({ label: e.text, value: i, disabled: e.by?.id === p.id })),
          }, { timeout: BET_TIME, clock: false, after: { wait: 'Bet placed. Let the brawl begin!' } });
          if (got.has(p.id) && field[got.get(p.id)]?.by?.id !== p.id) bets.set(p.id, field[got.get(p.id)]);
        }));
      } finally {
        stopB();
      }

      // --- matches ---
      let doubled = new Set();
      let sideBets = new Map();
      ctx.music?.('tense');
      while (field.length > 1) {
        if (field.length === 2) {
          if (isBlind) {
            await revealTwist(ctx, 'FINAL TWIST!', topic.finalTwist);
            activeQ = topic.finalTwist;
          }
          ({ doubled, sideBets } = await collectFinalBets(ctx, field, activeQ, bets));
        }
        const next = [];
        const label = field.length === 2 ? 'FINAL' : field.length === 4 ? 'Semi-final' : 'Quarter-final';
        for (let i = 0; i < field.length; i += 2) {
          const A = field[i], B = field[i + 1];
          ctx.el.replaceChildren(h('div.bb-num', label), h('h2.bb-topic', activeQ),
            h('div.bb-vs', h('div.bb-fighter', A.text), h('span.bb-vsword', 'VS'), h('div.bb-fighter', B.text)));
          ctx.sfx?.('start');
          const authors = [...new Set([A.by, B.by].filter(Boolean))];
          if (authors.length) ctx.show(authors, { title: label, wait: 'Your contender is in the ring! Sit tight while the room votes…' });
          const voters = ctx.connected.filter((p) => p.id !== A.by?.id && p.id !== B.by?.id);
          const voteStart = Date.now();
          const voteMs = { a: [], b: [] };
          const votes = await ctx.ask(voters, {
            title: label, text: activeQ,
            choices: [{ label: A.text, value: 'a' }, { label: B.text, value: 'b' }],
          }, {
            timeout: VOTE_TIME,
            onAnswer: (p, v) => { if (voteMs[v]) voteMs[v].push(Date.now() - voteStart); },
            after: { wait: 'Vote in!' },
          });
          const va = [...votes.values()].filter((v) => v === 'a').length;
          const vb = votes.size - va;
          if (A.by) add(A.by.id, va * 100);
          if (B.by) add(B.by.id, vb * 100);
          A.votes = (A.votes || 0) + va;
          B.votes = (B.votes || 0) + vb;
          const { win, tieNote } = resolveMatchWinner(A, B, va, vb, voteMs);
          next.push(win);
          ctx.sfx?.('ding');
          ctx.el.replaceChildren(h('div.bb-num', label), h('h2.bb-topic', activeQ),
            h('div.bb-vs',
              h('div.bb-fighter' + (win === A ? '.bb-win' : '.bb-lose'), A.text, h('small', `${va} vote${va === 1 ? '' : 's'}`)),
              h('span.bb-vsword', 'VS'),
              h('div.bb-fighter' + (win === B ? '.bb-win' : '.bb-lose'), B.text, h('small', `${vb} vote${vb === 1 ? '' : 's'}`))),
            tieNote && h('p.bb-dim', tieNote));
          ctx.show('all', { wait: 'Next match coming up…' });
          await ctx.sleep(3500);
        }
        rounds.push(next);
        field = next;
        ctx.el.replaceChildren(h('h2.bb-topic', activeQ), drawBracket(next));
        await ctx.sleep(3000);
      }

      // --- champion ---
      ctx.music?.('party');
      const champ = field[0];
      if (champ.by) add(champ.by.id, 1000);
      const { doubledWin, doubledLose, keptWin, sideWin } = awardChampionBets(ctx, champ, bets, doubled, sideBets, add);
      const anyRight = doubledWin.length || keptWin.length || sideWin.length;
      ctx.show('all', { title: 'CHAMPION', wait: `🏆 ${champ.text}` });
      ctx.sfx?.('win');
      ctx.el.replaceChildren(
        h('div.bb-num', 'CHAMPION'),
        h('div.bb-champ', '🏆 ', champ.text),
        h('p', champ.by ? h('span', { style: { color: champ.by.color } }, `entered by ${champ.by.name} · +1000`) : 'a house entry!'),
        doubledWin.length ? h('p.bb-dim', `🔥 Doubled down (+1200): ${doubledWin.map((p) => p.name).join(', ')}`) : null,
        keptWin.length ? h('p.bb-dim', `Called it (+800): ${keptWin.map((p) => p.name).join(', ')}`) : null,
        sideWin.length ? h('p.bb-dim', `Finalist side bet (+400): ${sideWin.map((p) => p.name).join(', ')}`) : null,
        doubledLose.length ? h('p.bb-dim', `Doubled & lost (-200): ${doubledLose.map((p) => p.name).join(', ')}`) : null,
        !anyRight ? h('p.bb-dim', 'Nobody bet on the champion!') : null,
      );
      await ctx.sleep(6500);
      await scoreboard(ctx, score, b === brackets ? 'Final scores' : 'Scores', 5500);
    }

    const best = Math.max(...score.values());
    const winners = ctx.players.filter((p) => score.get(p.id) === best).map((p) => p.name);
    ctx.show('all', { title: 'Game over!', wait: `${winners.join(' & ')} won.` });
    await ctx.say(`🏆 ${winners.join(' & ')}`, 'undisputed bracket champion', 6000);
  } finally {
    if (typeof document !== 'undefined') document.getElementById('bracket-brawl-css')?.remove();
  }
}

async function revealTwist(ctx, heading, question) {
  const { h } = ctx;
  ctx.show('all', { title: heading, text: question, wait: 'Look at the big screen!' });
  ctx.sfx?.('whoosh');
  ctx.el.replaceChildren(h('div.bb-twist',
    h('div.bb-num', heading),
    h('h1.bb-topic', question)));
  await ctx.sleep(4000);
}

async function collectFinalBets(ctx, field, activeQ, bets) {
  const { h } = ctx;
  const doubled = new Set();
  const sideBets = new Map();
  const bettors = ctx.connected;
  ctx.el.replaceChildren(
    h('div.bb-num', 'FINAL BETS'),
    h('h2.bb-topic', activeQ),
    h('div.bb-vs',
      h('div.bb-fighter', field[0].text),
      h('span.bb-vsword', 'VS'),
      h('div.bb-fighter', field[1].text)),
    h('p.bb-dim', 'Double down on your finalist (+1200 / -200) or place a side bet (+400)!'));
  const stop = ctx.clock(FINAL_BET_TIME);
  try {
    await Promise.all(bettors.map(async (p) => {
      const orig = bets.get(p.id);
      const origInFinal = orig && field.includes(orig);
      if (origInFinal) {
        const got = await ctx.ask(p, {
          title: 'Final Bet — Double Down?',
          text: activeQ,
          choices: [
            { label: `🔥 Double Down on "${orig.text}" (+1200 / -200)`, value: 'double' },
            { label: 'Keep original bet (+800)', value: 'keep' },
          ],
        }, { timeout: FINAL_BET_TIME, clock: false, after: { wait: 'Locked in! Here comes the Final…' } });
        if (got.get(p.id) === 'double') doubled.add(p.id);
        return;
      }
      if (field.every((e) => e.by?.id === p.id)) {
        ctx.show(p, { title: 'Finalist Side Bet (+400)', wait: 'Both finalists are yours! Sit tight for the Final…' });
        return;
      }
      const got = await ctx.ask(p, {
        title: 'Finalist Side Bet (+400)',
        text: `${activeQ}${orig ? `\n\nYour pick "${orig.text}" was knocked out!` : ''}`,
        choices: field.map((e, i) => ({ label: e.text, value: i, disabled: e.by?.id === p.id })),
      }, { timeout: FINAL_BET_TIME, clock: false, after: { wait: 'Side bet placed! Here comes the Final…' } });
      const pick = got.has(p.id) ? field[got.get(p.id)] : null;
      if (pick && pick.by?.id !== p.id) sideBets.set(p.id, pick);
    }));
  } finally {
    stop();
  }
  return { doubled, sideBets };
}

function resolveMatchWinner(A, B, va, vb, voteMs) {
  if (va !== vb) return { win: va > vb ? A : B, tieNote: '' };
  if (A.votes !== B.votes) {
    const win = A.votes > B.votes ? A : B;
    return {
      win,
      tieNote: `A tie! ${win.text} advances with more tournament votes (${Math.max(A.votes, B.votes)} vs ${Math.min(A.votes, B.votes)}).`,
    };
  }
  if (voteMs.a.length > 0 && voteMs.b.length > 0) {
    const avgA = voteMs.a.reduce((s, x) => s + x, 0) / voteMs.a.length;
    const avgB = voteMs.b.reduce((s, x) => s + x, 0) / voteMs.b.length;
    if (avgA !== avgB) {
      const win = avgA < avgB ? A : B;
      const fast = Math.min(avgA, avgB), slow = Math.max(avgA, avgB);
      return {
        win,
        tieNote: `A tie! ${win.text}'s crowd voted faster (${(fast / 1000).toFixed(1)}s vs ${(slow / 1000).toFixed(1)}s)!`,
      };
    }
  }
  return { win: Math.random() < 0.5 ? A : B, tieNote: 'A tie! The coin toss decides.' };
}

function awardChampionBets(ctx, champ, bets, doubled, sideBets, add) {
  const doubledWin = [], doubledLose = [], keptWin = [], sideWin = [];
  for (const [id, entry] of bets) {
    const p = ctx.player(id);
    if (!p) continue;
    if (doubled.has(id)) {
      if (entry === champ) { add(id, 1200); doubledWin.push(p); }
      else { add(id, -200); doubledLose.push(p); }
    } else if (entry === champ) {
      add(id, 800);
      keptWin.push(p);
    }
  }
  for (const [id, entry] of sideBets) {
    const p = ctx.player(id);
    if (p && entry === champ) {
      add(id, 400);
      sideWin.push(p);
    }
  }
  return { doubledWin, doubledLose, keptWin, sideWin };
}

async function scoreboard(ctx, score, title, ms) {
  const { h } = ctx;
  const rows = ctx.players.map((p) => ({ p, s: score.get(p.id) || 0 })).sort((a, b) => b.s - a.s);
  const top = rows[0]?.s || 1;
  ctx.el.replaceChildren(h('h1', title), h('div.bb-scores', rows.map(({ p, s }) =>
    h('div.bb-srow', h('span.bb-sname', p.name),
      h('div.bb-sbar', h('div', { style: { width: `${Math.max(4, (s / top) * 100)}%`, background: p.color } })),
      h('span', s)))));
  await ctx.sleep(ms);
}

const CSS = `
  .bb-num { color: var(--accent); font-weight: 900; letter-spacing: .15em; }
  .bb-topic { font-size: 2em; max-width: 1300px; }
  .bb-dim { color: var(--dim); font-size: 1.2em; }
  .bb-twist { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 4vh 3vw; border-radius: 28px;
    background: radial-gradient(circle at 50% 35%, color-mix(in srgb, var(--accent) 22%, var(--card)), var(--bg2));
    border: 3px solid var(--accent); box-shadow: 0 0 60px color-mix(in srgb, var(--accent) 35%, transparent);
    max-width: 1300px; animation: pop .45s ease-out; }
  .bb-twist .bb-num { font-size: 1.6em; }
  .bb-twist .bb-topic { margin: 0; font-size: 2.3em; }
  .bb-bracket { display: flex; gap: 2vw; align-items: stretch; width: min(1500px, 100%); }
  .bb-col { flex: 1; display: flex; flex-direction: column; justify-content: space-around; gap: 10px; }
  .bb-slot { background: color-mix(in srgb, var(--c) 18%, var(--card)); border-left: 6px solid var(--c); border-radius: 10px;
    padding: 10px 14px; font-weight: 800; text-align: left; overflow-wrap: anywhere; }
  .bb-slot.bb-out { opacity: .35; text-decoration: line-through; }
  .bb-slot.bb-hl { box-shadow: 0 0 0 3px var(--accent); animation: pop .35s ease-out; }
  .bb-vs { display: flex; gap: 3vw; align-items: stretch; width: min(1400px, 100%); }
  .bb-vsword { align-self: center; font-size: 2.4em; font-weight: 900; color: var(--accent); font-style: italic; }
  .bb-fighter { flex: 1; background: var(--card); border: 4px solid var(--line); border-radius: 24px; padding: 5vh 2vw;
    font-size: 2em; font-weight: 900; display: flex; flex-direction: column; gap: 10px; justify-content: center;
    animation: pop .35s ease-out; overflow-wrap: anywhere; }
  .bb-fighter small { font-size: .5em; color: var(--dim); }
  .bb-win { border-color: var(--accent); box-shadow: 0 0 40px color-mix(in srgb, var(--accent) 50%, transparent); transform: scale(1.04); }
  .bb-lose { opacity: .45; transform: rotate(-2deg) scale(.95); }
  .bb-champ { font-size: 3.4em; font-weight: 900; color: var(--accent); max-width: 1300px; animation: pop .5s ease-out; }
  .bb-scores { width: min(1000px, 100%); display: flex; flex-direction: column; gap: 14px; }
  .bb-srow { display: grid; grid-template-columns: 8em 1fr 4em; gap: 16px; align-items: center; font-weight: 800; text-align: left; }
  .bb-sname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bb-sbar { height: 1.4em; background: var(--bg2); border-radius: 99px; overflow: hidden; }
  .bb-sbar div { height: 100%; border-radius: 99px; }
`;

function installCss() {
  if (typeof document === 'undefined') return;
  document.getElementById('bracket-brawl-css')?.remove();
  document.head.append(Object.assign(document.createElement('style'), { id: 'bracket-brawl-css', textContent: CSS }));
}
