// Blanktastic: a family-friendly fill-in-the-blank & Classic Apples card game.
// Each round one player is the Judge and reads a prompt (or green adjective).
// Everyone else plays the answer card(s) from their hand (or writes their own)
// that match best. The Judge picks a favourite without knowing who played what,
// and that player wins a star.
import { PROMPTS, ANSWERS, ADJECTIVES } from './cards.js';
import { fill, clean, STICKER } from './look.js';

const HAND = 7;
const BLANKS = 2;        // write-your-own cards per player per game
const SETUP_TIME = 15;   // seconds before auto-starting from intro
const PLAY_TIME = 60;    // seconds to pick a card
const JUDGE_TIME = 45;
const MAX_STAR_ROUNDS = 20;
const WRITE = '__write__';

export default async function (ctx) {
  const { h } = ctx;
  const link = await installStyle(ctx);
  ctx.el.classList.add('bt-stage');
  try {

  const hands = new Map();       // playerId -> [answer]
  const blanks = new Map();      // playerId -> write-your-own cards left
  const score = new Map();
  const add = (id) => score.set(id, (score.get(id) || 0) + 1);
  let answerDeck = ctx.shuffle(ANSWERS);
  let promptDeck = ctx.shuffle(PROMPTS);
  let adjDeck = ctx.shuffle(ADJECTIVES);
  const inPlay = () => new Set([...hands.values()].flat());
  const draw = () => {
    if (!answerDeck.length) {
      const held = inPlay();
      answerDeck = ctx.shuffle(ANSWERS.filter((a) => !held.has(a)));
    }
    return answerDeck.pop();
  };
  const deal = (id) => {
    const hand = hands.get(id) || [];
    while (hand.length < HAND) hand.push(draw());
    hands.set(id, hand);
    if (!blanks.has(id)) blanks.set(id, BLANKS);
    if (!score.has(id)) score.set(id, 0);
  };

  // Judges rotate in join order; late joiners slot in at the end.
  const order = [];
  const n0 = ctx.connected.length;
  const targetStars = n0 <= 4 ? 5 : 4;
  const fixedRounds = Math.min(12, n0 <= 4 ? n0 * 2 : n0 + 2);
  let turn = 0;
  const nextJudge = () => {
    for (const p of ctx.players) if (!order.includes(p.id)) order.push(p.id);
    for (let i = 0; i < order.length; i++) {
      const p = ctx.player(order[turn++ % order.length]);
      if (p?.connected) return p;
    }
    return null;
  };

  ctx.show('all', { title: 'Blanktastic', wait: 'Look at the big screen!' });
  const { mode, winMode } = await runSetup(ctx, { targetStars, fixedRounds });
  const maxRounds = winMode === 'stars' ? MAX_STAR_ROUNDS : fixedRounds;
  const roundTag = (round) => (winMode === 'stars'
    ? `Round ${round} · First to ${targetStars} ⭐`
    : `Round ${round} of ${fixedRounds}`);

  for (let round = 1; round <= maxRounds; round++) {
    if (ctx.connected.length < 3) return ctx.say('Not enough players', 'Blanktastic needs at least 3 people.', 5000);
    const judge = nextJudge();
    const players = ctx.connected.filter((p) => p.id !== judge.id);
    players.forEach((p) => deal(p.id));
    const isApples = mode === 'apples';
    let prompt = null, adj = null;
    if (isApples) {
      if (!adjDeck.length) adjDeck = ctx.shuffle(ADJECTIVES);
      adj = adjDeck.pop();
    } else {
      if (!promptDeck.length) promptDeck = ctx.shuffle(PROMPTS);
      prompt = promptDeck.pop();
    }
    const blankCount = isApples ? 1 : prompt.split('___').length - 1;
    const phonePrompt = isApples
      ? `Pick the card that is MOST "${adj.word}" (${adj.hints})`
      : prompt.replaceAll('___', '_____');
    const judgePrompt = isApples
      ? `MOST "${adj.word}" (${adj.hints})`
      : prompt.replaceAll('___', '_____');

    // --- the Judge reads the prompt ---
    ctx.music('party');
    ctx.sfx('whoosh');
    ctx.el.replaceChildren(h('div.bt-round',
      h('div.bt-tag', roundTag(round)),
      h('div.bt-judge', h('span', 'Judge'), h('strong', { style: { '--c': judge.color } }, judge.name)),
      roundCard(h, { prompt, adj })));
    ctx.show(judge, { title: 'You\'re the Judge!', text: judgePrompt,
      wait: isApples ? 'Read the adjective out loud, then wait for the cards.' : 'Read the prompt out loud, then wait for the cards.',
      buzz: true });
    ctx.show(players, { title: `${judge.name} is the Judge`, text: phonePrompt,
      wait: blankCount > 1 ? `Get ready to pick ${blankCount} cards…` : 'Get ready to pick a card…' });
    await ctx.sleep(4500);

    // --- everyone plays a card ---
    ctx.music('think');
    const played = new Map();     // playerId -> { texts, text, custom }
    const board = () => ctx.el.replaceChildren(h('div.bt-round',
      h('div.bt-judge.bt-small', h('span', 'Judge'), h('strong', { style: { '--c': judge.color } }, judge.name)),
      roundCard(h, { prompt, adj }),
      h('div.bt-chips', players.map((p) => h('div.bt-chip' + (played.has(p.id) ? '.in' : ''),
        { style: { '--c': p.color } }, (played.has(p.id) ? '🃏 ' : '… ') + p.name)))));
    board();
    const deadline = Date.now() + PLAY_TIME * 1000;
    const stop = ctx.clock(PLAY_TIME);
    const after = { title: 'Card played!', wait: 'Waiting for everyone else…' };
    await Promise.all(players.map(async (p) => {
      const left = () => (deadline - Date.now()) / 1000;
      const hand = hands.get(p.id);
      const spare = blanks.get(p.id);
      const { texts, chosenHand, customUsed } = await pickForPlayer(ctx, p, {
        hand, spare, blankCount, prompt, phonePrompt, isApples, left, after,
      });
      if (texts.length === blankCount) {
        for (const card of chosenHand) {
          const idx = hand.indexOf(card);
          if (idx !== -1) hand.splice(idx, 1);
        }
        if (customUsed > 0) blanks.set(p.id, spare - customUsed);
        played.set(p.id, { texts, text: texts.join(' / '), custom: customUsed > 0 });
        ctx.sfx('pop');
        board();
      }
    }));
    stop();

    const entries = ctx.shuffle([...played.entries()].map(([id, c]) => ({ id, ...c })));
    if (!entries.length) {
      ctx.show('all', { wait: 'Nobody played a card. Next round!' });
      await ctx.say('Nobody played a card!', 'On to the next round…', 3500);
      continue;
    }

    // --- read them all out ---
    ctx.music(null);
    ctx.show('all', { title: 'Cards are in!', wait: `${judge.name} is reading them out…` });
    ctx.show(judge, { title: 'Read each card out loud!', wait: 'They appear on the big screen one by one.' });
    const grid = h('div.bt-grid' + (entries.length > 5 ? '.bt-many' : ''));
    ctx.el.replaceChildren(h('div.bt-round', roundCard(h, { prompt, adj }, true), grid));
    for (const [i, e] of entries.entries()) {
      grid.append(answerCard(h, e, i));
      ctx.sfx('pop');
      await ctx.sleep(entries.length > 6 ? 1800 : 2600);
    }

    // --- the Judge picks ---
    ctx.music('tense');
    ctx.show(players, { title: 'Judging time', wait: `${judge.name} is picking a favourite…` });
    const verdict = await ctx.ask(judge, {
      title: 'Pick your favourite!', text: judgePrompt,
      choices: entries.map((e, i) => ({ label: `${i + 1}. ${e.text}`, value: i })),
      color: STICKER[0],
    }, { timeout: JUDGE_TIME, after: { title: 'Great pick!', wait: 'Look at the big screen!' } });
    ctx.music(null);
    let win = entries[verdict.get(judge.id)];
    let lucky = false;
    if (!win) { win = ctx.pick(entries); lucky = true; }
    add(win.id);
    const winner = ctx.player(win.id);

    // --- reveal ---
    ctx.sfx('win');
    grid.replaceChildren(...entries.map((e, i) => answerCard(h, e, i, {
      who: ctx.player(e.id), win: e === win })));
    const revealCard = isApples
      ? h('div.bt-big', h('span.bt-text', h('span.bt-fill.bt-apple-tag', adj.word), ' → ', h('span.bt-fill', win.text)))
      : h('div.bt-big', fill(h, prompt, win.texts));
    const revealText = isApples ? `${adj.word} → ${win.text}` : fillText(prompt, win.texts);
    ctx.el.replaceChildren(h('div.bt-round',
      h('div.bt-winner', h('span', lucky ? 'The Judge ran out of time, so luck picked…' : `${judge.name} picked…`),
        h('strong', { style: { '--c': winner?.color } }, `⭐ ${winner?.name ?? 'Someone'} ⭐`)),
      revealCard,
      grid));
    if (winner) ctx.show(winner, { title: '⭐ You won the round! ⭐', wait: 'Look at the big screen!', buzz: true });
    ctx.show(ctx.connected.filter((p) => p.id !== win.id),
      { title: `${winner?.name ?? 'Someone'} won the round`, text: revealText, wait: 'Next round soon…' });
    await ctx.sleep(7500);

    // Refill hands for everyone who played from their hand.
    players.forEach((p) => deal(p.id));
    if (winMode === 'stars' && Math.max(0, ...score.values()) >= targetStars) break;
    if (round % 3 === 0 && round < maxRounds) await scoreboard(ctx, score, `Stars after round ${round}`, 6000);
  }

  ctx.music('party');
  await scoreboard(ctx, score, 'Final stars', 7000);
  const best = Math.max(0, ...score.values());
  const winners = ctx.players.filter((p) => score.get(p.id) === best && best > 0).map((p) => p.name);
  const names = winners.length ? winners.join(' & ') : 'Everybody';
  ctx.show('all', { title: 'Game over!', wait: `${names} won. Back to the lobby soon…` });
  ctx.sfx('win');
  ctx.el.replaceChildren(h('div.bt-intro', logo(h),
    h('div.bt-winner', h('span', 'The most Blanktastic player is…'), h('strong', `🏆 ${names} 🏆`))));
  await ctx.sleep(8000);
  } finally {
    ctx.el.classList.remove('bt-stage');
    link?.remove();
  }
}

/** Interactive intro + quick setup on the TV with a 15s auto-start countdown. */
function runSetup(ctx, { targetStars, fixedRounds }) {
  const { h } = ctx;
  let mode = 'blanks';
  let winMode = 'rounds';

  const rule1 = rule(h, '🧑‍⚖️', '');
  const rule2 = rule(h, '🃏', '');
  const rule3 = rule(h, '✏️', 'Twice a game you can write your own card instead.');
  const rule4 = rule(h, '⭐', '');

  const btnBlanks = h('button.bt-opt', { type: 'button' }, 'Fill-in-the-Blank');
  const btnApples = h('button.bt-opt.bt-opt-apple', { type: 'button' }, 'Classic Apples');
  const btnRounds = h('button.bt-opt', { type: 'button' }, 'Fixed Rounds');
  const btnStars = h('button.bt-opt.bt-opt-stars', { type: 'button' }, `First to ${targetStars} Stars`);

  const sync = () => {
    btnBlanks.classList.toggle('on', mode === 'blanks');
    btnApples.classList.toggle('on', mode === 'apples');
    btnRounds.classList.toggle('on', winMode === 'rounds');
    btnStars.classList.toggle('on', winMode === 'stars');
    btnBlanks.setAttribute('aria-pressed', String(mode === 'blanks'));
    btnApples.setAttribute('aria-pressed', String(mode === 'apples'));
    btnRounds.setAttribute('aria-pressed', String(winMode === 'rounds'));
    btnStars.setAttribute('aria-pressed', String(winMode === 'stars'));
    rule1.lastChild.textContent = mode === 'apples'
      ? 'Each round, one player is the Judge and draws a green adjective card.'
      : 'Each round, one player is the Judge and reads a prompt with blanks.';
    rule2.lastChild.textContent = mode === 'apples'
      ? 'Everyone else plays the card from their hand that fits the adjective best.'
      : 'Everyone else picks the card from their hand that fills it best.';
    rule4.lastChild.textContent = winMode === 'stars'
      ? `The Judge picks a favourite. First to ${targetStars} stars wins!`
      : `The Judge picks a favourite. Most stars after ${fixedRounds} rounds wins!`;
  };
  btnBlanks.onclick = () => { mode = 'blanks'; ctx.sfx('pop'); sync(); };
  btnApples.onclick = () => { mode = 'apples'; ctx.sfx('pop'); sync(); };
  btnRounds.onclick = () => { winMode = 'rounds'; ctx.sfx('pop'); sync(); };
  btnStars.onclick = () => { winMode = 'stars'; ctx.sfx('pop'); sync(); };
  sync();

  return new Promise((resolve) => {
    let sec = SETUP_TIME;
    let done = false;
    let iv, to;
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(iv);
      clearTimeout(to);
      resolve({ mode, winMode });
    };
    const countdown = h('span.bt-countdown', `Starting in ${sec}s…`);
    const startBtn = h('button.bt-start', {
      type: 'button',
      onclick: () => { ctx.sfx('start'); finish(); },
    }, 'Start game');

    ctx.el.replaceChildren(h('div.bt-intro',
      logo(h),
      h('div.bt-rules', rule1, rule2, rule3, rule4),
      h('div.bt-setup',
        h('div.bt-setup-rows',
          h('div.bt-setup-group', h('span.bt-setup-lbl', 'Mode'), btnBlanks, btnApples),
          h('div.bt-setup-group', h('span.bt-setup-lbl', 'Win Goal'), btnRounds, btnStars)),
        h('div.bt-setup-go', startBtn, countdown))));
    ctx.sfx('whoosh');

    iv = ctx.setInterval(() => {
      sec = Math.max(0, sec - 1);
      countdown.textContent = sec > 0 ? `Starting in ${sec}s…` : 'Starting…';
    }, 1000);
    to = ctx.setTimeout(() => { ctx.sfx('start'); finish(); }, SETUP_TIME * 1000);
  });
}

/** Collect 1..blankCount picks for a single player without committing until complete. */
async function pickForPlayer(ctx, p, { hand, spare, blankCount, prompt, phonePrompt, isApples, left, after }) {
  const chosenHand = [];
  const texts = [];
  let customUsed = 0;

  for (let bIdx = 0; bIdx < blankCount; bIdx++) {
    if (left() <= 0.2) break;
    const remaining = hand.filter((c) => !chosenHand.includes(c));
    const spareLeft = spare - customUsed;
    const askTitle = blankCount > 1 ? `Pick card ${bIdx + 1} of ${blankCount}` : 'Pick a card';
    const askText = isApples ? phonePrompt : fillText(prompt, texts);
    const askAfter = bIdx < blankCount - 1
      ? { title: `Blank ${bIdx + 1} picked`, wait: 'Next blank coming up…' }
      : after;
    const choices = remaining.map((c) => ({ label: c, value: c }));
    if (spareLeft > 0) choices.push({ label: `✏️ Write my own (${spareLeft} left)`, value: WRITE });

    const got = await ctx.ask(p, { title: askTitle, text: askText, choices }, { timeout: left(), clock: false, after: askAfter });
    let pick = got.get(p.id);

    if (pick === WRITE && left() > 5) {
      const wrote = await ctx.ask(p, {
        title: blankCount > 1 ? `Write card ${bIdx + 1} of ${blankCount}` : 'Write your own card',
        text: askText,
        input: { placeholder: 'Something funny (and kind!)', max: 60, submit: 'Play it' },
      }, { timeout: left(), clock: false, after: askAfter });
      const text = clean(wrote.get(p.id) || '');
      if (text) {
        customUsed++;
        texts.push(text);
        continue;
      }
    }
    if (pick === WRITE && left() > 1) {
      const fallback = await ctx.ask(p, {
        title: askTitle, text: askText,
        choices: remaining.map((c) => ({ label: c, value: c })),
      }, { timeout: left(), clock: false, after: askAfter });
      pick = fallback.get(p.id);
    }

    if (pick && pick !== WRITE && remaining.includes(pick)) {
      chosenHand.push(pick);
      texts.push(pick);
    } else {
      break;
    }
  }
  return { texts, chosenHand, customUsed };
}

function logo(h) {
  return h('div.bt-logo', [...'Blanktastic'].map((ch, i) =>
    h('span', { style: { '--c': STICKER[i % STICKER.length], animationDelay: `${i * 60}ms` } }, ch)));
}

function rule(h, icon, text) {
  return h('div.bt-rule', h('span.bt-ico', icon), h('span', text));
}

function roundCard(h, { prompt, adj }, small) {
  if (adj) {
    return h('div.bt-prompt.bt-apple' + (small ? '.bt-small' : ''),
      h('div.bt-adj', adj.word),
      h('div.bt-hints', adj.hints));
  }
  return h('div.bt-prompt' + (small ? '.bt-small' : ''), fill(h, prompt, null));
}

function answerCard(h, e, i, opts = {}) {
  const c = STICKER[i % STICKER.length];
  const tilt = ((i * 37) % 7) - 3;
  return h('div.bt-card' + (opts.win ? '.win' : '') + (opts.who && !opts.win ? '.dim' : ''),
    { style: { '--c': c, '--tilt': `${tilt}deg` } },
    h('span.bt-num', String(i + 1)),
    h('div.bt-ans', e.text),
    e.custom ? h('div.bt-custom', '✏️ written') : null,
    opts.who ? h('div.bt-by', h('span.pname', { style: { '--pc': opts.who.color } }, opts.who.name)) : null);
}

function fillText(prompt, answer) {
  const answers = Array.isArray(answer) ? answer : answer == null ? [] : [answer];
  let idx = 0;
  return prompt.replaceAll('___', () => {
    const ans = answers[idx++];
    return ans == null ? '_____' : String(ans).toUpperCase();
  });
}

async function scoreboard(ctx, score, title, ms) {
  const { h } = ctx;
  const rows = ctx.players.map((p) => ({ p, s: score.get(p.id) || 0 })).sort((a, b) => b.s - a.s);
  ctx.show('all', { title, wait: 'Look at the big screen!' });
  ctx.sfx('whoosh');
  ctx.el.replaceChildren(h('div.bt-round', h('h1.bt-h', title), h('div.bt-scores', rows.map(({ p, s }, i) =>
    h('div.bt-srow', { style: { '--c': STICKER[i % STICKER.length], animationDelay: `${i * 90}ms` } },
      h('span.bt-sname', h('span.pname', { style: { '--pc': p.color } }, p.name)),
      h('span.bt-stars', s ? '⭐'.repeat(Math.min(s, 10)) : '·'),
      h('span.bt-spts', s))))));
  await ctx.sleep(ms);
}

function installStyle(ctx) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const id = 'blanktastic-style';
  document.getElementById(id)?.remove();
  return new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), {
      id,
      rel: 'stylesheet',
      href: ctx.asset('style.css'),
    });
    link.addEventListener('load', () => resolve(link), { once: true });
    link.addEventListener('error', () => resolve(link), { once: true });
    document.head.append(link);
    setTimeout(() => resolve(link), 1500);
  });
}
