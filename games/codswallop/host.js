// Codswallop: Victorian Broadsheet & Penny-Dreadful Tabloid Edition.
// The TV prints an obscure word, odd law or strange fact onto "The Codswallop Gazette".
// Everyone writes a convincing fake answer, the real one is shuffled in, and everybody
// votes for the truth. Find the truth for points; fool other people for more.
import { PROMPTS, CATEGORIES, DECOYS } from './prompts.js';

const WRITE_TIME = 60;   // seconds to write a lie
const VOTE_TIME = 30;
const PICK_TIME = 12;
const TRUTH_PTS = 1000;  // for voting for the real answer
const FOOL_PTS = 500;    // per player who votes for your lie
const KNOW_PTS = 250;    // for typing the real answer by accident (once per prompt, silent!)
// One entry per prompt: its points multiplier. The last one is the finale.
const ROUNDS = [1, 1, 1, 2, 2, 3];

export default async function (ctx) {
  const { h } = ctx;
  injectCss();
  const sfx = (n) => { try { ctx.sfx?.(n); } catch {} };
  const playClip = (file, vol = 0.85) => { try { ctx.playSfx?.(`audio/${file}`, vol); } catch {} };
  const music = (m) => { try { ctx.music?.(m); } catch {} };
  const score = new Map(ctx.players.map((p) => [p.id, 0]));
  const add = (id, pts) => score.set(id, (score.get(id) || 0) + pts);
  const decks = {};
  for (const p of ctx.shuffle(PROMPTS)) (decks[p.cat] ||= []).push(p);

  if (ctx.connected.length < 2) return ctx.say('Not enough players', 'Codswallop needs at least 2 people.', 5000);

  let currentEdition = 'EDITION I';
  let currentBadge = '';
  const gazette = (...children) => h('div.cw-gazette',
    h('header.cw-masthead',
      h('div.cw-meta', h('span', 'LONDON · EST. 1889'), h('span', currentEdition), h('span', 'PRICE: 1 FARTHING')),
      h('div.cw-paper-title', 'THE CODSWALLOP GAZETTE'),
      h('div.cw-meta.cw-tagline', h('span', 'ALL THE FIBS FIT TO PRINT'), currentBadge && h('span.cw-special-badge', currentBadge))),
    h('div.cw-body', ...children));

  // ---------- title ----------
  ctx.show('all', { image: ctx.asset('logo.svg'), title: 'The Codswallop Gazette', wait: 'Look at the front page!' });
  ctx.el.replaceChildren(gazette(
    h('div.cw-title',
      h('div.cw-headline-big', 'EXTRA! EXTRA! READ ALL ABOUT IT!'),
      h('ol.cw-rules',
        h('li', 'A bizarre word, odd law or strange fact hits the front page.'),
        h('li', 'File a convincing fake report on your phone.'),
        h('li', 'Spot the verified truth shuffled among the lies.'),
        h('li', h('b', `+${TRUTH_PTS}`), ' for finding the truth, ', h('b', `+${FOOL_PTS}`), ' for every reader you fool.')))));
  await ctx.sleep(8500);

  let chooserIdx = 0;
  for (const [i, mult] of ROUNDS.entries()) {
    const last = i === ROUNDS.length - 1;
    const players = ctx.connected;
    if (players.length < 2) return ctx.say('Not enough players', 'Everyone else left!', 5000);

    currentEdition = `EDITION ${i + 1} OF ${ROUNDS.length}`;
    currentBadge = last ? 'SPECIAL EDITION · FINAL FIB (3×)' : mult > 1 ? `DOUBLE EDITION · ${mult}× POINTS` : '';
    if (last) playClip('quip_final.wav', 0.95);
    ctx.el.replaceChildren(gazette(
      h('div.cw-interlude',
        h('div.cw-kicker', last ? 'STOP THE PRESSES!' : `PROMPT ${i + 1} OF ${ROUNDS.length}`),
        h('div.cw-headline-big', last ? 'The Final Fib' : 'Fresh Off the Press'),
        h('p.cw-dim', mult > 1 ? `Every point is worth ${mult}× this round!` : 'Sharpen your quills and prepare to bluff.'))));
    await ctx.sleep(last ? 3400 : 2400);

    // ---------- choose a category ----------
    const cats = Object.keys(CATEGORIES).filter((c) => decks[c]?.length);
    const chooser = players[chooserIdx++ % players.length];
    ctx.el.replaceChildren(gazette(
      h('div.cw-pick',
        h('p.cw-dim', h('span.cw-ink-name', { style: { '--c': chooser.color } }, chooser.name), ' is selecting the column…'),
        h('div.cw-cats', cats.map((c) => h('div.cw-cat', h('span.cw-caticon', CATEGORIES[c].icon), CATEGORIES[c].name))))));
    ctx.show(players.filter((p) => p.id !== chooser.id), { wait: `${chooser.name} is picking a category…` });
    const picked = await ctx.ask(chooser, {
      title: 'Pick a Gazette Column',
      choices: cats.map((c) => ({ label: `${CATEGORIES[c].icon}  ${CATEGORIES[c].name}`, value: c })),
    }, { timeout: PICK_TIME });
    const catId = cats.includes(picked.get(chooser.id)) ? picked.get(chooser.id) : ctx.pick(cats);
    const cat = CATEGORIES[catId];
    const prompt = decks[catId].pop();
    const truth = tidy(prompt.a);
    const isWord = catId === 'word' || catId === 'thing';

    // ---------- write lies ----------
    const lies = new Map(); // playerId -> text
    const knew = new Set();
    const promptEl = () => h('div.cw-prompt',
      h('div.cw-catline', cat.icon, '  ', cat.name),
      isWord ? h('div.cw-word', prompt.q) : h('div.cw-fact', blanked(h, prompt.q)),
      isWord && h('div.cw-dim', cat.ask));
    const writeChips = h('div.cw-chips');
    const board = () => writeChips.replaceChildren(...players.map((p) => h('div.cw-chip' + (lies.has(p.id) ? '.done' : ''),
      { style: { '--c': p.color } }, (lies.has(p.id) ? '✓ ' : '✎ ') + p.name)));
    ctx.el.replaceChildren(gazette(promptEl(), writeChips));
    board();
    music(last ? 'tense' : 'think');
    const phoneText = isWord ? `${cat.hint} for “${prompt.q}”.` : prompt.q.replace('____', '_____');
    const deadline = Date.now() + WRITE_TIME * 1000;
    const stopClock = ctx.clock(WRITE_TIME);
    await Promise.all(players.map(async (p) => {
      let note = '';
      for (;;) {
        const left = (deadline - Date.now()) / 1000;
        if (left <= 0) return;
        const got = await ctx.ask(p, {
          title: isWord ? prompt.q : cat.hint,
          text: (note ? note + '\n\n' : '') + phoneText,
          input: { placeholder: isWord ? 'Your fake definition' : 'Your fake answer', max: 90, submit: 'File Report!' },
        }, { timeout: left, clock: false, progress: false, after: { wait: 'Devious. Waiting for the other reporters…' } });
        if (!got.has(p.id)) return;
        const lie = tidy(got.get(p.id));
        if (!lie || !norm(lie)) {
          note = 'Please write a real lie (not just punctuation or spaces).';
          continue;
        }
        if (tooClose(lie, prompt, truth)) {
          // Silent bonus: no audio cue so we don't tip off the room!
          if (!knew.has(p.id)) { knew.add(p.id); add(p.id, KNOW_PTS * mult); }
          note = `You found the truth! +${KNOW_PTS * mult} points. Now write a fake answer instead.`;
          continue;
        }
        lies.set(p.id, lie);
        playClip('sfx_typewriter.wav', 0.65);
        board();
        return;
      }
    }));
    stopClock();

    // Merge identical lies; the truth goes in with them.
    const options = [];
    for (const [pid, text] of lies) {
      const same = options.find((o) => norm(o.text) === norm(text));
      if (same) same.authors.push(pid);
      else options.push({ text, authors: [pid], votes: [] });
    }
    const real = { text: truth, authors: [], votes: [], real: true };
    options.push(real);

    if (options.length >= 2 && options.length < 3) {
      const pool = ctx.shuffle([
        ...(DECOYS[catId] || []),
        ...PROMPTS.filter((p) => p.cat === catId && p !== prompt).map((p) => p.a),
      ]);
      for (const raw of pool) {
        if (options.length >= 4) break;
        const text = tidy(raw);
        if (tooClose(text, prompt, truth)) continue;
        if (options.some((o) => norm(o.text) === norm(text))) continue;
        options.push({ text, authors: [], votes: [], house: true });
      }
    }
    const shown = ctx.shuffle(options);

    if (shown.length < 2) {
      ctx.show('all', { wait: 'Look at the front page!' });
      ctx.el.replaceChildren(gazette(promptEl(), h('p.cw-dim', 'Nobody filed a fake! The verified truth is…'), h('div.cw-truth', truth)));
      await ctx.sleep(6000);
      continue;
    }

    // ---------- vote ----------
    const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const voted = new Set();
    const voteChips = h('div.cw-chips');
    const voteBoard = () => voteChips.replaceChildren(...ctx.connected.map((p) => h('div.cw-chip' + (voted.has(p.id) ? '.done' : ''),
      { style: { '--c': p.color } }, (voted.has(p.id) ? '✓ ' : '⏳ ') + p.name)));
    ctx.el.replaceChildren(gazette(
      promptEl(),
      h('div.cw-opts' + (shown.length > 6 ? '.many' : ''), shown.map((o, k) =>
        h('div.cw-opt', h('span.cw-letter', L[k]), h('span', o.text)))),
      voteChips));
    voteBoard();
    music('tense');
    const voters = ctx.connected;
    const stopVoteClock = ctx.clock(VOTE_TIME);
    const votes = await Promise.all(voters.map((p) => ctx.ask(p, {
      title: 'Which Report Is True?',
      text: prompt.q,
      choices: shown.map((o, k) => ({
        label: `${L[k]}. ${o.text}${o.authors.includes(p.id) ? '  (your lie)' : ''}`,
        value: k, disabled: o.authors.includes(p.id),
      })),
    }, {
      timeout: VOTE_TIME, clock: false, progress: false, after: { wait: 'Vote filed. Fingers crossed…' },
      onAnswer: () => { voted.add(p.id); playClip('sfx_typewriter.wav', 0.45); voteBoard(); },
    })));
    stopVoteClock();
    for (const [k, p] of voters.entries()) {
      const v = votes[k].get(p.id);
      const o = shown[v];
      if (o && !o.authors.includes(p.id)) o.votes.push(p.id);
    }
    ctx.show('all', { wait: 'The moment of truth… look at the TV!' });
    music(null);

    // ---------- reveal ----------
    const gains = new Map();
    const gain = (id, pts) => { add(id, pts); gains.set(id, (gains.get(id) || 0) + pts); };
    for (const id of knew) gains.set(id, KNOW_PTS * mult);
    const fooled = shown.filter((o) => !o.real && o.votes.length).sort((a, b) => a.votes.length - b.votes.length);
    const chipsOf = (ids) => h('div.cw-chips', ids.map((id) => {
      const p = ctx.player(id);
      return h('div.cw-chip.done', { style: { '--c': p?.color || '#888' } }, p?.name || '?');
    }));
    for (const o of fooled) {
      const card = h('div.cw-reveal', h('div.cw-revtext', `“${o.text}”`));
      ctx.el.replaceChildren(gazette(promptEl(), card));
      sfx('whoosh');
      await ctx.sleep(1300);
      card.append(h('p.cw-dim', `Fooled ${o.votes.length} reader${o.votes.length === 1 ? '' : 's'}:`), chipsOf(o.votes));
      await ctx.sleep(1600);
      card.classList.add('lie');
      playClip('sfx_stamp.wav', 0.95);
      const fooledEveryone = o.authors.length && o.votes.length >= Math.max(2, voters.length - o.authors.length);
      if (fooledEveryone) playClip('quip_fooled_all.wav', 0.9);
      else if (Math.random() < 0.45) playClip('quip_codswallop.wav', 0.85);
      if (o.authors.length) {
        const pts = Math.round((FOOL_PTS * mult * o.votes.length) / o.authors.length);
        for (const a of o.authors) gain(a, pts);
        card.append(h('div.cw-stamp', 'CODSWALLOP!'), h('div.cw-by', 'Fabricated by ',
          o.authors.map((a, n) => h('span.cw-ink-name', { style: { '--c': ctx.player(a)?.color } }, (n ? ' & ' : '') + (ctx.player(a)?.name || '?'))),
          h('b', `  +${pts}`)));
      } else {
        card.append(h('div.cw-stamp', 'CODSWALLOP!'), h('div.cw-by', 'Editorial Decoy'));
      }
      await ctx.sleep(3200);
    }
    // The truth last.
    const tcard = h('div.cw-reveal.real', h('p.cw-dim', 'The Verified Truth is…'), h('div.cw-revtext', `“${truth}”`));
    ctx.el.replaceChildren(gazette(promptEl(), tcard));
    playClip('sfx_drumroll.wav', 0.75);
    await ctx.sleep(1600);
    for (const id of real.votes) gain(id, TRUTH_PTS * mult);
    playClip('sfx_stamp.wav', 0.85);
    if (real.votes.length) playClip('sfx_chime.wav', 0.9);
    else playClip('quip_nobody.wav', 0.9);
    tcard.append(h('div.cw-stamp.true', 'VERIFIED TRUTH'),
      real.votes.length ? h('div', h('p.cw-dim', `Spotted by ${real.votes.length} · +${TRUTH_PTS * mult} each`), chipsOf(real.votes))
        : h('p.cw-dim', 'Nobody found it. Total codswallop all round!'));
    const ignored = shown.filter((o) => !o.real && !o.votes.length);
    if (ignored.length) tcard.append(h('p.cw-dim.cw-ignored', 'Unclaimed fibs: ', ignored.map((o) => `“${o.text}”`).join(' · ')));
    for (const [id, g] of gains) ctx.show(id, { title: `+${g} pts`, wait: 'Look at the front page!' });
    await ctx.sleep(5400);

    if (i === 2 || i === 4 || last) {
      music('party');
      await scoreboard(ctx, gazette, score, last ? 'Final Society Ledger' : 'Mid-Edition Standings', last ? 7500 : 5500);
    }
  }

  const best = Math.max(...score.values());
  const winners = ctx.players.filter((p) => score.get(p.id) === best).map((p) => p.name);
  sfx('win');
  ctx.show('all', { title: 'Presses Stopped!', wait: `${winners.join(' & ')} won!` });
  ctx.el.replaceChildren(gazette(
    h('div.cw-interlude',
      h('div.cw-kicker', 'FRONT PAGE CHAMPION'),
      h('div.cw-headline-big', `🏆 ${winners.join(' & ')}`),
      h('p.cw-dim', 'Crowned the most convincing storyteller in the room!'))));
  await ctx.sleep(7000);
}

// ---------- helpers ----------

function tidy(s) {
  s = String(s).replace(/\s+/g, ' ').trim().replace(/[.。]+$/, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const STOP = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'you', 'are', 'was', 'were',
  'its', 'his', 'her', 'their', 'who', 'what', 'when', 'into', 'onto', 'some', 'something', 'someone', 'very', 'like', 'being']);
export const norm = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(a|an|the|to) /, '');
const tokens = (s) => norm(s).split(' ').filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => w.replace(/(es|s)$/, ''));

export function tooClose(lie, prompt, truth) {
  const n = norm(lie);
  if (!n) return false;
  if (n === norm(truth)) return true;
  for (const k of prompt.key || []) {
    if (new RegExp(`(^|[^a-z0-9])${norm(k).replace(/ /g, '\\s')}(?![0-9])`).test(n)) return true;
  }
  const want = tokens(truth);
  if (!want.length) return false;
  const have = new Set(tokens(lie));
  const hit = want.filter((w) => have.has(w)).length;
  return want.length >= 5 ? hit / want.length >= 0.8 : hit === want.length;
}

function blanked(h, q) {
  const [a, b] = q.split('____');
  return b === undefined ? q : [a, h('span.cw-blank', '?'), b];
}

async function scoreboard(ctx, gazette, score, title, ms) {
  const { h } = ctx;
  const rows = ctx.players.map((p) => ({ p, s: score.get(p.id) || 0 })).sort((a, b) => b.s - a.s);
  const top = rows[0]?.s || 1;
  ctx.el.replaceChildren(gazette(
    h('div.cw-headline-sub', title),
    h('div.cw-scores', rows.map(({ p, s }) =>
      h('div.cw-srow', h('span.cw-sname', p.name),
        h('div.cw-sbar', h('div', { style: { width: `${Math.max(5, (s / top) * 100)}%`, background: p.color } })),
        h('span.cw-spts', s))))));
  ctx.show('all', { wait: 'Scores are on the TV!' });
  await ctx.sleep(ms);
}

function injectCss() {
  document.getElementById('codswallop-css')?.remove();
  const css = Object.assign(document.createElement('style'), { id: 'codswallop-css' });
  css.textContent = `
  .cw-gazette {
    width: 100%; height: 100%; box-sizing: border-box; padding: .9em 1.6em;
    background: radial-gradient(circle at 50% 20%, #f8f1e1 0%, #eadbc0 70%, #d8c39e 100%);
    color: #1f1710; font-family: Georgia, "Palatino Linotype", "Times New Roman", serif;
    border: 6px double #2b2016; border-radius: .6em;
    box-shadow: inset 0 0 60px rgba(43,32,22,.22), 0 10px 30px rgba(0,0,0,.45);
    display: flex; flex-direction: column; overflow: hidden;
  }
  .cw-masthead { border-bottom: 4px double #2b2016; padding-bottom: .45em; margin-bottom: .75em; text-align: center; }
  .cw-meta { display: flex; justify-content: space-between; align-items: center; font-size: .68em; font-weight: 800; letter-spacing: .14em; color: #5c4934; text-transform: uppercase; }
  .cw-paper-title { font-size: 2.05em; font-weight: 900; letter-spacing: .06em; line-height: 1.05; color: #19120b; margin: .08em 0; }
  .cw-tagline { justify-content: center; gap: 1.2em; border-top: 1px solid #5c4934; padding-top: .25em; }
  .cw-special-badge { background: #9e1f24; color: #fdf8ee; padding: .12em .7em; border-radius: 3px; animation: cw-pulse 1.2s ease-in-out infinite alternate; }
  @keyframes cw-pulse { from { transform: scale(1); } to { transform: scale(1.05); } }

  .cw-body { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .8em; text-align: center; }
  .cw-title, .cw-interlude, .cw-pick { display: flex; flex-direction: column; align-items: center; gap: .7em; max-width: 90%; }
  .cw-kicker { font-size: .85em; font-weight: 900; letter-spacing: .18em; color: #9e1f24; text-transform: uppercase; }
  .cw-headline-big { font-size: 2.45em; font-weight: 900; line-height: 1.08; color: #19120b; text-transform: uppercase; border-bottom: 3px solid #2b2016; padding-bottom: .15em; animation: cw-print .45s ease-out both; }
  .cw-headline-sub { font-size: 1.8em; font-weight: 900; text-transform: uppercase; letter-spacing: .06em; border-bottom: 2px solid #2b2016; padding-bottom: .15em; }
  .cw-rules { text-align: left; font-size: 1.12em; line-height: 1.65; margin: .3em 0 0; padding-left: 1.4em; max-width: 34em; }
  .cw-rules b { color: #9e1f24; }
  .cw-dim { color: #594734; font-style: italic; margin: 0; font-size: 1.02em; }
  .cw-ink-name { font-weight: 900; color: #19120b; border-bottom: 3px solid var(--c, #9e1f24); padding: 0 .15em; font-style: normal; }

  .cw-cats { display: flex; gap: .9em; flex-wrap: wrap; justify-content: center; }
  .cw-cat { background: #fdf8ee; border: 2px dashed #5a4630; border-radius: 8px; padding: .9em 1.2em;
    font-weight: 900; font-size: 1.15em; display: flex; flex-direction: column; gap: .25em; min-width: 8.5em;
    box-shadow: 4px 4px 0 rgba(31,23,16,.18); }
  .cw-caticon { font-size: 1.7em; }

  .cw-prompt { display: flex; flex-direction: column; align-items: center; gap: .35em; max-width: 92%; }
  .cw-catline { font-weight: 900; letter-spacing: .16em; text-transform: uppercase; color: #9e1f24; font-size: .82em; }
  .cw-word { font-style: italic; font-size: 3.3em; font-weight: 900; line-height: 1.05; color: #19120b; overflow-wrap: anywhere; animation: cw-print .45s ease-out both; }
  .cw-fact { font-size: 1.65em; font-weight: 700; line-height: 1.28; color: #19120b; animation: cw-print .45s ease-out both; }
  .cw-blank { display: inline-block; min-width: 2.6em; border-bottom: 4px solid #9e1f24; color: #9e1f24; margin: 0 .15em; }
  @keyframes cw-print { from { opacity: 0; transform: translateY(-10px) scale(.97); } to { opacity: 1; transform: none; } }

  .cw-opts { display: grid; grid-template-columns: 1fr 1fr; gap: .65em .9em; width: min(52em, 100%); }
  .cw-opts.many { font-size: .86em; }
  .cw-opt { background: #fdf8ee; color: #1f1710; border: 2px solid #4a3a28; border-radius: 6px; padding: .65em .9em; text-align: left;
    font-size: 1.05em; display: flex; gap: .65em; align-items: baseline; box-shadow: 4px 4px 0 rgba(31,23,16,.2);
    animation: cw-print .35s ease-out both; overflow-wrap: anywhere; }
  .cw-opt:nth-child(2) { animation-delay: .06s } .cw-opt:nth-child(3) { animation-delay: .12s }
  .cw-opt:nth-child(4) { animation-delay: .18s } .cw-opt:nth-child(5) { animation-delay: .24s }
  .cw-letter { font-weight: 900; color: #9e1f24; font-size: 1.15em; min-width: 1.1em; }

  .cw-reveal { background: #fdf8ee; color: #1f1710; border: 3px double #2b2016; border-radius: 8px;
    padding: 1.4em 2em; width: min(44em, 95%); position: relative; display: flex; flex-direction: column;
    align-items: center; gap: .55em; box-shadow: 6px 6px 0 rgba(31,23,16,.22); animation: cw-print .4s ease-out both; }
  .cw-reveal.real { border-color: #1f6f43; box-shadow: 6px 6px 0 rgba(31,111,67,.28), 0 0 36px rgba(212,172,13,.35); }
  .cw-revtext { font-size: 1.65em; font-weight: 700; line-height: 1.25; }
  .cw-by { font-weight: 800; font-size: 1.05em; color: #2b2016; }
  .cw-by b { color: #9e1f24; }
  .cw-stamp { position: absolute; top: .45em; right: .7em; font-family: "Arial Black", Impact, sans-serif; font-weight: 900; font-size: 1.25em;
    color: #9e1f24; border: 4px solid currentColor; border-radius: 6px; padding: .08em .45em; transform: rotate(8deg);
    animation: cw-stamp-slam .32s cubic-bezier(.2,1.6,.5,1) both; letter-spacing: .08em; background: rgba(253,248,238,.9); }
  .cw-stamp.true { color: #1f6f43; border-color: #1f6f43; transform: rotate(-6deg); }
  @keyframes cw-stamp-slam { from { transform: rotate(12deg) scale(2.6); opacity: 0; } }
  .cw-truth { font-size: 1.8em; font-weight: 900; color: #1f6f43; }
  .cw-ignored { font-size: .82em; max-width: 92%; }

  .cw-chips { display: flex; flex-wrap: wrap; gap: .45em; justify-content: center; }
  .cw-chip { background: rgba(253,248,238,.65); border: 2px dashed #8a755b; color: #6e5c47; border-radius: 5px;
    padding: .22em .65em; font-weight: 800; font-size: .82em; }
  .cw-chip.done { background: #fdf8ee; border: 2px solid var(--c, #2b2016); color: #19120b; box-shadow: 2px 2px 0 rgba(31,23,16,.2); }

  .cw-scores { width: min(38em, 96%); display: flex; flex-direction: column; gap: .55em; }
  .cw-srow { display: grid; grid-template-columns: 8em 1fr 4.5em; gap: .8em; align-items: center; font-weight: 800; text-align: left; }
  .cw-sname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cw-sbar { height: 1.2em; background: rgba(43,32,22,.14); border: 1px solid #5a4630; border-radius: 4px; overflow: hidden; }
  .cw-sbar div { height: 100%; transition: width .8s; }
  .cw-spts { text-align: right; font-variant-numeric: tabular-nums; color: #9e1f24; }
  `;
  document.head.append(css);
}
