export default function (ctx) {
  if (!document.getElementById('gl-style')) {
    document.head.append(ctx.h('link#gl-style', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('gl-phone');
  ctx.on('view', (v) => ctx.renderView(v));
}
