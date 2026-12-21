export default function (ctx) {
  if (!document.getElementById('fo-style')) {
    document.head.append(ctx.h('link#fo-style', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('fo-phone');
  ctx.on('view', (v) => ctx.renderView(v));
}
