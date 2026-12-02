export default async function (ctx) {
  const { h } = ctx;
  const appUrl = `${window.location.origin}/games/copilot-adventure/index.html`;

  ctx.el.replaceChildren(
    h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: '1.2em',
          maxWidth: '46em',
          margin: '0 auto',
          padding: '2em',
        },
      },
      h('div', { style: { fontSize: '4em', lineHeight: 1 } }, '🎧'),
      h('h1', { style: { margin: 0, fontSize: '2.6em' } }, 'Co-Pilot Adventure'),
      h(
        'p',
        { style: { fontSize: '1.25em', opacity: 0.85, margin: 0, lineHeight: 1.4 } },
        'Built for the road: one phone for the Passenger (Game Master) and one private earbud for the Driver.'
      ),
      h(
        'div',
        {
          style: {
            background: 'rgba(56, 189, 248, 0.14)',
            border: '2px solid rgba(56, 189, 248, 0.5)',
            borderRadius: '0.8em',
            padding: '1em 1.6em',
            fontSize: '1.1em',
            fontFamily: 'monospace',
            wordBreak: 'break-all',
          },
        },
        appUrl
      ),
      h(
        'p',
        { style: { fontSize: '1em', opacity: 0.7, margin: 0 } },
        'Open this URL directly on the passenger phone — no TV or room code needed.'
      )
    )
  );

  ctx.show('all', {
    title: 'Co-Pilot Adventure',
    text: 'Open /games/copilot-adventure/index.html on the passenger phone to begin your road trip!',
    color: '#38bdf8',
  });

  await ctx.ask(
    'all',
    {
      title: 'Co-Pilot Adventure',
      text: 'This game runs standalone at /games/copilot-adventure/index.html with private earbud audio.',
      choices: ['End Party Hall Session'],
    },
    { clock: false }
  );
}
