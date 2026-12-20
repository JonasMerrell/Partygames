// Line 'Em Up phone screen: single-view tap-to-order list with Undo, Reset, and Submit.
export default function (ctx) {
  const { h } = ctx;
  if (!document.getElementById('line-em-up-style')) {
    document.head.append(h('link#line-em-up-style', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('le-phone');
  document.body.style.setProperty('--accent', '#c8a252');

  ctx.on('view', (view) => {
    queueMicrotask(() => { if (!view?.color) document.body.style.setProperty('--accent', '#c8a252'); });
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
}
