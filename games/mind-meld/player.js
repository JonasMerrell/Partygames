// Mind Meld phone theme loader: applies Storybook Meadow styling to phone views.
export default function (ctx) {
  const { h } = ctx;
  const linkId = 'mind-meld-phone-css';
  if (!document.getElementById(linkId)) {
    document.head.append(h('link', { id: linkId, rel: 'stylesheet', href: ctx.asset('style.css') }));
  }
  ctx.el.classList.add('mm-phone');
}
