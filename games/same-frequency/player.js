import { dial, waves } from './dial.js';

export default function (ctx) {
  const { h } = ctx;
  if (!document.getElementById('sf-phone-css')) document.head.append(h('link#sf-phone-css', { rel: 'stylesheet', href: ctx.asset('style.css') }));
  let latest = null, draft = 50, draftClue = '', lastRound = null;
  const send = (v, action, value) => ctx.send({ type: 'sf-action', match: v.match, round: v.round, phase: v.phase, action, value });
  ctx.on('view', (view) => {
    const v = view?.sf;
    if (!v) { latest = null; return ctx.renderView(view); }
    const roundKey = `${v.match}/${v.round}`;
    if (roundKey !== lastRound) { draft = v.mine ?? 50; draftClue = ''; lastRound = roundKey; }
    latest = v;
    const actionButton = (label, action, value, secondary = false, disabled = false) =>
      h('button.sf-button' + (secondary ? '.secondary' : ''), { disabled, onclick: () => send(latest, action, value) }, label);
    const isTeams = v.mode === 'teams';
    const otherTeam = v.activeTeam === 'A' ? 'B' : 'A';
    let body;
    if (v.phase === 'setup') {
      const canTeams = v.players.filter((p) => p.connected).length >= 4;
      body = [h('h1', 'Find your people’s frequency.'), waves(h),
        h('p', 'One DJ sees a hidden target. Their clue helps find it. Guess privately, talk it over, then reveal.'),
        h('p', isTeams ? 'Team Mode: 2 teams alternate as DJ. The opposing team bets Left or Right for +1!' : 'Everyone gets a turn as DJ. Closer guesses score up to 4 points.'),
        v.captain ? [
          h('div.sf-phone-opts',
            actionButton('Free-for-All', 'mode', 'ffa', v.mode !== 'ffa'),
            actionButton(canTeams ? 'Team Mode (2 teams)' : 'Team Mode (4+ players)', 'mode', 'teams', v.mode !== 'teams', !canTeams),
            actionButton(v.timed ? '⏱ Timed Phases: ON' : '⏱ Timed Phases: OFF', 'timed', !v.timed, !v.timed)),
          actionButton('Let’s tune in →', 'start')]
          : h('p.sf-phone-note', `Mode: ${isTeams ? 'Team Mode' : 'Free-for-All'} · ${v.timed ? 'Timed' : 'Untimed'}. The host will start.`)];
    } else if (v.phase === 'finished') {
      const me = v.players.find((p) => p.id === ctx.me.id);
      const teamLabel = isTeams && v.myTeam ? `TEAM ${v.myTeam} SCORE` : 'YOUR POINTS';
      const myScore = isTeams && v.myTeam ? v.teamScores[v.myTeam] : (me?.score ?? 0);
      body = [h('h1', 'That was a good connection.'), h('div.sf-phone-score', `${myScore}`, h('span', teamLabel)),
        isTeams && h('p', `Team A: ${v.teamScores.A} pts · Team B: ${v.teamScores.B} pts`),
        h('p', 'Check the TV for the final standings.'),
        v.captain ? h('div.sf-phone-actions',
          actionButton('Play again (same players) →', 'replay'),
          h('button.sf-button.secondary', { onclick: () => send(latest, 'lobby') }, 'New players (back to lobby)'))
          : h('p.sf-phone-note', 'Waiting for the host to start another game.')];
    } else if (v.phase === 'reveal') {
      const result = v.result.points.find((p) => p.id === ctx.me.id);
      const isActive = !isTeams || v.myTeam === v.result.activeTeam;
      body = [h('h1', v.skipped ? 'Signal skipped.' : 'Signal found.'),
        h('div.sf-phone-dial', dial({ target: v.target, ...(isTeams && v.teamGuess !== undefined ? { value: v.teamGuess } : v.mine !== undefined ? { value: v.mine } : {}) })),
        h('div.sf-phone-endpoints', h('span', v.spectrum[0]), h('span', v.spectrum[1])),
        h('div.sf-phone-score', `+${result?.gain ?? 0}`, h('span', isTeams ? (isActive ? `TEAM ${v.myTeam} POINTS` : 'LEFT / RIGHT BET') : v.giving ? 'DJ BONUS' : 'POINTS THIS ROUND')),
        isTeams
          ? h('p', `Target: ${v.target} · Team ${v.result.activeTeam} dial: ${v.teamGuess ?? '—'}${v.result.opposingBet ? ` · Bet: ${v.result.opposingBet.toUpperCase()} (${v.result.betWon ? '+1' : '+0'})` : ''}`)
          : h('p', `Target: ${v.target}${v.mine !== undefined ? ` · Your guess: ${v.mine} · Distance: ${Math.abs(v.mine - v.target)}` : ''}`),
        v.captain ? actionButton(v.round + 1 >= v.total ? 'Final standings →' : 'Next DJ →', 'next') : h('p.sf-phone-note', 'Next track coming up on the TV.')];
    } else if (v.giving && v.phase === 'clue') {
      const input = h('textarea', { maxLength: 120, placeholder: 'Your wedding cake arrives frozen…', value: draftClue,
        'aria-label': 'Your clue', oninput: (event) => { draftClue = event.target.value; } });
      body = [h('h1', 'You’re the DJ.'), h('p.sf-phone-note', 'PRIVATE SIGNAL · FOR YOUR EYES ONLY'),
        h('div.sf-phone-dial', dial({ target: v.target, value: v.target })),
        h('div.sf-phone-endpoints', h('span', v.spectrum[0]), h('span', v.spectrum[1])),
        h('p', h('b', `Your target: ${v.target} / 100`), '. Give an example that belongs at this exact spot. Keep the number to yourself.'),
        h('form', { onsubmit: (event) => { event.preventDefault(); if (input.value.trim()) send(latest, 'clue', input.value); } },
          input, h('button.sf-button', { type: 'submit' }, 'Send the clue →'))];
    } else if (v.phase === 'clue') {
      body = [h('h1', 'A signal is forming.'), waves(h),
        h('div.sf-phone-spectrum', h('b', v.spectrum[0]), h('span', '↔'), h('b', v.spectrum[1])),
        h('p', `${v.giver.name} is thinking of a clue. Only their phone can see the target.`),
        v.captain && h('button.sf-button.secondary', { onclick: () => send(latest, 'skip') }, 'Skip round')];
    } else if (v.phase === 'bet') {
      const isOpponent = isTeams && v.myTeam && v.myTeam !== v.activeTeam;
      body = [h('h1', isOpponent ? 'Left or Right?' : `Team ${otherTeam} is betting.`),
        h('blockquote', v.clue),
        h('div.sf-phone-dial', dial({ value: v.teamGuess ?? 50, ...(v.giving ? { target: v.target } : {}) })),
        h('div.sf-phone-endpoints', h('span', v.spectrum[0]), h('span', v.spectrum[1])),
        isOpponent ? [
          h('p', `Team ${v.activeTeam} locked the dial at ${v.teamGuess}. Is the hidden target to the Left or Right?`),
          h('div.sf-phone-bet-row',
            actionButton('← Target is LEFT', 'bet', 'left', v.myBet !== 'left'),
            actionButton('Target is RIGHT →', 'bet', 'right', v.myBet !== 'right')),
          v.myBet && h('p.sf-phone-note', `Your bet: ${v.myBet.toUpperCase()}. You can change it until reveal.`)]
          : h('p', `Your team locked the dial at ${v.teamGuess}. Waiting for Team ${otherTeam} to bet Left or Right…`),
        (v.captain || v.giving) && actionButton('Reveal the signal →', 'reveal')];
    } else if (v.giving) {
      const submittedCount = v.players.filter((p) => p.submitted && p.id !== v.giver.id && (!isTeams || p.team === v.activeTeam)).length;
      const guesserCount = v.players.filter((p) => p.connected && p.id !== v.giver.id && (!isTeams || p.team === v.activeTeam)).length;
      body = [h('h1', v.phase === 'debate' ? (submittedCount >= guesserCount && guesserCount > 0 ? 'Everyone’s locked in!' : 'How well do they know you?') : 'Let them tune in.'),
        h('blockquote', v.clue), h('div.sf-phone-dial', dial({ target: v.target, markers: v.players.filter((p) => p.guess !== undefined) })),
        h('p', `Your secret target is ${v.target}. Keep a poker face while ${isTeams ? `Team ${v.activeTeam}` : 'everyone'} guesses.`),
        v.phase === 'debate' ? (isTeams ? actionButton(`Lock dial for Team ${otherTeam} bet →`, 'lock', undefined, false, submittedCount === 0) : actionButton('Reveal the signal →', 'reveal')) :
          [h('p.sf-phone-note', `${submittedCount} / ${guesserCount} locked in. Waiting for the room…`),
           submittedCount > 0 && actionButton('Discuss guesses →', 'discuss')],
        v.captain && h('button.sf-button.secondary', { onclick: () => send(latest, 'skip') }, 'Skip round')];
    } else if (isTeams && v.myTeam !== v.activeTeam) {
      body = [h('h1', `Team ${v.activeTeam} is tuning in.`),
        h('blockquote', v.clue),
        h('div.sf-phone-spectrum', h('b', v.spectrum[0]), h('span', '↔'), h('b', v.spectrum[1])),
        h('p', `Watch the TV! Once Team ${v.activeTeam} locks their dial, your team will bet Left or Right.`),
        v.captain && (v.phase === 'guess' && v.players.some((p) => p.submitted && p.team === v.activeTeam && p.id !== v.giver.id)
          ? actionButton('Discuss guesses →', 'discuss')
          : v.phase === 'debate' ? actionButton(`Lock dial for Team ${otherTeam} bet →`, 'lock') : null),
        v.captain && h('button.sf-button.secondary', { onclick: () => send(latest, 'skip') }, 'Skip round')];
    } else {
      const board = h('div.sf-phone-dial', dial({ value: draft }));
      const readout = h('output.sf-readout', { id: 'sf-position' }, String(draft));
      const status = h('p.sf-phone-note', { role: 'status' }, v.mine !== undefined ? `Saved at ${v.mine}. You can change your mind.` : 'Move the needle. Trust your instincts.');
      const slider = h('input', { type: 'range', min: 0, max: 100, step: 1, value: draft,
        'aria-label': 'Your position on the spectrum', 'aria-describedby': 'sf-position', oninput: (event) => {
          draft = Number(event.target.value); readout.value = String(draft);
          board.querySelector('.sf-needle').setAttribute('transform', `rotate(${draft * 1.8 - 90} 400 320)`);
        } });
      body = [h('h1', v.phase === 'debate' ? 'Make your case.' : 'Where does it belong?'), h('blockquote', v.clue), board,
        h('div.sf-phone-endpoints', h('span', v.spectrum[0]), h('span', v.spectrum[1])),
        h('label.sf-slider-label', { htmlFor: 'sf-slider' }, 'YOUR FREQUENCY', readout),
        Object.assign(slider, { id: 'sf-slider' }),
        h('button.sf-button', { onclick: () => {
          send(latest, 'guess', draft); status.textContent = 'Sending your frequency…';
        } }, v.mine !== undefined ? 'Update my guess →' : 'Save my guess →'), status,
        v.phase === 'debate' && h('p', 'Everyone’s locked in! All guesses are on the TV — talk it over or update yours.'),
        v.captain && (v.phase === 'guess' && v.players.some((p) => p.submitted && p.id !== v.giver.id && (!isTeams || p.team === v.activeTeam))
          ? actionButton('Discuss guesses →', 'discuss')
          : v.phase === 'debate' ? (isTeams ? actionButton(`Lock dial for Team ${otherTeam} bet →`, 'lock') : actionButton('Reveal the signal →', 'reveal')) : null),
        v.captain && h('button.sf-button.secondary', { onclick: () => send(latest, 'skip') }, 'Skip round')];
    }
    ctx.el.replaceChildren(h('section.sf-phone', h('header', h('b', 'sf /'), h('span', 'SAME FREQUENCY')),
      h('p.sf-phone-kicker', ['setup', 'finished'].includes(v.phase)
        ? (isTeams && v.myTeam ? `TEAM ${v.myTeam} · TUNE INTO EACH OTHER` : 'TUNE INTO EACH OTHER')
        : `TRACK ${v.round + 1} / ${v.total}${isTeams && v.myTeam ? ` · TEAM ${v.myTeam}` : ''} · ${v.giving ? 'YOUR DJ SET' : `DJ: ${v.giver.name}`}`),
      ...body, h('footer', 'DIFFERENT MINDS. ONE HIDDEN SIGNAL.')));
  });
}
