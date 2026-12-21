// Out of Context phone theme loader: applies Red-Carpet Tabloid styling to phone views.
export default function (ctx) {
  const { h } = ctx;
  const linkId = 'out-of-context-phone-css';
  if (!document.getElementById(linkId)) {
    document.head.append(h('link', { id: linkId, rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('oc-phone');
}
