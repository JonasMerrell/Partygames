// Relay-console look for the phones; the standard views do the drawing,
// except the 3-clue form, which the host asks for with a 'threeClues' message.
export default function (ctx) {
  document.body.classList.add('sx-phone');
  if (!document.getElementById('sx-phone-css')) {
    const style = document.createElement('style');
    style.id = 'sx-phone-css';
    style.textContent = `
      body.sx-phone { background: radial-gradient(40em 30em at 50% 20%, #13263f, #070c15 70%) !important; color: #e8f4ff !important;
        font-family: 'Share Tech Mono', ui-monospace, 'SF Mono', Menlo, monospace; }
      body.sx-phone .view { border: 2px solid #2a3d57; border-top: 5px solid #3ee6c1; background: #0d1726; padding: 14px;
        clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px); }
      body.sx-phone h1, body.sx-phone h2 { letter-spacing: .06em; text-transform: uppercase; }
      body.sx-phone button { border-radius: 4px !important; font-weight: 800 !important; letter-spacing: .04em; }
      body.sx-phone input, body.sx-phone textarea { background: #060b14 !important; color: #e8f4ff !important;
        border: 2px solid #3ee6c1 !important; border-radius: 4px !important; }
      .sx-form { display: flex; flex-direction: column; gap: 10px; width: 100%; }
      .sx-form input { width: 100%; padding: 12px 14px; font-size: 1.05rem; box-sizing: border-box; font-family: inherit; }
      .sx-form .sx-cat { margin: 0 0 4px; color: #9fb4cc; }
      .sx-form .sx-err { color: #ff8a8a; font-size: .95rem; min-height: 1.1em; }
      .sx-form button { padding: 14px 18px; border: 0; font-size: 1.05rem; cursor: pointer; color: #04221b; font-family: inherit; }
    `;
    document.head.appendChild(style);
  }

  ctx.on('view', (m) => {
    if (!m || m.mode !== 'threeClues') return ctx.renderView(m);
    if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
    const h = ctx.h;
    const reqLetter = (m.reqLetter || '').toUpperCase();
    const inputs = [1, 2, 3].map((n) =>
      h('input', {
        type: 'text',
        maxlength: 24,
        placeholder: n === 1 && reqLetter
          ? `Clue 1 (MUST start with "${reqLetter}")`
          : `Clue ${n} (one word)`,
        autocomplete: 'off',
      })
    );
    const err = h('div', { style: 'color:#ff6b6b;font-size:0.9rem;min-height:1.1em;' });
    const btn = h('button', {
      style: { background: color },
      onclick: () => {
        const raw = inputs.map((el) => el.value.trim());
        if (raw.some((v) => !v)) {
          err.textContent = 'Enter all 3 one-word clues.';
          return;
        }
        if (raw.some((v) => /\s/.test(v))) {
          err.textContent = 'Each clue must be a single word (no spaces).';
          return;
        }
        const secret = (m.word || '').trim().toLowerCase();
        if (secret && raw.some((v) => v.toLowerCase() === secret)) {
          err.textContent = `Clues cannot match the secret word ("${m.word}").`;
          return;
        }
        if (reqLetter && !raw[0].toUpperCase().startsWith(reqLetter)) {
          err.textContent = `Clue 1 must start with "${reqLetter}".`;
          return;
        }
        ctx.send({ clues: raw });
        ctx.renderView({
          title: 'Transmitted',
          text: 'Signal routed!',
          wait: 'Waiting for other crew...',
          color: m.color,
        });
      },
    }, 'Transmit 3 Clues');

    ctx.el.replaceChildren(
      h('div.card', { style: `border-color:${m.color || '#ff9900'};padding:16px;` },
        h('h2', { style: 'margin:0 0 6px;' }, `Secret Word: ${m.word}`),
        h('p', { style: 'margin:0 0 6px;color:#99ccff;' }, `Category: ${m.cat}`),
        reqLetter && h('p', { style: 'margin:0 0 12px;color:#ff9900;font-weight:700;' }, `Rule: Clue 1 must start with "${reqLetter}"`),
        h('div.lcars-clues-form', {}, ...inputs, err, btn)
      )
    );
  });
}
