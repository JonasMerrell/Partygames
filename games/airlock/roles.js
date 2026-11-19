// Two Rooms and a Boom: teams and roles. Shared by host.js (TV) and player.js (phones).

export const TEAMS = {
  crew: { name: 'Blue Team', color: '#3b82f6', dark: '#0f2454' },
  swarm: { name: 'Red Team', color: '#ef4444', dark: '#4a0e12' },
  drift: { name: 'Grey', color: '#9ca3af', dark: '#262b36' },
};

export const ROLES = {
  captain: {
    name: 'President', team: 'crew', key: true,
    goal: 'Blue Team. Stay away from the Bomber. The Blue Team wins if you end the game in a different room from the Bomber.',
  },
  mimic: {
    name: 'Bomber', team: 'swarm', key: true,
    goal: 'Red Team. Hunt the President. The Red Team wins if you end the game in the same room as the President.',
  },
  deckhand: {
    name: 'Blue Team', team: 'crew',
    goal: 'Blue Team. Find the President and keep the Bomber out of their room.',
  },
  spawn: {
    name: 'Red Team', team: 'swarm',
    goal: 'Red Team. Find the President and get the Bomber into the same room.',
  },
  scanner: {
    name: 'Blue Spy', team: 'crew', apparentTeam: 'swarm',
    goal: 'Blue Team, but you look like Red Team! When you colour-share, you appear as Red Team. Keep the Bomber away from the President.',
  },
  lurker: {
    name: 'Red Spy', team: 'swarm', apparentTeam: 'crew',
    goal: 'Red Team, but you look like Blue Team! When you colour-share, you appear as Blue Team. Get the Bomber to the President.',
  },
  doctor: {
    name: 'Doctor', team: 'crew',
    goal: 'Blue Team. You MUST full-card share with the President before the game ends, or Blue Team loses!',
  },
  engineer: {
    name: 'Engineer', team: 'swarm',
    goal: 'Red Team. You MUST full-card share with the Bomber before the game ends, or Red Team loses!',
  },
  gambler: {
    name: 'Gambler', team: 'drift',
    goal: 'Grey Team. Before the final reveal, bet on whether Blue Team, Red Team, or Neither team won. Guess right to win!',
  },
  drifter: {
    name: 'Survivor', team: 'drift',
    goal: 'Grey team. You are on nobody\'s side. You win alone if you end the game in a different room from the Bomber.',
  },
};

export const MODULES = { A: 'Room A', B: 'Room B' };

/** Cards for n players: always a President and a Bomber, balanced teams, optional Doctor/Engineer & Grey role. */
export function dealRoles(n, shuffle, opts = {}) {
  const roles = ['captain', 'mimic'];
  let each = Math.floor(n / 2) - 1;
  if (opts.doctorEngineer && each > 0) { roles.push('doctor', 'engineer'); each--; }
  if (n >= 8 && each > 0) { roles.push('scanner', 'lurker'); each--; }
  for (let i = 0; i < each; i++) roles.push('deckhand', 'spawn');
  if (n % 2 === 1) roles.push(opts.grey === 'survivor' ? 'drifter' : 'gambler');
  return shuffle(roles);
}

/** How many hostages each leader swaps per round. */
export function transfers(n) {
  if (n >= 14) return [2, 2, 1];
  if (n >= 10) return [2, 1, 1];
  return [1, 1, 1];
}
