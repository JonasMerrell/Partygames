// Hard Sell: one player is the customer and picks who they are. Everyone else
// glues two word cards from their hand into a product, pitches it out loud,
// and the customer buys one. The other sellers also vote a crowd favourite.
import { WORDS } from './words.js';
import { PERSONAS } from './personas.js';

const HAND = 6;
const PERSONA_TIME = 20;
const BUILD_TIME = 75;     // pick two words and (optionally) name it
const CHOOSE_TIME = 45;
const SALE_POINTS = 3;
const CROWD_POINTS = 1;

export default async function (ctx) {
  const { h } = ctx;
  const link = await installStyle(ctx);
  ctx.el.classList.add('hs-stage');
  try {
  const sfx = (n) => { try { ctx.sfx?.(n); } catch {} };
  const music = (m) => { try { ctx.music?.(m); } catch {} };
  const score = new Map(ctx.players.map((p) => [p.id, 0]));
  const sales = new Map(ctx.players.map((p) => [p.id, []]));   // persona cards won
  const hands = new Map();
  let pile = ctx.shuffle(WORDS);
  let personaDeck = ctx.shuffle(PERSONAS);

  const draw = () => {
    if (!pile.length) {
      const held = new Set([...hands.values()].flat());
      pile = ctx.shuffle(WORDS.filter((w) => !held.has(w)));
    }
    return pile.pop();
  };
  const fill = (id) => {
    const hand = hands.get(id) || [];
    while (hand.length < HAND) hand.push(draw());
    hands.set(id, hand);
  };
  const drawPersonas = () => {
    if (personaDeck.length < 3) personaDeck = ctx.shuffle(PERSONAS);
    return [personaDeck.pop(), personaDeck.pop(), personaDeck.pop()];
  };

  const start = ctx.connected;
  if (start.length < 3) return ctx.say('Not enough players', 'Hard Sell needs at least 3 people.', 5000);
  const order = ctx.shuffle(start);
  const rounds = order.length <= 4 ? order.length * 2 : Math.min(order.length, 6);
  const pitchTime = order.length > 6 ? 30 : 45;

  ctx.show('all', { title: 'Hard Sell', wait: 'Look at the TV!' });
  ctx.el.replaceChildren(h('div.hs-intro',
    h('img.hs-logo', { src: ctx.asset('logo.svg'), alt: 'Hard Sell' }),
    h('ol.hs-rules',
      h('li', 'Each round one of you is the ', h('b', 'customer'), ' and picks who they are.'),
      h('li', 'Everyone else glues ', h('b', 'two word cards'), ' into a product for them.'),
      h('li', 'Take turns ', h('b', 'pitching it out loud'), '. Sell it like your life depends on it.'),
      h('li', 'The customer buys one: ', h('b', `+${SALE_POINTS}`), '. The other sellers vote a crowd favourite: ', h('b', `+${CROWD_POINTS}`), '.'))));
  await ctx.sleep(9000);

  for (let r = 0; r < rounds; r++) {
    let customer = order[r % order.length];
    if (!ctx.player(customer.id)?.connected) {
      const passUsed = order.slice(0, r % order.length);
      customer = ctx.connected.find((p) => !passUsed.includes(p)) || ctx.pick(ctx.connected);
    }
    if (!customer) break;
    const sellers = ctx.connected.filter((p) => p.id !== customer.id);
    if (sellers.length < 2) return ctx.say('Not enough players', 'Too many people left. Back to the lobby.', 5000);
    sellers.forEach((p) => fill(p.id));

    // --- the customer picks who they are ---
    await ctx.say(`Round ${r + 1} of ${rounds}`, `${customer.name} is the customer`, 2500);
    const options = drawPersonas();
    ctx.el.replaceChildren(h('div.hs-wait',
      h('div.hs-who', { style: { '--c': customer.color } }, customer.name),
      h('p.sub', 'is deciding who they are today…'),
      h('div.hs-deck', [0, 1, 2].map(() => h('div.hs-persona.back', h('span', '?'))))));
    ctx.show(sellers, { title: 'Get ready', wait: `${customer.name} is picking a customer card…` });
    const chosen = await ctx.ask(customer, {
      title: 'You are the customer!',
      text: 'Pick who you are this round. Then listen to the pitches and buy the best one.',
      color: '#ffb23e', buzz: true,
      choices: options.map((p, i) => ({ label: `${p.e} ${p.name}, ${p.who}`, value: i })),
    }, { timeout: PERSONA_TIME, after: { wait: 'Great. The sellers are building products for you…' } });
    const persona = options[chosen.get(customer.id) ?? Math.floor(Math.random() * 3)];

    ctx.el.replaceChildren(h('div.hs-reveal',
      h('p.sub', `${customer.name} is…`),
      personaCard(h, persona, customer, 'big')));
    sfx('ding');
    await ctx.sleep(3500);

    // --- sellers build products ---
    const products = new Map();     // seller id -> { words, name }
    const done = new Set();
    const board = () => ctx.el.replaceChildren(h('div.hs-build',
      personaCard(h, persona, customer),
      h('div.hs-buildside',
        h('h1', 'Build a product!'),
        h('p.sub', 'Pick two word cards on your phone.'),
        h('div.chips', sellers.map((p) => h('div.chip' + (done.has(p.id) ? '' : '.away'),
          { style: { '--c': p.color } }, (done.has(p.id) ? '✓ ' : '') + p.name))))));
    board();
    ctx.show(customer, { title: `${persona.e} ${persona.name}`, text: persona.who, wait: 'The sellers are building products for you. Get into character!' });
    const deadline = Date.now() + BUILD_TIME * 1000;
    const left = () => (deadline - Date.now()) / 1000;
    music('think');
    const stopClock = ctx.clock(BUILD_TIME);
    await Promise.all(sellers.map(async (p) => {
      const hand = hands.get(p.id);
      const forWho = `For: ${persona.e} ${persona.name}, ${persona.who}`;
      const got = await ctx.ask(p, {
        title: 'Pick two cards', text: forWho, buzz: true,
        choices: hand.map((w) => ({ label: w, value: w })),
        multi: { min: 2, max: 2, submit: 'Glue them together' },
      }, { timeout: left(), clock: false, after: { wait: 'Glued!' } });
      let words = got.get(p.id);
      if (!Array.isArray(words) || words.length !== 2) words = ctx.shuffle(hand).slice(0, 2);
      const product = { words, name: '' };
      products.set(p.id, product);
      if (left() > 3) {
        const want = await ctx.ask(p, {
          title: `${words[0]} + ${words[1]}`, text: 'Want to give it a catchy name?',
          choices: [{ label: '✏️ Name it', value: 'name' }, { label: '🚀 No, ship it as is', value: 'skip' }],
        }, { timeout: left(), clock: false, after: { wait: '…' } });
        if (want.get(p.id) === 'name' && left() > 2) {
          const named = await ctx.ask(p, {
            title: `${words[0]} + ${words[1]}`, text: 'Name your product',
            input: { placeholder: 'e.g. The Snooze-o-Matic 3000', max: 40, submit: 'Done' },
          }, { timeout: left(), clock: false, after: { wait: 'Nice. Get your pitch ready!' } });
          if (named.has(p.id)) product.name = String(named.get(p.id)).slice(0, 40);
        }
      }
      ctx.show(p, { title: product.name || `${words[0]} + ${words[1]}`, wait: 'Get your pitch ready. You\'ll be called up on the TV.' });
      done.add(p.id);
      sfx('pop');
      board();
    }));
    stopClock();
    for (const [id, { words }] of products) hands.set(id, hands.get(id).filter((w) => !words.includes(w)));

    // --- pitches ---
    const pitchers = ctx.shuffle(sellers.filter((p) => products.has(p.id)));
    music(null);
    await ctx.say('Pitch time!', `Sell it to the ${persona.name.toLowerCase()}.`, 2500);
    for (const [i, p] of pitchers.entries()) {
      if (!ctx.player(p.id)?.connected) continue;
      const prod = products.get(p.id);
      ctx.el.replaceChildren(h('div.hs-pitch',
        h('div.hs-pitchtop',
          h('span.sub', `Pitch ${i + 1} of ${pitchers.length} · for `),
          h('b', `${persona.e} ${persona.name}`)),
        productCard(h, prod, p, 'big'),
        h('p.hs-mic', '🎤 ', h('b', { style: { color: p.color } }, p.name), ', you\'re on!')));
      sfx('start');
      const others = ctx.connected.filter((q) => q.id !== p.id);
      ctx.show(others, { title: `${p.name} is pitching`, wait: 'Listen up…' });
      ctx.show(customer, { title: `${p.name} is pitching`, text: `${prod.words[0]} + ${prod.words[1]}`, wait: 'Listen, ask questions, haggle. You choose at the end.' });
      await ctx.ask(p, {
        title: 'You\'re on!', text: `Pitch ${prod.name || `your ${prod.words[0]} + ${prod.words[1]}`} out loud.`,
        color: p.color, buzz: true,
        choices: [{ label: '✅ Done pitching', value: 1 }],
      }, { timeout: pitchTime, after: { wait: 'Nice pitch!' } });
    }

    // --- the customer buys, the other sellers vote a crowd favourite ---
    const live = pitchers.filter((p) => ctx.player(p.id)?.connected);
    const label = (p) => `${products.get(p.id).name || `${products.get(p.id).words.join(' + ')}`} (${p.name})`;
    ctx.el.replaceChildren(h('div.hs-choose',
      h('div.hs-choosetop', personaCard(h, persona, customer, 'small'),
        h('h1', `${customer.name}, what are you buying?`)),
      h('div.hs-grid', live.map((p) => productCard(h, products.get(p.id), p)))));
    const crowdVoters = live.length >= 3 ? live : [];
    const crowdVotes = new Map();
    const crowdPromise = Promise.all(crowdVoters.map((p) => ctx.ask(p, {
      title: 'Crowd favourite', text: 'Which other pitch did you love most?',
      choices: live.filter((q) => q.id !== p.id).map((q) => ({ label: label(q), value: q.id })),
    }, {
      timeout: CHOOSE_TIME, clock: false, after: { wait: 'Vote in. Waiting for the customer…' },
      onAnswer: (pl, val) => crowdVotes.set(pl.id, val),
    })));
    const buy = await ctx.ask(customer, {
      title: 'Which one are you buying?', color: '#ffb23e', buzz: true,
      choices: live.map((p) => ({ label: label(p), value: p.id })),
    }, { timeout: CHOOSE_TIME, after: { wait: 'Sold! Look at the TV.' } });
    if (crowdVoters.length) await Promise.race([crowdPromise, ctx.sleep(5000)]);
    const winnerId = buy.get(customer.id) ?? ctx.pick(live)?.id;
    const tally = new Map();
    for (const v of crowdVotes.values()) tally.set(v, (tally.get(v) || 0) + 1);
    const top = Math.max(0, ...tally.values());
    const favs = top ? [...tally].filter(([, n]) => n === top).map(([id]) => id) : [];

    if (winnerId) {
      score.set(winnerId, (score.get(winnerId) || 0) + SALE_POINTS);
      sales.get(winnerId)?.push(persona);
    }
    for (const id of favs) score.set(id, (score.get(id) || 0) + CROWD_POINTS);

    // --- reveal ---
    const winner = ctx.player(winnerId);
    ctx.show('all', { wait: 'Look at the TV!' });
    if (winner) {
      ctx.el.replaceChildren(h('div.hs-sold',
        h('div.hs-soldcard', productCard(h, products.get(winnerId), winner, 'big'), h('div.hs-stamp', 'SOLD!')),
        h('h1', h('span', { style: { color: winner.color } }, winner.name), ` made the sale! +${SALE_POINTS}`),
        favs.length ? h('p.hs-fav', '⭐ Crowd favourite: ', favs.map((id) => ctx.player(id)?.name).join(' & '), ` +${CROWD_POINTS}`) : null));
      sfx('win');
      music('party');
      ctx.show(winner, { title: 'SOLD! 🎉', text: `You sold to the ${persona.name.toLowerCase()}. +${SALE_POINTS}`, color: winner.color, buzz: true });
      await ctx.sleep(6500);
    }

    await scoreboard(ctx, score, sales, r === rounds - 1 ? 'Final sales figures' : 'Sales figures', r === rounds - 1 ? 7000 : 5000);
  }

  const best = Math.max(...score.values());
  const winners = ctx.players.filter((p) => score.get(p.id) === best).map((p) => p.name);
  ctx.show('all', { title: 'Game over!', wait: `${winners.join(' & ')} won. Back to the lobby soon…` });
  await ctx.say(`🏆 ${winners.join(' & ')}`, best ? 'Salesperson of the year!' : 'Nobody sold a thing. Impressive.', 8000);
  } finally {
    ctx.el.classList.remove('hs-stage');
    link?.remove();
  }
}

function personaCard(h, p, customer, size = '') {
  return h('div.hs-persona' + (size ? '.' + size : ''),
    h('div.hs-pe', p.e),
    h('div.hs-pname', p.name),
    h('div.hs-pwho', p.who),
    customer && h('div.hs-pby', { style: { color: customer.color } }, customer.name));
}

function productCard(h, prod, seller, size = '') {
  const [a, b] = prod.words;
  return h('div.hs-product' + (size ? '.' + size : ''), { style: { '--c': seller.color } },
    h('div.hs-words', h('div.hs-word.l', a), h('span.hs-plus', '+'), h('div.hs-word.r', b)),
    prod.name && h('div.hs-name', `“${prod.name}”`),
    h('div.hs-seller', seller.name));
}

async function scoreboard(ctx, score, sales, title, ms) {
  const { h } = ctx;
  const rows = ctx.players.map((p) => ({ p, s: score.get(p.id) || 0 })).sort((a, b) => b.s - a.s);
  const top = rows[0]?.s || 1;
  ctx.el.replaceChildren(h('h1', title), h('div.hs-scores', rows.map(({ p, s }) =>
    h('div.hs-srow', h('span.hs-sname', p.name),
      h('div.hs-sbar', h('div', { style: { width: `${Math.max(4, (s / top) * 100)}%`, background: p.color } })),
      h('span.hs-sales', (sales.get(p.id) || []).map((x) => x.e).join('')),
      h('span.hs-spts', s)))));
  await ctx.sleep(ms);
}

function installStyle(ctx) {
  if (typeof document === 'undefined') return Promise.resolve(null);
  const id = 'hard-sell-style';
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
