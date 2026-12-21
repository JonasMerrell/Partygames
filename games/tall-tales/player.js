export default function (ctx) {
  if (!document.getElementById('tt-style')) {
    document.head.append(ctx.h('link#tt-style', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('tt-phone');
  ctx.on('view', (v) => ctx.renderView(v));
}
