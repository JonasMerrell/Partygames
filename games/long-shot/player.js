// Long Shot phone screens: a number keypad for guesses and a betting slip.
// Every other view falls through to the standard Party Hall screen.
export default function (ctx) {
  const { h } = ctx;
  if (!document.getElementById('long-shot-style')) {
    document.head.append(h('link#long-shot-style', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('ls-phone');
  document.body.style.setProperty('--accent', '#f59e0b');
  ctx.on('view', (view) => {
    // The shell resets the accent after each view; put the game's gold back.
    queueMicrotask(() => { if (!view?.color) document.body.style.setProperty('--accent', '#f59e0b'); });
    if (view?.keypad && view.ask) keypad(view);
    else if (view?.bet && view.ask) betSlip(view);
    else ctx.renderView(view);
  });
  const answer = (view, value) => ctx.send({ kind: 'answer', ask: view.ask, value });

  function keypad(view) {
    const k = view.keypad;
    let digits = '';
    const shown = h('div.lsp-num');
    const go = h('button.big', { disabled: true, onclick: () => digits && answer(view, Number(digits)) }, k.submit || 'Lock in');
    const fmtDigits = (s) => {
      if (!s) return '0';
      if (k.year) return s;
      const [intPart, fracPart] = s.split('.');
      const intFormatted = intPart ? Number(intPart).toLocaleString('en-US') : '0';
      return fracPart !== undefined ? `${intFormatted}.${fracPart}` : intFormatted;
    };
    const upd = () => {
      shown.textContent = fmtDigits(digits);
      shown.classList.toggle('empty', !digits);
      go.disabled = !digits;
    };
    const press = (d) => {
      if (d === 'del') digits = digits.slice(0, -1);
      else if (d === 'clr') digits = '';
      else if (d === '.') {
        if (!k.year && !digits.includes('.') && digits.length < 11) {
          digits = (digits || '0') + '.';
        }
      } else if (digits.length < 12) digits = (digits === '0' ? '' : digits) + d;
      if (navigator.vibrate) navigator.vibrate(8);
      upd();
    };
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del', 'clr'];
    ctx.el.replaceChildren(h('div.view',
      view.title && h('h2', view.title),
      h('p.view-text', k.question),
      h('div.lsp-display', shown, k.unit && h('span.lsp-unit', k.unit)),
      h('div.lsp-keys', keys.map((d) => h('button.lsp-key' + (d.length > 1 ? '.fn' : '') + (d === 'clr' ? '.wide' : ''),
        { disabled: d === '.' && k.year, onclick: () => press(d) }, d === 'del' ? '⌫' : d === 'clr' ? 'Clear' : d))),
      go));
    upd();
  }

  function betSlip(view) {
    const b = view.bet;
    let chips = [];
    let stakeAmt = 0, stakeSlot = null;
    let mode = 'chips';
    const amounts = [10, 25, 50, 100, 250, 500].filter((a) => a < b.bank);
    if (b.bank > 0) amounts.push(b.bank);

    const root = h('div.view');
    const draw = () => {
      const list = h('div.lsp-slots', b.slots.map((s, i) => {
        const n = chips.filter((c) => c === i).length;
        const st = stakeSlot === i && stakeAmt > 0;
        return h('button.lsp-slot' + (n || st ? '.on' : '') + (s.value === null ? '.under' : ''), { onclick: () => tap(i) },
          h('span.lsp-odds', `${s.odds}:1`),
          h('span.lsp-val', s.value === null ? 'Smaller than every guess' : s.value, s.mine ? h('small', ' (yours)') : null),
          h('span.lsp-marks', ...Array.from({ length: n }, () => h('span.lsp-chip')), st ? h('span.lsp-stake', stakeAmt) : null));
      }));
      const left = 2 - chips.length;
      put(root, 
        h('h2', 'Place your bets'),
        h('p.lsp-help', 'Pick the guess closest to the answer without going over.' + (b.mult > 1 ? ' Payouts are doubled!' : '')),
        b.bank > 0 ? h('div.lsp-tabs',
          h('button' + (mode === 'chips' ? '.on' : ''), { onclick: () => { mode = 'chips'; draw(); } }, `Free chips (${left} left)`),
          h('button' + (mode === 'stake' ? '.on' : ''), { onclick: () => { mode = 'stake'; draw(); } }, 'Stake points')) : null,
        mode === 'chips'
          ? h('p.lsp-hint', left ? `Tap a guess to drop a free chip (${b.chip} pts each, never lost).` : 'Both chips placed. Tap again to move the older one.')
          : h('div.stack',
            h('p.lsp-hint', `You have ${b.bank} points. Choose an amount, then tap a guess. Lost if it misses.`),
            h('div.lsp-amts', [0, ...amounts].map((a) => h('button' + (a === stakeAmt ? '.on' : ''),
              { onclick: () => { stakeAmt = a; if (!a) stakeSlot = null; draw(); } },
              a === 0 ? 'None' : a === b.bank ? `All in (${a})` : a)))),
        list,
        h('button.big', { disabled: !chips.length && !(stakeAmt && stakeSlot !== null), onclick: submit },
          chips.length < 2 ? `Bet (${2 - chips.length} chip${chips.length === 1 ? '' : 's'} unused)` : 'Place bets'));
    };
    const tap = (i) => {
      if (mode === 'chips') {
        if (chips.length >= 2) chips.shift();
        chips.push(i);
      } else {
        if (stakeAmt === 0 && amounts.length) stakeAmt = amounts[0];
        if (stakeAmt > 0) stakeSlot = i;
      }
      if (navigator.vibrate) navigator.vibrate(10);
      draw();
    };
    const submit = () => answer(view, { chips, wager: { slot: stakeSlot ?? 0, amount: stakeSlot === null ? 0 : stakeAmt } });
    ctx.el.replaceChildren(root);
    draw();
  }

  function put(el, ...kids) {
    el.replaceChildren(...kids.filter((k) => k != null && k !== false && k !== ''));
  }
}
