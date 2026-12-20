export default function (ctx) {
  document.querySelectorAll('link[data-partyhall-game-style]').forEach((el) => el.remove());
  const link = Object.assign(document.createElement('link'), {
    id: 'fact-or-fib-style',
    rel: 'stylesheet',
    href: ctx.asset('style.css'),
  });
  link.dataset.partyhallGameStyle = 'fact-or-fib';
  document.head.append(link);
  ctx.el.classList.add('ff-phone');
}
