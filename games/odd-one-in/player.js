// Odd One In phone theme loader: applies Sci-Fi Bio-Lab Scanner styling to phone views.
export default function (ctx) {
  const { h } = ctx;
  const linkId = 'odd-one-in-phone-css';
  if (!document.getElementById(linkId)) {
    document.head.append(h('link', { id: linkId, rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('oo-phone');
}
