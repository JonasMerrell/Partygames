// Party Hall host entry for Wiretap.
// Wiretap is primarily a standalone two-player road-trip web app at /games/wiretap/index.html
// (one phone for the passenger + one earbud for the eyes-free driver, no TV or room code needed).
export default async function (ctx) {
  const { h } = ctx;
  const standalonePath = '/games/wiretap/index.html';

  ctx.el.replaceChildren(
    h('div', {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        textAlign: 'center',
        padding: '2em',
        gap: '0.8em',
      },
    },
      h('div', { style: { fontSize: '3.2em' } }, '🎧'),
      h('h1', { style: { color: '#00e5a0', letterSpacing: '0.12em', margin: 0 } }, 'WIRETAP'),
      h('p', { style: { maxWidth: '34em', opacity: 0.88, lineHeight: 1.4 } },
        'Asymmetric Spy Heist for 1 Phone (Passenger) + 1 Earbud (Driver). No TV or room code required.'
      ),
      h('div', {
        style: {
          background: 'rgba(0, 229, 160, 0.12)',
          border: '1px solid rgba(0, 229, 160, 0.45)',
          borderRadius: '0.6em',
          padding: '0.8em 1.4em',
          fontFamily: 'monospace',
          fontSize: '1.15em',
          color: '#00e5a0',
        },
      }, standalonePath),
      h('p', { style: { fontSize: '0.85em', opacity: 0.65 } },
        'Open the URL above directly on the passenger phone, or press Return to Lobby on any phone.'
      ),
    )
  );

  await ctx.ask('all', {
    title: 'Wiretap — Standalone Mode',
    text: `Open ${standalonePath} on the passenger's phone with an earbud connected for the driver.`,
    color: '#00e5a0',
    choices: [{ label: 'Return to Lobby', value: 'exit' }],
  }, { clock: false });
}
