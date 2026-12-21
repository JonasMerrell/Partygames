export default function (ctx) {
  document.querySelectorAll('link[data-partyhall-game-style]').forEach((el) => el.remove());
  const link = Object.assign(document.createElement('link'), {
    id: 'hard-sell-style',
    rel: 'stylesheet',
    href: ctx.asset('style.css'),
  });
  link.dataset.partyhallGameStyle = 'hard-sell';
  document.head.append(link);
  ctx.el.classList.add('hs-phone');
}
