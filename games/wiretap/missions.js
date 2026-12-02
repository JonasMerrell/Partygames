// 5-Mission Asymmetric Campaign for Wiretap.
// Every mission splits essential intelligence between the Driver's earbud audio
// and the Passenger's visual terminal on the phone.

export const MISSIONS = [
  {
    id: 'mole',
    number: 1,
    codename: 'SECTOR 4 MOLE',
    type: 'DOSSIER_PICK',
    brief: 'A double agent inside the embassy just placed a burner call. Cross-reference the driver\'s intercept with the suspect dossiers.',
    hint: 'Filter by Department first, then check their Clearance, Shift Time, and Watch.',
    channels: [
      {
        id: 'ch1',
        label: 'Play Intercept',
        sublabel: 'Burner Call • 18s',
        segments: [
          { type: 'static', duration: 0.35 },
          { type: 'chime', kind: 'ring' },
          { type: 'pause', ms: 350 },
          {
            type: 'speech',
            rate: 0.96,
            pitch: 1.02,
            text: "Yeah, it's me. Look, I can't talk long. My shift in Cryptography just ended, and I'm heading up to the Rooftop before three o'clock.",
          },
          { type: 'chime', kind: 'clink' },
          { type: 'pause', ms: 250 },
          {
            type: 'speech',
            rate: 0.95,
            pitch: 1.0,
            text: "Make sure the drop is ready. I'll be the one checking my gold watch by the helipad.",
          },
          { type: 'static', duration: 0.35 },
        ],
        transcript: '[RING] "Yeah, it\'s me. My shift in Cryptography just ended, and I\'m heading up to the Rooftop before three o\'clock. [CLINK] Make sure the drop is ready. I\'ll be checking my gold watch by the helipad."',
      },
    ],
    intel: {
      suspects: [
        {
          id: 'CARDINAL',
          name: 'Elena Vance',
          dept: 'Cryptography',
          clearance: 'Basement',
          habit: 'Espresso @ 14:00',
          detail: 'Silver watch',
        },
        {
          id: 'FALCON',
          name: 'Marcus Thorne',
          dept: 'Logistics',
          clearance: 'Rooftop',
          habit: 'Matcha @ 14:00',
          detail: 'Gold watch',
        },
        {
          id: 'VESPER',
          name: 'Nadia Kroll',
          dept: 'Cryptography',
          clearance: 'Rooftop',
          habit: 'Espresso @ 15:00',
          detail: 'Gold watch',
        },
        {
          id: 'ORION',
          name: 'Julian Cross',
          dept: 'Signals',
          clearance: 'Basement',
          habit: 'Matcha @ 15:00',
          detail: 'Silver watch',
        },
      ],
    },
    solution: 'VESPER',
    debrief: 'Nadia Kroll (VESPER) matched Cryptography, Rooftop clearance, 15:00 (3 o\'clock), and the gold watch.',
  },

  {
    id: 'vault',
    number: 2,
    codename: 'VAULT FREQUENCY',
    type: 'KEYPAD_4',
    brief: 'The embassy safe uses an acoustic-harmonic lock. Have the driver relay the 4 calibration tones and the override color.',
    hint: 'Map each of the 4 tones (Low = 2, Mid = 5, High = 8), then apply the spoken override color rule.',
    channels: [
      {
        id: 'ch1',
        label: 'Play Intercept',
        sublabel: 'Harmonic Lock • 14s',
        segments: [
          { type: 'static', duration: 0.3 },
          {
            type: 'speech',
            rate: 0.94,
            pitch: 0.88,
            text: 'Calibration sequence initiating.',
          },
          { type: 'pause', ms: 350 },
          {
            type: 'tones',
            gapMs: 420,
            items: [
              { freq: 260, ms: 360, wave: 'sine' }, // LOW = 2
              { freq: 980, ms: 360, wave: 'sine' }, // HIGH = 8
              { freq: 260, ms: 360, wave: 'sine' }, // LOW = 2
              { freq: 520, ms: 360, wave: 'sine' }, // MID = 5
            ],
          },
          { type: 'pause', ms: 500 },
          {
            type: 'speech',
            rate: 0.92,
            pitch: 0.88,
            text: 'Warning. Cobalt override active.',
          },
          { type: 'static', duration: 0.3 },
        ],
        transcript: '"Calibration sequence initiating." → Tones: LOW (260Hz), HIGH (980Hz), LOW (260Hz), MID (520Hz) → "Warning. Cobalt override active."',
      },
    ],
    intel: {
      toneTable: [
        { label: 'LOW TONE', desc: 'Deep hum (260 Hz)', digit: '2' },
        { label: 'MID TONE', desc: 'Medium beep (520 Hz)', digit: '5' },
        { label: 'HIGH TONE', desc: 'Sharp chirp (980 Hz)', digit: '8' },
      ],
      overrides: [
        { color: 'AMBER', badge: '#ffb020', rule: 'Reverse the 4-digit sequence.' },
        { color: 'COBALT', badge: '#38bdf8', rule: 'Add +1 to every digit (9 wraps to 0).' },
        { color: 'CRIMSON', badge: '#ff4d6d', rule: 'Swap the 1st and 4th digits.' },
      ],
    },
    solution: '3936',
    debrief: 'Tones LOW-HIGH-LOW-MID gave base 2825. COBALT override (+1 each) unlocked the vault with 3936.',
  },

  {
    id: 'floorplan',
    number: 3,
    codename: 'MUSEUM FLOORPLAN',
    type: 'FLOORPLAN_PICK',
    brief: 'A patrol guard is sweeping the wing. Combine the map hazards with the driver\'s live patrol audio to pick the one safe, unlocked room.',
    hint: 'Eliminate rooms locked on your map first, then eliminate every room the guard arms, occupies, or reports active.',
    channels: [
      {
        id: 'ch1',
        label: 'Play Intercept',
        sublabel: 'Guard Radio • 20s',
        segments: [
          { type: 'static', duration: 0.35 },
          { type: 'footsteps', count: 4, intervalMs: 280 },
          {
            type: 'speech',
            rate: 0.96,
            pitch: 0.92,
            text: "Control, Unit 7. I'm locking down the Rotunda behind me. Motion sensor is now armed there.",
          },
          { type: 'chime', kind: 'keycard' },
          { type: 'footsteps', count: 3, intervalMs: 280 },
          {
            type: 'speech',
            rate: 0.95,
            pitch: 0.92,
            text: "Walking east past the Sculpture Hall lasers, taking the south corridor into the Tapestry Room. I'll hold position here in Tapestry. Also, maintenance just triggered the Courtyard floodlights—stay clear of the Courtyard.",
          },
          { type: 'static', duration: 0.35 },
        ],
        transcript: '[STEPS] "Locking down the Rotunda—motion sensor armed." [KEYCARD + STEPS] "Past Sculpture Hall lasers into Tapestry Room. Holding position in Tapestry. Courtyard floodlights triggered."',
      },
    ],
    intel: {
      rooms: [
        { id: 'A', name: 'Rotunda', status: 'LASERS OFF', hazard: false, doors: 'E → B, S → D' },
        { id: 'B', name: 'Sculpture Hall', status: 'LASER GRID ON', hazard: true, doors: 'W → A, E → C, S → E' },
        { id: 'C', name: 'Jade Vault', status: 'LASERS OFF', hazard: false, doors: 'W → B, S → F' },
        { id: 'D', name: 'Armory', status: 'KEYPAD LOCKED', hazard: true, doors: 'N → A, E → E' },
        { id: 'E', name: 'Tapestry Room', status: 'LASERS OFF', hazard: false, doors: 'N → B, W → D, E → F' },
        { id: 'F', name: 'Courtyard', status: 'LASERS OFF', hazard: false, doors: 'N → C, W → E' },
      ],
    },
    solution: 'C',
    debrief: 'B (Lasers) & D (Locked) were blocked on the map; A (Motion), E (Guard), & F (Floodlights) were compromised on radio. Only C (Jade Vault) was safe.',
  },

  {
    id: 'scramble',
    number: 4,
    codename: 'SIGNAL SCRAMBLE',
    type: 'CIPHER_3',
    brief: 'An extraction chopper is broadcasting a 3-part abort code: a Morse prefix, a NATO callsign, and a weather protocol.',
    hint: 'Ask the driver to count the LONG (dah) vs SHORT (dit) beeps in the Morse signal, plus the two spoken codewords.',
    channels: [
      {
        id: 'ch1',
        label: 'Play Intercept',
        sublabel: 'Chopper Comms • 16s',
        segments: [
          { type: 'static', duration: 0.35 },
          { type: 'morse', code: '-..', freq: 760 },
          { type: 'pause', ms: 550 },
          {
            type: 'speech',
            rate: 0.96,
            pitch: 1.04,
            text: 'Chopper Six to Base, confirming callsign Victor on approach. Repeat, Victor.',
          },
          { type: 'pause', ms: 350 },
          {
            type: 'speech',
            rate: 0.94,
            pitch: 0.95,
            text: 'Visibility zero. Switching to Ember protocol for landing.',
          },
          { type: 'static', duration: 0.35 },
        ],
        transcript: 'Morse: "— • •" (LONG-SHORT-SHORT) → "Confirming callsign Victor... Switching to Ember protocol."',
      },
    ],
    intel: {
      part1Title: '1. MORSE PREFIX → LETTER',
      part1: [
        { pattern: '• —', label: 'dit-dah', value: 'X' },
        { pattern: '— •', label: 'dah-dit', value: 'K' },
        { pattern: '• • —', label: 'dit-dit-dah', value: 'M' },
        { pattern: '— • •', label: 'dah-dit-dit', value: 'R' },
      ],
      part2Title: '2. CALLSIGN → BAND',
      part2: [
        { key: 'SIERRA', value: '4' },
        { key: 'TANGO', value: '7' },
        { key: 'VICTOR', value: '2' },
        { key: 'ZULU', value: '9' },
      ],
      part3Title: '3. WEATHER → SUFFIX',
      part3: [
        { key: 'FROST', value: '0' },
        { key: 'STORM', value: '5' },
        { key: 'EMBER', value: '8' },
        { key: 'SHADOW', value: '3' },
      ],
    },
    solution: 'R28',
    debrief: 'Morse —•• (R) + Callsign VICTOR (2) + Weather EMBER (8) produced abort code R28.',
  },

  {
    id: 'extraction',
    number: 5,
    codename: 'FINAL EXTRACTION',
    type: 'EXTRACTION_LOCK',
    brief: 'Final op. Switch between your 3 intel tabs while the driver intercepts BOTH radio channels to assemble the 4-character extraction lock.',
    hint: 'CH-1 identifies the Route on Timetable → Prefix on Keypad. CH-2 gives the Beacon count on Manifest → Suffix + spoken final digit.',
    channels: [
      {
        id: 'ch1',
        label: 'Play CH-1: Dispatch',
        sublabel: 'Route & Escort • 11s',
        segments: [
          { type: 'static', duration: 0.3 },
          {
            type: 'speech',
            rate: 0.95,
            pitch: 1.0,
            text: 'All units, target package is the Encrypted Drives with the 2-Van escort. Confirm departure route.',
          },
          { type: 'static', duration: 0.3 },
        ],
        transcript: 'CH-1: "Target package is the Encrypted Drives with the 2-Van escort."',
      },
      {
        id: 'ch2',
        label: 'Play CH-2: Convoy',
        sublabel: 'Beacons & Gate Pin • 11s',
        segments: [
          { type: 'static', duration: 0.3 },
          { type: 'beeps', count: 3, freq: 880, ms: 210, gapMs: 300 },
          { type: 'pause', ms: 400 },
          {
            type: 'speech',
            rate: 0.94,
            pitch: 0.9,
            text: 'Convoy moving. Gate pin ends with 9. Repeat, final digit 9.',
          },
          { type: 'static', duration: 0.3 },
        ],
        transcript: 'CH-2: [3 BEACON BEEPS] "Convoy moving. Gate pin ends with 9."',
      },
    ],
    intel: {
      timetable: [
        { time: '02:00', route: 'NORTH', cargo: 'Gold Bullion', escort: '2 Vans' },
        { time: '02:15', route: 'EAST', cargo: 'Encrypted Drives', escort: '1 Van' },
        { time: '02:30', route: 'SOUTH', cargo: 'Diplomatic Pouch', escort: '3 Vans' },
        { time: '02:45', route: 'WEST', cargo: 'Encrypted Drives', escort: '2 Vans' },
      ],
      keypadPrefixes: [
        { route: 'NORTH', prefix: '19' },
        { route: 'EAST', prefix: '42' },
        { route: 'SOUTH', prefix: '77' },
        { route: 'WEST', prefix: '64' },
      ],
      manifestSuffixes: [
        { beacons: '1 Beacon', suffix: 'A' },
        { beacons: '2 Beacons', suffix: 'C' },
        { beacons: '3 Beacons', suffix: 'F' },
        { beacons: '4 Beacons', suffix: 'X' },
      ],
    },
    solution: '649F',
    debrief: 'Encrypted Drives + 2 Vans = 02:45 WEST (Prefix 64). 3 Beacons (Suffix F) + final digit 9 = 649F.',
  },
];
