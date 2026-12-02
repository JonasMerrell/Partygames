import { mountRoadWavelength } from './app.js';

export default async function (ctx) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = ctx.asset('styles.css');
  document.head.append(link);

  if (ctx.connected && ctx.connected.length > 0) {
    ctx.show('all', {
      title: '🛣️ Roadtrip Wavelength',
      text: 'This is a pass-and-whisper two-player game! Play on the host screen or open /games/road-wavelength/index.html on one phone.',
      wait: 'Ready on host screen',
      color: '#f59e0b',
    });
  }

  const stageWrap = document.createElement('div');
  stageWrap.className = 'rw-host-stage';
  const root = document.createElement('div');
  root.className = 'rw-root';
  stageWrap.append(root);
  ctx.el.replaceChildren(stageWrap);

  let instance = null;
  try {
    await new Promise((resolve) => {
      instance = mountRoadWavelength(root, {
        onExit: resolve,
      });
    });
  } finally {
    instance?.destroy?.();
    link.remove();
  }
}
