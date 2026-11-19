// Airlock: teams and roles. Shared by host.js (TV) and player.js (phones).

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
    name: 'Blue Spy', team: 'crew', power: true,
    goal: 'Blue Team. Keep the Bomber away from the President. Once per game you can secretly scan the card of someone in your room. They will not know.',
  },
  lurker: {
    name: 'Red Spy', team: 'swarm', power: true,
    goal: 'Red Team. Get the Bomber to the President. Once per game you can secretly peek at the card of someone in your room. They will not know.',
  },
  drifter: {
    name: 'Survivor', team: 'drift',
    goal: 'Grey team. You are on nobody\'s side. You win alone if you end the game in a different room from the Bomber.',
  },
};

export const MODULES = { A: 'Room A', B: 'Room B' };

/** Cards for n players: always a President and a Bomber, equal teams, a Survivor if n is odd. */
export function dealRoles(n, shuffle) {
  const roles = ['captain', 'mimic'];
  let each = Math.floor(n / 2) - 1;
  if (n >= 8) { roles.push('scanner', 'lurker'); each--; }
  for (let i = 0; i < each; i++) roles.push('deckhand', 'spawn');
  if (n % 2) roles.push('drifter');
  return shuffle(roles);
}

/** How many people each leader sends through the airlock, per round. */
export function transfers(n) {
  if (n >= 14) return [2, 2, 1];
  if (n >= 10) return [2, 1, 1];
  return [1, 1, 1];
}
