// The standard phone screen. A game's host code sends a "view" (plain JSON)
// and this draws it, so most games never need phone code of their own.
//
// view = {
//   title, text,               headings / body text
//   image,                     url (e.g. ctx.asset('cat.png') on the host)
//   wait,                      "Look at the TV!" style message with a spinner
//   color,                     accent colour for this screen
//   input:   { placeholder, max, multiline, submit },          answer = string
//   choices: [ 'A', 'B' ] or [{ label, value, disabled }],      answer = value
//   multi:   { min, max, submit }   with choices: pick several, answer = [values]
//   number:  { min, max, step, value, submit },                 answer = number
//   draw:    { submit, prompt },                                answer = PNG data URL
//   ask                        set by ctx.ask(); answers go back to that ask
// }
import { h } from './common.js';

const IDEAS = [
  'A raccoon in a tuxedo', 'Extra-spicy pickles', 'Three-legged disco', 'Soggy cereal',
  'An overly polite ghost', 'Microwave burrito', 'A tiny inflatable crown', 'Emergency glitter',
  'Suspiciously loud slippers', 'A confused pigeon', 'Pocket spaghetti', 'Reverse gravity',
];

export function renderView(el, view, send) {
  el.replaceChildren();
  if (!view) { el.append(waiting('Waiting for the host…')); return; }
  const answer = (value) => {
    if (view.ask) send({ kind: 'answer', ask: view.ask, value });
    else send({ kind: 'choice', value });
  };
  const box = h('div.view');
  if (view.color) box.style.setProperty('--accent', view.color);
  if (view.title) box.append(h('h2', view.title));
  if (view.image) box.append(h('img.view-img', { src: view.image, alt: '' }));
  if (view.text) box.append(h('p.view-text', view.text));

  if (view.input) {
    const i = view.input;
    const field = h(i.multiline ? 'textarea' : 'input', {
      placeholder: i.placeholder || 'Type here', maxLength: i.max || 120,
      autocomplete: 'off', autocapitalize: 'sentences', enterKeyHint: 'send',
    });
    const go = () => { const v = field.value.trim(); if (v) answer(v); };
    field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !i.multiline) { e.preventDefault(); go(); } });
    const ideaBtn = i.suggest === false ? null : h('button.ghost.sm', {
      type: 'button',
      onclick: () => {
        field.value = IDEAS[Math.floor(Math.random() * IDEAS.length)];
        field.focus();
      },
    }, '🎲 Need an idea?');
    box.append(h('form.stack', { onsubmit: (e) => { e.preventDefault(); go(); } },
      field, h('button.big', { type: 'submit' }, i.submit || 'Send'), ideaBtn));
    setTimeout(() => field.focus(), 50);
  }

  if (view.number) {
    const n = view.number;
    const out = h('div.num-val');
    const r = h('input', { type: 'range', min: n.min ?? 0, max: n.max ?? 100, step: n.step ?? 1, value: n.value ?? n.min ?? 0 });
    const upd = () => out.textContent = r.value; upd();
    r.addEventListener('input', upd);
    box.append(out, r, h('button.big', { onclick: () => answer(Number(r.value)) }, n.submit || 'Lock in'));
  }

  if (view.choices) {
    const opts = view.choices.map((c) => (typeof c === 'object' ? c : { label: String(c), value: c }));
    if (view.multi) {
      const chosen = new Set();
      const btn = h('button.big', { disabled: true, onclick: () => answer([...chosen]) }, view.multi.submit || 'Done');
      const check = () => {
        btn.disabled = chosen.size < (view.multi.min ?? 1) || chosen.size > (view.multi.max ?? opts.length);
      };
      box.append(h('div.choices', opts.map((o) => h('button.choice', {
        disabled: o.disabled,
        onclick: (e) => {
          chosen.has(o.value) ? chosen.delete(o.value) : chosen.add(o.value);
          e.currentTarget.classList.toggle('on'); check();
        },
      }, o.label))), btn);
    } else {
      box.append(h('div.choices', opts.map((o) => h('button.choice', {
        disabled: o.disabled, onclick: () => answer(o.value),
      }, o.label))));
    }
  }

  if (view.draw) box.append(drawPad(view.draw, answer));
  if (view.wait) box.append(waiting(view.wait));
  el.append(box);
}

function waiting(text) {
  return h('div.wait', h('div.spinner'), h('p', text));
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function floodFill(g, sx, sy, hex) {
  const w = 600, h = 600;
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(sx)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(sy)));
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const [fr, fg, fb] = hexRgb(hex);
  const i0 = (y0 * w + x0) * 4;
  const tr = d[i0], tg = d[i0 + 1], tb = d[i0 + 2];
  if (Math.abs(tr - fr) <= 4 && Math.abs(tg - fg) <= 4 && Math.abs(tb - fb) <= 4) return false;
  const seen = new Uint8Array(w * h);
  const match = (idx) => {
    const k = idx * 4;
    return Math.abs(d[k] - tr) <= 32 && Math.abs(d[k + 1] - tg) <= 32 && Math.abs(d[k + 2] - tb) <= 32;
  };
  const stack = [x0 + y0 * w];
  seen[stack[0]] = 1;
  while (stack.length) {
    const p = stack.pop();
    const k = p * 4;
    d[k] = fr; d[k + 1] = fg; d[k + 2] = fb; d[k + 3] = 255;
    const x = p % w, y = (p - x) / w;
    if (x > 0 && !seen[p - 1] && match(p - 1)) { seen[p - 1] = 1; stack.push(p - 1); }
    if (x + 1 < w && !seen[p + 1] && match(p + 1)) { seen[p + 1] = 1; stack.push(p + 1); }
    if (y > 0 && !seen[p - w] && match(p - w)) { seen[p - w] = 1; stack.push(p - w); }
    if (y + 1 < h && !seen[p + w] && match(p + w)) { seen[p + w] = 1; stack.push(p + w); }
  }
  g.putImageData(img, 0, 0);
  return true;
}

function drawPad(opts, answer) {
  const colors = opts.colors || ['#111111', '#ff5d73', '#4dd8ff', '#5df08a', '#ffe14d', '#ffffff'];
  const c = h('canvas.pad', { width: 600, height: 600 });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600);
  g.lineCap = g.lineJoin = 'round';
  let color = colors[0], width = 10, last = null, tool = 'draw', dirty = false, submitted = false;
  const hist = [];
  const undoBtn = h('button.ghost.sm', {
    type: 'button', disabled: true,
    onclick: () => {
      if (!hist.length) return;
      g.putImageData(hist.pop(), 0, 0);
      undoBtn.disabled = hist.length === 0;
    },
  }, '↩ Undo');
  const drawBtn = h('button.ghost.sm.on', { type: 'button', onclick: () => setTool('draw') }, '🖌️ Draw');
  const fillBtn = h('button.ghost.sm', { type: 'button', onclick: () => setTool('fill') }, '🪣 Fill');
  const setTool = (t) => {
    tool = t;
    drawBtn.classList.toggle('on', t === 'draw');
    fillBtn.classList.toggle('on', t === 'fill');
  };
  const pushHist = () => {
    hist.push(g.getImageData(0, 0, 600, 600));
    if (hist.length > 20) hist.shift();
    undoBtn.disabled = false;
    dirty = true;
  };
  const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 600 / r.height]; };
  c.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    if (tool === 'fill') {
      pushHist();
      if (!floodFill(g, p[0], p[1], color)) { hist.pop(); undoBtn.disabled = hist.length === 0; }
      return;
    }
    c.setPointerCapture(e.pointerId);
    pushHist();
    last = p;
    dot(last);
  });
  c.addEventListener('pointermove', (e) => {
    if (!last) return; const p = pos(e);
    g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p;
  });
  const end = () => (last = null);
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  const dot = (p) => { g.fillStyle = color; g.beginPath(); g.arc(p[0], p[1], width / 2, 0, 7); g.fill(); };
  const swatches = h('div.swatches', colors.map((col, i) => h('button.swatch' + (i ? '' : '.on'), {
    type: 'button',
    style: { background: col },
    onclick: (e) => { color = col; width = col === '#ffffff' ? 30 : 10; swatches.querySelectorAll('.on').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); },
  })));
  const submit = () => {
    if (submitted) return;
    submitted = true;
    answer(c.toDataURL('image/png'));
  };
  if (opts.deadline) {
    const ms = Math.max(0, opts.deadline - Date.now() - 1200);
    setTimeout(() => { if (!submitted && dirty && c.isConnected) submit(); }, ms);
  }
  return h('div.stack', opts.prompt && h('p.view-text', opts.prompt), c, swatches,
    h('div.draw-tools', drawBtn, fillBtn, undoBtn),
    h('button.big', { type: 'button', onclick: submit }, opts.submit || 'Done'));
}
