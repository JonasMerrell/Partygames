// Split Decision phone theme loader: applies 50/50 Balance Scales styling to phone views.
export default function (ctx) {
  const { h } = ctx;
  const linkId = 'split-decision-phone-css';
  if (!document.getElementById(linkId)) {
    document.head.append(h('link', { id: linkId, rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('sd-phone');
}
