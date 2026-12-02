// Letter Forge phone screen: persistent word input + tap-to-build tiles + shuffle.
// Keeps mobile keyboard focus across submissions and updates feedback in-place.
export default function (ctx) {
  const { h } = ctx;
  injectCss();
  document.body.style.setProperty('--accent', '#ff9a3d');

  let state = null;

  ctx.on('view', (view) => {
    queueMicrotask(() => { if (!view?.color) document.body.style.setProperty('--accent', '#ff9a3d'); });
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

    state = { round: f.round, noteEl, wordsEl };
    ctx.el.replaceChildren(h('div.view.lfp-wrap',
      h('h2', `Round ${f.round} of ${f.rounds}`),
      tilesEl,
      controls,
      form,
      noteEl,
      wordsEl,
    ));
    renderTiles();
  }

  function injectCss() {
    document.getElementById('letter-forge-phone-css')?.remove();
    const css = Object.assign(document.createElement('style'), { id: 'letter-forge-phone-css' });
    css.textContent = `
      .lfp-wrap { gap: 10px; }
      .lfp-tiles { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
      .lfp-tile { position: relative; width: 2.9em; height: 2.9em; border-radius: 12px; display: grid; place-items: center;
        font-size: 1.35em; font-weight: 900; color: #3a1d05; background: linear-gradient(160deg, #ffd27a, #e8932e);
        border: 0; box-shadow: 0 4px 0 #9a5512; cursor: pointer; touch-action: manipulation; transition: transform .08s, opacity .12s; }
      .lfp-tile:active { transform: translateY(2px); box-shadow: 0 2px 0 #9a5512; }
      .lfp-tile.used { opacity: .45; transform: translateY(2px); box-shadow: 0 2px 0 #9a5512; }
      .lfp-tile sub { position: absolute; right: 5px; bottom: 2px; font-size: .45em; }
      .lfp-ctrl { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
      .lfp-btn { background: var(--card); border: 2px solid var(--line); border-radius: 10px; padding: 8px; font-weight: 800; cursor: pointer; touch-action: manipulation; }
      .lfp-form { display: flex; gap: 8px; align-items: stretch; }
      .lfp-input { flex: 1; min-width: 0; font-size: 1.25em; font-weight: 800; text-transform: uppercase; letter-spacing: .06em;
        padding: 12px 14px; border-radius: 12px; border: 2px solid var(--line); background: var(--bg2); color: inherit; }
      .lfp-input:focus { outline: none; border-color: var(--accent); }
      .lfp-go { width: auto; padding: 0 20px; flex-shrink: 0; }
      .lfp-note { min-height: 1.4em; font-weight: 700; font-size: .95em; color: var(--dim); }
      .lfp-note.ok { color: #5ce08a; }
      .lfp-note.err { color: #ff7a7a; }
      .lfp-words { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: center; margin-top: 4px; }
      .lfp-count { width: 100%; font-size: .85em; color: var(--dim); font-weight: 700; }
      .lfp-word { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 3px 8px; font-size: .85em; font-weight: 800; }
    `;
    document.head.append(css);
  }
}
