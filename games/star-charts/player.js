// Star Charts phone screen: the sky grid. Astronomers see the secret star map
// and give clues here; everyone else taps words to vote on what to chart.
// Any other view (rematch vote, waiting screens) uses the standard renderer.
import { art, TEAMS } from './shared.js';

export default function (ctx) {
  const { h } = ctx;
  document.getElementById('star-charts-css')?.remove();
  document.head.append(h('link#star-charts-css', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  ctx.el.classList.add('sc-phone');
  let draft = { word: '', n: null };   // keep a half-typed clue across redraws

  ctx.on('view', (view) => {
    if (!view?.sc) return ctx.renderView(view);
    draw(view.sc);
  });

  function draw(s) {
    const mine = TEAMS[s.team];
    const nav = s.role === 'nav';
    const head = h('div.scp-head', { style: { '--tc': mine.color } },
      h('span.scp-emb', art(h, s.team)),
      h('div', h('b', mine.name), h('span', nav ? ' · 🔭 astronomer' : '')),
      h('div.scp-score',
        h('span.scp-s', { style: { color: TEAMS.sun.color } }, `☀ ${s.left.sun}`),
        h('span.scp-s', { style: { color: TEAMS.moon.color } }, `☾ ${s.left.moon}`)));

    let status;
    if (s.phase === 'over') {
      status = h('div.scp-status', { style: { '--tc': TEAMS[s.winner].color } },
        h('b', s.winner === s.team ? 'Your team wins! 🎉' : `${TEAMS[s.winner].name} wins`), h('span', s.reason));
    } else if (s.phase === 'clue') {
      status = h('div.scp-status', { style: { '--tc': TEAMS[s.turn].color } },
        s.giveClue ? h('b', 'Your turn: give a clue') : h('span', `🔭 ${s.navName} (${s.turnName}) is thinking of a clue…`));
    } else {
      status = h('div.scp-status', { style: { '--tc': TEAMS[s.turn].color } },
        h('b.scp-clue', `${s.clue.word} · ${s.clue.n === 99 ? '∞' : s.clue.n}`),
        h('span', s.canPick ? `Tap a word to vote. ${s.need} vote${s.need === 1 ? '' : 's'} charts it.`
          : s.turn === s.team ? 'Your team is guessing. Keep a straight face!' : `${s.turnName} is guessing.`));
    }

    const grid = h('div.scp-grid', s.words.map((w, i) => {
      const open = s.open[i];
      const hidden = s.key?.[i];
      const cls = 'button.scp-cell' + (open ? `.open.k-${open}` : hidden ? `.key.k-${hidden}` : '') +
        (s.myVote === i ? '.mine' : '');
      return h(cls, {
        disabled: !s.canPick || !!open,
        onclick: () => ctx.send({ pick: i }),
      }, h('span', w), s.votes[i].length ? h('i', s.votes[i].length) : null);
    }));

    const parts = [head, status, grid];
    if (nav && s.phase !== 'over') parts.push(h('p.scp-legend',
      h('span.k-sun', 'Sun'), h('span.k-moon', 'Moon'), h('span.k-dust', 'Dust'), h('span.k-hole', 'Black hole')));
    if (s.giveClue) parts.push(clueForm(s));
    if (s.canPick || (s.phase === 'guess' && s.turn === s.team && !nav)) {
      parts.push(h('button.ghost.scp-stop' + (s.myVote === 'stop' ? '.mine' : ''), {
        disabled: !s.canStop, onclick: () => ctx.send({ pick: 'stop' }),
      }, s.canStop ? `Stop guessing${s.stopVotes ? ` (${s.stopVotes}/${s.need})` : ''}` : 'Make at least one guess first'));
    }
    if (s.phase !== 'over' && s.giveClue === false && nav && s.phase === 'guess' && s.turn === s.team) {
      parts.push(h('p.scp-tip', 'No hints or faces! Your team is choosing.'));
    }
    ctx.el.replaceChildren(h('div.scp', { style: { '--tc': mine.color } }, parts));
  }

  function clueForm(s) {
    const field = h('input.scp-word', {
      placeholder: 'One-word clue', maxLength: 24, autocomplete: 'off', autocapitalize: 'characters',
      spellcheck: false, value: draft.word, enterKeyHint: 'done',
      oninput: (e) => { draft.word = e.target.value.replace(/\s/g, ''); e.target.value = draft.word; check(); },
    });
    const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 99];
    const btns = h('div.scp-nums', nums.map((n) => h('button.scp-num' + (draft.n === n ? '.on' : ''), {
      type: 'button',
      onclick: (e) => {
        draft.n = n;
        btns.querySelectorAll('.on').forEach((b) => b.classList.remove('on'));
        e.currentTarget.classList.add('on'); check();
      },
    }, n === 99 ? '∞' : String(n))));
    const send = h('button.big', { type: 'submit' }, 'Send clue');
    const check = () => (send.disabled = !draft.word || draft.n == null);
    check();
    
    return h('form.scp-form', {
      onsubmit: (e) => { e.preventDefault(); if (!send.disabled) ctx.send({ clue: { word: draft.word, n: draft.n } }); },
    }, s.err && h('p.err', s.err), field,
      h('p.scp-sub', 'How many words does it point to?'), btns, send);
  }

  // Forget the draft once the clue is accepted (phase moves on).
  ctx.on('view', (view) => { if (view?.sc && !view.sc.giveClue) draft = { word: '', n: null }; });
}
