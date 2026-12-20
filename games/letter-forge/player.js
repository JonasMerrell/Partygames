// Letter Forge phone screen: persistent word input + tap-to-build tiles + shuffle.
// Keeps mobile keyboard focus across submissions and updates feedback in-place.
export default function (ctx) {
  const { h } = ctx;
  if (!document.getElementById('letter-forge-style')) {
    document.head.append(h('link#letter-forge-style', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('lf-phone');
  document.body.style.setProperty('--accent', '#f59e0b');

  let state = null;

  ctx.on('view', (view) => {
    queueMicrotask(() => { if (!view?.color) document.body.style.setProperty('--accent', '#f59e0b'); });
    if (view?.forge) {
      if (state && state.round === view.forge.round) return;
      mountForge(view.forge);
    } else {
      state = null;
      ctx.renderView(view);
    }
  });

  ctx.on('message', (msg) => {
    if (!state || msg?.kind !== 'forge-result' || msg.round !== state.round) return;
    state.streak = msg.ok ? state.streak + 1 : 0;
    state.wrapEl.dataset.heat = String(Math.min(3, state.streak));
    state.noteEl.textContent = msg.note || '';
    state.noteEl.className = 'lfp-note ' + (msg.ok ? 'ok' : 'err');
    if (navigator.vibrate) navigator.vibrate(msg.ok ? 12 : [20, 30, 20]);
    if (Array.isArray(msg.recent)) {
      state.wordsEl.replaceChildren(
        msg.count
          ? h('div.lfp-count', `Your words (${msg.count}):`)
          : '',
        ...msg.recent.slice().reverse().map((w) => h('span.lfp-word', w.toUpperCase())),
      );
    }
  });

  function mountForge(f) {
    const rack = f.rack.map((c, idx) => ({ c, id: idx }));
    let order = rack.map((_, i) => i);

    const input = h('input.lfp-input', {
      type: 'text',
      placeholder: 'Type or tap tiles…',
      maxlength: 9,
      autocapitalize: 'none',
      autocomplete: 'off',
      autocorrect: 'off',
      spellcheck: false,
      enterkeyhint: 'send',
    });

    const noteEl = h('div.lfp-note', 'Type a word or tap tiles. Each tile once per word.');
    const tilesEl = h('div.lfp-tiles');
    const wordsEl = h('div.lfp-words');

    const syncUsed = () => {
      const counts = {};
      for (const ch of input.value.toLowerCase().replace(/[^a-z]/g, '')) {
        counts[ch] = (counts[ch] || 0) + 1;
      }
      for (const btn of tilesEl.children) {
        const ch = btn.dataset.ch;
        if (counts[ch] > 0) {
          counts[ch]--;
          btn.classList.add('used');
        } else {
          btn.classList.remove('used');
        }
      }
    };

    const renderTiles = () => {
      tilesEl.replaceChildren(...order.map((idx) => {
        const { c } = rack[idx];
        return h('button.lfp-tile', {
          type: 'button',
          'data-ch': c,
          onpointerdown: (e) => e.preventDefault(),
          onclick: () => {
            if (input.value.length >= 9) return;
            input.value += c.toUpperCase();
            if (navigator.vibrate) navigator.vibrate(8);
            syncUsed();
          },
        }, c.toUpperCase(), h('sub', f.values[c]));
      }));
      syncUsed();
    };

    const submitWord = (e) => {
      e?.preventDefault();
      const word = input.value.trim();
      if (!word) return;
      ctx.send({ kind: 'forge', round: f.round, word });
      input.value = '';
      syncUsed();
      if (document.activeElement === input) input.focus();
    };

    input.addEventListener('input', syncUsed);

    const form = h('form.lfp-form', { onsubmit: submitWord },
      input,
      h('button.big.lfp-go', {
        type: 'submit',
        onpointerdown: (e) => e.preventDefault(),
      }, 'Forge'),
    );

    const controls = h('div.lfp-ctrl',
      h('button.lfp-btn', {
        type: 'button',
        onpointerdown: (e) => e.preventDefault(),
        onclick: () => {
          for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
          }
          renderTiles();
        },
      }, 'Shuffle'),
      h('button.lfp-btn', {
        type: 'button',
        onpointerdown: (e) => e.preventDefault(),
        onclick: () => {
          input.value = input.value.slice(0, -1);
          syncUsed();
        },
      }, '⌫'),
      h('button.lfp-btn', {
        type: 'button',
        onpointerdown: (e) => e.preventDefault(),
        onclick: () => {
          input.value = '';
          syncUsed();
        },
      }, 'Clear'),
    );

    const wrapEl = h('div.view.lfp-wrap',
      h('h2', `Round ${f.round} of ${f.rounds}`),
      tilesEl,
      controls,
      form,
      noteEl,
      wordsEl,
    );
    state = { round: f.round, streak: 0, wrapEl, noteEl, wordsEl };
    ctx.el.replaceChildren(wrapEl);
    renderTiles();
  }
}
