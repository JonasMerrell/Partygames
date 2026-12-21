// Phone extra for Mutiny on the Starling: a "hold to see your role" button that
// stays at the bottom of the screen, so a secret role can be rechecked without
// leaving it on show. The normal phone views still draw everything else.
export default function (ctx) {
  const { h } = ctx;
  document.querySelectorAll('.mt-rolebtn, .mt-rolecard, #mutiny-phone-css, #mutiny-css').forEach((e) => e.remove());
  document.head.append(h('link#mutiny-css', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  ctx.el.classList.add('mt-phone');

  const img = h('img', { alt: '' });
  const title = h('h2');
  const text = h('p');
  const card = h('div.mt-rolecard.hidden', img, title, text);
  const btn = h('button.mt-rolebtn.hidden', '🔒 Hold to see your role');
  const show = (e) => { e.preventDefault(); card.classList.remove('hidden'); };
  const hide = () => card.classList.add('hidden');
  btn.addEventListener('pointerdown', show);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, hide);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  document.body.append(card, btn);

  ctx.on('message', (m) => {
    if (m?.kind !== 'role') return;
    if (m.hide) { btn.classList.add('hidden'); hide(); return; }
    img.src = m.image;
    title.textContent = m.title;
    title.style.color = m.color;
    text.textContent = m.text;
    btn.classList.remove('hidden');
  });
  ctx.send({ kind: 'hello' });
}
