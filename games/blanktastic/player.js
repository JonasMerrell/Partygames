export default function (ctx) {
  document.querySelectorAll('link[data-partyhall-game-style]').forEach((el) => el.remove());
  const link = Object.assign(document.createElement('link'), {
    id: 'blanktastic-style',
    rel: 'stylesheet',
    href: ctx.asset('style.css'),
  });
  link.dataset.partyhallGameStyle = 'blanktastic';
  document.head.append(link);
  ctx.el.classList.add('bt-phone');
  if (ctx && typeof ctx.on === 'function') {
    ctx.on('view', (v) => {
      if (v?.lobby) {
        ctx.el.classList.remove('bt-phone');
        link.remove();
        return;
      }
      ctx.el.classList.add('bt-phone');
      ctx.renderView(v);
    });
  }
}
