export function createSession(players, deck, match, random = Math.random) {
  if (players.length < 3 || players.length > 12) throw new Error('Same Frequency needs 3–12 players.');
  return {
    match, phase: 'setup', round: 0, total: players.length, deck: [...deck],
    mode: 'ffa', timed: false, teamScores: { A: 0, B: 0 },
    seats: players.map((p) => ({ ...p, connected: p.connected !== false, score: 0, team: null })),
    clue: '', guesses: {}, bets: {}, teamGuess: null, results: [], random,
  };
}

export const giver = (s) => s.seats[s.round];
export const captain = (s) => s.seats.find((p) => p.connected)?.id;
export const activeTeam = (s) => (s.mode === 'teams' ? giver(s)?.team ?? null : null);
export const accuracy = (guess, target) => {
  const d = Math.abs(guess - target);
  return d <= 5 ? 4 : d <= 10 ? 3 : d <= 15 ? 2 : d <= 25 ? 1 : 0;
};

function assignTeams(s) {
  s.seats.forEach((p, i) => {
    p.team = s.mode === 'teams' ? (i % 2 === 0 ? 'A' : 'B') : null;
  });
}

function teamDial(s) {
  const t = activeTeam(s);
  const vals = s.seats
    .filter((p) => p.id !== giver(s)?.id && (!t || p.team === t) && Object.hasOwn(s.guesses, p.id))
    .map((p) => s.guesses[p.id]);
  if (!vals.length) return null;
  return Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length);
}

function opposingBet(s) {
  const t = activeTeam(s);
  if (!t) return null;
  const voters = s.seats.filter((p) => p.team && p.team !== t && Object.hasOwn(s.bets, p.id));
  if (!voters.length) return null;
  let left = 0, right = 0;
  for (const p of voters) {
    if (s.bets[p.id] === 'left') left++;
    else if (s.bets[p.id] === 'right') right++;
  }
  if (left > right) return 'left';
  if (right > left) return 'right';
  return s.bets[voters[0].id];
}

function begin(s) {
  s.spectrum = s.deck[s.round % s.deck.length];
  s.target = 5 + Math.floor(s.random() * 91);
  s.clue = ''; s.guesses = {}; s.bets = {}; s.teamGuess = null; s.phase = 'clue'; s.skipped = false;
}

function readyToDebate(s) {
  const t = activeTeam(s);
  const guessers = s.seats.filter((p) => p.connected && p.id !== giver(s).id && (!t || p.team === t));
  if (guessers.length && guessers.every((p) => Object.hasOwn(s.guesses, p.id))) s.phase = 'debate';
}

function readyToRevealFromBet(s) {
  const t = activeTeam(s);
  if (!t || s.phase !== 'bet') return;
  const opponents = s.seats.filter((p) => p.connected && p.team && p.team !== t);
  if (opponents.length && opponents.every((p) => Object.hasOwn(s.bets, p.id))) reveal(s);
}

function reveal(s, skipped = false) {
  s.skipped = skipped;
  if (s.mode === 'teams') {
    const t = activeTeam(s);
    const other = t === 'A' ? 'B' : 'A';
    const tg = s.teamGuess ?? teamDial(s);
    s.teamGuess = tg;
    const teamGain = skipped || tg === null ? 0 : accuracy(tg, s.target);
    const bet = opposingBet(s);
    const betWon = !skipped && tg !== null && ((bet === 'left' && s.target < tg) || (bet === 'right' && s.target > tg));
    const oppGain = betWon ? 1 : 0;
    s.teamScores[t] += teamGain;
    s.teamScores[other] += oppGain;
    const points = s.seats.map((p) => ({
      id: p.id,
      guess: p.team === t && p.id !== giver(s).id ? (s.guesses[p.id] ?? null) : null,
      gain: p.team === t ? teamGain : oppGain,
    }));
    for (const p of s.seats) p.score += points.find((x) => x.id === p.id).gain;
    s.results.push({ giver: giver(s).id, target: s.target, points, skipped, activeTeam: t, teamGuess: tg, teamGain, bet, betWon, oppGain });
    s.phase = 'reveal';
    return;
  }
  const points = s.seats.filter((p) => p.id !== giver(s).id).map((p) => ({
    id: p.id, guess: s.guesses[p.id] ?? null,
    gain: skipped || !Object.hasOwn(s.guesses, p.id) ? 0 : accuracy(s.guesses[p.id], s.target),
  }));
  const submitted = points.filter((p) => p.guess !== null);
  const bonus = skipped || !submitted.length ? 0 : Math.round(submitted.reduce((sum, p) => sum + p.gain, 0) / submitted.length);
  points.push({ id: giver(s).id, guess: null, gain: bonus });
  for (const p of s.seats) p.score += points.find((x) => x.id === p.id).gain;
  s.results.push({ giver: giver(s).id, target: s.target, points, skipped });
  s.phase = 'reveal';
}

// Envelopes identify a match, round and phase. Guesses in the same phase may
// arrive together; one player's input must never invalidate another's input.
export function act(s, id, message, host = false) {
  if (!message || message.match !== s.match || message.round !== s.round || message.phase !== s.phase) return false;
  const p = s.seats.find((x) => x.id === id);
  if (!host && !p?.connected) return false;
  const lead = host || captain(s) === id;
  const giving = giver(s)?.id === id;
  const connectedCount = s.seats.filter((x) => x.connected).length;
  switch (message.action) {
    case 'mode':
      if (s.phase !== 'setup' || !lead || !['ffa', 'teams'].includes(message.value)) return false;
      if (message.value === 'teams' && connectedCount < 4) return false;
      s.mode = message.value;
      assignTeams(s);
      break;
    case 'timed':
      if (s.phase !== 'setup' || !lead) return false;
      s.timed = typeof message.value === 'boolean' ? message.value : !s.timed;
      break;
    case 'start':
      if (s.phase !== 'setup' || !lead || connectedCount < 3) return false;
      if (s.mode === 'teams' && connectedCount < 4) s.mode = 'ffa';
      assignTeams(s);
      begin(s); break;
    case 'clue': {
      if (s.phase !== 'clue' || !giving || typeof message.value !== 'string') return false;
      const clue = message.value.trim().replace(/\s+/g, ' ');
      if (!clue || clue.length > 120) return false;
      s.clue = clue; s.phase = 'guess'; break;
    }
    case 'guess':
      if (!['guess', 'debate'].includes(s.phase) || giving || typeof message.value !== 'number' || !Number.isInteger(message.value) || message.value < 0 || message.value > 100) return false;
      if (s.mode === 'teams' && p?.team !== activeTeam(s)) return false;
      s.guesses[id] = message.value;
      if (s.phase === 'guess') readyToDebate(s);
      break;
    case 'discuss':
      if (s.phase !== 'guess' || !(lead || giving) || !Object.keys(s.guesses).length) return false;
      s.phase = 'debate'; break;
    case 'lock':
      if (s.mode !== 'teams' || s.phase !== 'debate' || !(lead || giving)) return false;
      s.teamGuess = teamDial(s);
      if (s.teamGuess === null) return false;
      s.phase = 'bet'; break;
    case 'bet':
      if (s.mode !== 'teams' || s.phase !== 'bet' || !['left', 'right'].includes(message.value)) return false;
      if (!p?.team || p.team === activeTeam(s)) return false;
      s.bets[id] = message.value;
      readyToRevealFromBet(s);
      break;
    case 'reveal':
      if (!(lead || giving)) return false;
      if (s.mode === 'teams') {
        if (!['debate', 'bet'].includes(s.phase)) return false;
        if (s.phase === 'debate') s.teamGuess = teamDial(s);
      } else if (s.phase !== 'debate') return false;
      reveal(s); break;
    case 'skip':
      if (!lead || !['clue', 'guess', 'debate', 'bet'].includes(s.phase)) return false;
      reveal(s, true); break;
    case 'next':
      if (s.phase !== 'reveal' || !lead) return false;
      s.round++;
      // Seats that are away when their turn comes are skipped without points.
      while (s.round < s.total && !giver(s).connected) s.round++;
      if (s.round >= s.total) s.phase = 'finished';
      else begin(s);
      break;
    case 'replay':
      if (s.phase !== 'finished' || !lead) return false;
      s.round = 0;
      s.results = [];
      s.teamScores = { A: 0, B: 0 };
      for (const seat of s.seats) seat.score = 0;
      assignTeams(s);
      begin(s);
      break;
    default: return false;
  }
  return true;
}

export function presence(s, id, connected) {
  const p = s.seats.find((p) => p.id === id);
  if (p) p.connected = connected;
  if (s.phase === 'setup' && s.mode === 'teams' && s.seats.filter((x) => x.connected).length < 4) {
    s.mode = 'ffa';
    assignTeams(s);
  }
  if (s.phase === 'guess') readyToDebate(s);
  if (s.phase === 'bet') readyToRevealFromBet(s);
}

export function publicView(s) {
  const revealed = s.phase === 'reveal';
  const markers = ['debate', 'bet', 'reveal'].includes(s.phase);
  const t = activeTeam(s);
  const tg = ['bet', 'reveal'].includes(s.phase) ? (s.teamGuess ?? teamDial(s)) : null;
  return {
    match: s.match, phase: s.phase, round: s.round, total: s.total,
    mode: s.mode, timed: s.timed, teamScores: { ...s.teamScores }, activeTeam: t,
    ...(tg !== null ? { teamGuess: tg } : {}),
    ...(s.mode === 'teams' && ['bet', 'reveal'].includes(s.phase) ? { bets: { ...s.bets }, opposingBet: opposingBet(s) } : {}),
    giver: giver(s) ? { id: giver(s).id, name: giver(s).name, connected: giver(s).connected, team: giver(s).team } : null,
    spectrum: s.spectrum, clue: s.clue, skipped: s.skipped,
    ...(revealed ? { target: s.target, result: s.results.at(-1) } : {}),
    players: s.seats.map((p) => ({ ...p, submitted: Object.hasOwn(s.guesses, p.id),
      ...(markers && Object.hasOwn(s.guesses, p.id) ? { guess: s.guesses[p.id] } : {}) })),
  };
}

export function phoneView(s, id) {
  const v = publicView(s);
  const giving = giver(s)?.id === id;
  const seat = s.seats.find((p) => p.id === id);
  return { ...v, giving, captain: captain(s) === id,
    myTeam: seat?.team ?? null,
    ...(Object.hasOwn(s.bets, id) ? { myBet: s.bets[id] } : {}),
    ...(giving && ['clue', 'guess', 'debate', 'bet'].includes(s.phase) ? { target: s.target } : {}),
    ...(Object.hasOwn(s.guesses, id) ? { mine: s.guesses[id] } : {}),
  };
}
