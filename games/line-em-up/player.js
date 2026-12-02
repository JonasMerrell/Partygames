// Line 'Em Up phone screen: single-view tap-to-order list with Undo, Reset, and Submit.
export default function (ctx) {
  const { h } = ctx;
  injectCss();
  document.body.style.setProperty('--accent', '#4dd8ff');

  ctx.on('view', (view) => {
    queueMicrotask(() => { if (!view?.color) document.body.style.setProperty('--accent', '#4dd8ff'); });
    if (view?.lineup && view.ask) renderLineup(view);
    else ctx.renderView(view);
  });

  function renderLineup(view) {
    const lu = view.lineup;
    let line = [];
    const root = h('div.view.lep-wrap');

    const syncDraft = () => {
      ctx.send({ kind: 'lineup-draft', round: lu.round, line: [...line] });
    };

    const draw = () => {
      const remaining = lu.items.filter((name) => !line.includes(name));
      const full = line.length === lu.items.length;

      const orderEl = h('div.lep-order',
        lu.items.map((_, i) => {
          const picked = line[i];
          return h('div.lep-slot' + (picked ? '.filled' : ''),
            h('span.lep-num', String(i + 1)),
            h('span.lep-name', picked || (i === 0 ? lu.low : i === lu.items.length - 1 ? lu.high : '…')),
          );
        }),
      );

      const poolEl = h('div.lep-pool',
        remaining.map((name) => h('button.lep-item', {
          type: 'button',
          onclick: () => {
            line.push(name);
            if (navigator.vibrate) navigator.vibrate(8);
            syncDraft();
            draw();
          },
        }, name)),
      );

      const actionsEl = h('div.lep-actions',
        h('button.lep-fn', {
          type: 'button',
          disabled: line.length === 0,
          onclick: () => {
            line.pop();
            if (navigator.vibrate) navigator.vibrate(6);
            syncDraft();
            draw();
          },
        }, 'Undo'),
        h('button.lep-fn', {
          type: 'button',
          disabled: line.length === 0,
          onclick: () => {
            line = [];
            if (navigator.vibrate) navigator.vibrate(6);
            syncDraft();
            draw();
          },
        }, 'Reset'),
      );

      const submitBtn = h('button.big', {
        type: 'button',
        disabled: !full,
        onclick: () => {
          if (navigator.vibrate) navigator.vibrate(14);
          ctx.send({ kind: 'answer', ask: view.ask, value: [...line] });
        },
      }, full ? 'Lock in order' : `Pick ${lu.items.length - line.length} more`);

      root.replaceChildren(
        h('h2', lu.q),
        h('p.lep-hint', `${lu.low} → ${lu.high}`),
        orderEl,
        remaining.length ? poolEl : '',
        actionsEl,
        submitBtn,
      );
    };

    ctx.el.replaceChildren(root);
    draw();
  }

  function injectCss() {
    document.getElementById('line-em-up-phone-css')?.remove();
    const css = Object.assign(document.createElement('style'), { id: 'line-em-up-phone-css' });
    css.textContent = `
      .lep-wrap { gap: 10px; }
      .lep-hint { margin: 0; color: var(--dim); font-weight: 800; font-size: .95em; }
      .lep-order { display: flex; flex-direction: column; gap: 6px; width: 100%; }
      .lep-slot { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px;
        border: 2px dashed var(--line); background: var(--bg2); color: var(--dim); font-weight: 800; text-align: left; }
      .lep-slot.filled { border-style: solid; border-color: var(--accent); background: color-mix(in srgb, var(--accent) 16%, var(--card)); color: inherit; }
      .lep-num { width: 1.7em; height: 1.7em; border-radius: 99px; display: grid; place-items: center; flex-shrink: 0;
        background: var(--card); border: 1px solid var(--line); font-size: .9em; font-weight: 900; }
      .lep-slot.filled .lep-num { background: var(--accent); color: #09131a; border-color: transparent; }
      .lep-name { overflow: hidden; text-overflow: ellipsis; }
      .lep-pool { display: flex; flex-direction: column; gap: 8px; width: 100%; }
      .lep-item { background: var(--card); border: 2px solid var(--line); border-radius: 14px; padding: 13px 14px;
        font-size: 1.05em; font-weight: 800; cursor: pointer; touch-action: manipulation; text-align: center; }
      .lep-item:active { background: var(--accent); color: #09131a; }
      .lep-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; width: 100%; }
      .lep-fn { background: var(--card); border: 2px solid var(--line); border-radius: 12px; padding: 10px;
        font-weight: 800; cursor: pointer; touch-action: manipulation; }
      .lep-fn:disabled { opacity: .4; cursor: default; }
    `;
    document.head.append(css);
  }
}
