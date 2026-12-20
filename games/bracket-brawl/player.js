export default function (ctx) {
  document.querySelectorAll('link[data-partyhall-game-style]').forEach((el) => el.remove());
  const link = Object.assign(document.createElement('link'), {
    id: 'bracket-brawl-style',
    rel: 'stylesheet',
    href: ctx.asset('style.css'),
  });
  link.dataset.partyhallGameStyle = 'bracket-brawl';
  document.head.append(link);
  ctx.el.classList.add('bb-phone');
}
