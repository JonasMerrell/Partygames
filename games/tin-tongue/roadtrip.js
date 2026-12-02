import { WORDS } from './words.js';
import { robot } from './art.js';

const app = document.getElementById('app');
const muteBtn = document.getElementById('mute-btn');

// ---------- Card Deck Builder (reuses words.js) ----------
const easyPool = WORDS.filter((w) => w.points === 1);
const hardPool = WORDS.filter((w) => w.points === 3);

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createDeck() {
  let easy = shuffle(easyPool);
  let hard = shuffle(hardPool);
  return {
    draw() {
      if (!easy.length) easy = shuffle(easyPool);
      if (!hard.length) hard = shuffle(hardPool);
      return {
        easy: easy.pop().word,
        hard: hard.pop().word,
      };
    },
  };
}

// ---------- Web Audio & Speech Synthesis ----------
let audioCtx = null;
let sfxMuted = false;

function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', gainVal = 0.14, delay = 0) {
  if (sfxMuted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playEarbudCue() {
  // Subtle two-note chime before whispering to driver
  playTone(587.33, 0.11, 'sine', 0.1, 0);
  playTone(880, 0.16, 'sine', 0.11, 0.09);
}

function playScoreSfx(points) {
  if (points >= 3) {
    playTone(523.25, 0.12, 'triangle', 0.15, 0);
    playTone(659.25, 0.12, 'triangle', 0.15, 0.09);
    playTone(783.99, 0.18, 'triangle', 0.16, 0.18);
    playTone(1046.5, 0.25, 'triangle', 0.16, 0.27);
  } else {
    playTone(659.25, 0.12, 'triangle', 0.14, 0);
    playTone(880, 0.18, 'triangle', 0.14, 0.09);
  }
}

function playBonkSfx() {
  if (sfxMuted) return;
  // Funny robot voice-chip glitch + descending klaxon
  const ctx = ensureAudio();
  if (ctx) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.34);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
    playTone(150, 0.14, 'square', 0.12, 0.14);
  }
  try {
    const wav = new Audio('./audio/spring_boing_klaxon.wav');
    wav.volume = 0.55;
    wav.play().catch(() => {});
  } catch {}
}

function playTickSfx() {
  playTone(920, 0.05, 'square', 0.06, 0);
}

function playBuzzerSfx() {
  playTone(220, 0.22, 'sawtooth', 0.16, 0);
  playTone(165, 0.36, 'sawtooth', 0.18, 0.2);
}

let speechTimeoutId = null;
let speechSeq = 0;
let bonkTimeoutId = null;

function stopSpeech() {
  speechSeq += 1;
  if (speechTimeoutId) {
    clearTimeout(speechTimeoutId);
    speechTimeoutId = null;
  }
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function scheduleSpeech(text, { onStart, onDone, onError } = {}) {
  stopSpeech();
  const seq = speechSeq;
  speechTimeoutId = setTimeout(() => {
    speechTimeoutId = null;
    if (seq !== speechSeq) return;
    if (!('speechSynthesis' in window)) {
      onError?.();
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.96;
    utter.pitch = 1.0;
    utter.volume = 1.0;
    utter.onstart = () => {
      if (seq === speechSeq) onStart?.();
    };
    utter.onend = () => {
      if (seq === speechSeq) onDone?.();
    };
    utter.onerror = (ev) => {
      if (seq !== speechSeq) return;
      if (ev?.error === 'interrupted' || ev?.error === 'canceled') return;
      onError?.();
    };
    window.speechSynthesis.speak(utter);
  }, 220);
}

// ---------- Game State ----------
const state = {
  screen: 'setup', // 'setup' | 'play' | 'turnEnd'
  scoreMode: 'coop', // 'coop' | '1v1'
  turnMode: 'alternate', // 'alternate' | 'driver' | 'passenger'
  timerSeconds: 0, // 0 = Chill / Untimed, 60, 90

  clueGiver: 'driver', // 'driver' | 'passenger'
  coopScore: 0,
  driverScore: 0,
  passengerScore: 0,
  bonks: 0,
  turnPoints: 0,
  turnBonks: 0,
  turnLog: [],

  deck: createDeck(),
  card: null,
  whispered: false,
  revealed: false,
  turnStarted: false,
  timeLeft: 0,
  timerId: null,

  botMood: 'idle',
  bonkFlash: false,
  toast: '',
  audioStatus: '',
};

muteBtn.addEventListener('click', () => {
  sfxMuted = !sfxMuted;
  muteBtn.textContent = sfxMuted ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-label', sfxMuted ? 'Unmute sound effects' : 'Mute sound effects');
});

function clearTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function startTurnTimer() {
  if (!state.timerSeconds || state.timerId) return;
  state.turnStarted = true;
  state.timerId = setInterval(() => {
    state.timeLeft -= 1;
    if (state.timeLeft > 0 && state.timeLeft <= 10) {
      playTickSfx();
    }
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      clearTimer();
      stopSpeech();
      playBuzzerSfx();
      state.screen = 'turnEnd';
    }
    render();
  }, 1000);
}

function beginTurn(giver) {
  clearTimer();
  stopSpeech();
  if (bonkTimeoutId) { clearTimeout(bonkTimeoutId); bonkTimeoutId = null; }
  state.bonkFlash = false;
  state.clueGiver = giver;
  state.turnPoints = 0;
  state.turnBonks = 0;
  state.turnLog = [];
  state.card = state.deck.draw();
  state.whispered = false;
  state.revealed = false;
  state.timeLeft = state.timerSeconds;
  state.turnStarted = state.timerSeconds === 0;
  state.botMood = 'idle';
  state.toast = '';
  state.screen = 'play';
  render();
}

function nextCard() {
  stopSpeech();
  state.card = state.deck.draw();
  state.whispered = false;
  state.revealed = false;
  state.botMood = 'idle';
  render();
}

function addPoints(delta) {
  if (state.scoreMode === 'coop') {
    state.coopScore += delta;
  } else if (state.clueGiver === 'driver') {
    state.driverScore += delta;
  } else {
    state.passengerScore += delta;
  }
  state.turnPoints += delta;
}

function handleScore(pts) {
  ensureAudio();
  if (state.timerSeconds > 0 && !state.turnStarted) {
    startTurnTimer();
  }
  playScoreSfx(pts);
  addPoints(pts);
  const label = pts === 3 ? state.card.hard : state.card.easy;
  state.turnLog.push({ word: label, pts, status: 'got' });
  state.toast = `+${pts} pt${pts > 1 ? 's' : ''}! (${state.card.easy} / ${state.card.hard})`;
  nextCard();
}

function handleSkip() {
  ensureAudio();
  if (state.timerSeconds > 0 && !state.turnStarted) {
    startTurnTimer();
  }
  state.turnLog.push({ word: state.card.easy, pts: 0, status: 'skip' });
  state.toast = `Skipped: ${state.card.easy} / ${state.card.hard}`;
  nextCard();
}

function handleBonk() {
  ensureAudio();
  playBonkSfx();
  addPoints(-1);
  state.bonks += 1;
  state.turnBonks += 1;
  state.botMood = 'glitch';
  state.bonkFlash = true;
  state.toast = '⚡ BONK! Multi-syllable slip! (-1 pt)';
  if (bonkTimeoutId) clearTimeout(bonkTimeoutId);
  render();
  bonkTimeoutId = setTimeout(() => {
    bonkTimeoutId = null;
    state.bonkFlash = false;
    if (state.botMood === 'glitch') state.botMood = 'idle';
    render();
  }, 750);
}

function handleWhisper() {
  ensureAudio();
  if (state.timerSeconds > 0 && !state.turnStarted) {
    startTurnTimer();
  }
  playEarbudCue();
  state.whispered = true;
  state.botMood = 'talk';
  const phrase = `One point: ${state.card.easy}. Three points: ${state.card.hard}.`;
  state.toast = '🎧 Whispering card to Driver’s earbud…';
  render();

  scheduleSpeech(phrase, {
    onStart: () => {
      state.botMood = 'talk';
    },
    onDone: () => {
      state.botMood = 'idle';
      state.toast = '🎧 Whispered! Listen for multi-syllable slips.';
      render();
    },
    onError: () => {
      state.botMood = 'idle';
      state.toast = 'Speech synthesis unavailable on this browser.';
      render();
    },
  });
}

function swapClueGiver() {
  const next = state.clueGiver === 'driver' ? 'passenger' : 'driver';
  beginTurn(next);
}

// ---------- Rendering ----------
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (v !== false && v != null) {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function renderBot(color, mood) {
  const wrap = document.createElement('div');
  wrap.innerHTML = robot(color, mood);
  return wrap.firstElementChild;
}

function renderSetup() {
  const hero = el('section', { class: 'tt-rt-hero' },
    renderBot('#ffb84d', state.botMood),
    el('div', {},
      el('h1', {}, 'Tin ', el('span', {}, 'Tongue')),
      el('p', {}, 'Road Trip Mode · 1 Phone + Driver Earbud. One-syllable clues only — tap BONK if anyone slips!')
    )
  );

  const scorePanel = el('section', { class: 'tt-rt-panel' },
    el('div', { class: 'tt-rt-label' }, 'Score Tracking'),
    el('div', { class: 'tt-rt-seg tt-rt-seg-2' },
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.scoreMode === 'coop' ? 'active' : ''}`,
        onclick: () => { state.scoreMode = 'coop'; render(); },
      }, '🤝 Co-op Team'),
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.scoreMode === '1v1' ? 'active' : ''}`,
        onclick: () => { state.scoreMode = '1v1'; render(); },
      }, '⚔️ 1v1 Duel')
    ),
    el('div', { class: 'tt-rt-label' }, 'Turn Mode'),
    el('div', { class: 'tt-rt-seg tt-rt-seg-3' },
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.turnMode === 'alternate' ? 'active' : ''}`,
        onclick: () => { state.turnMode = 'alternate'; render(); },
      }, '🔄 Alternating'),
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.turnMode === 'driver' ? 'active' : ''}`,
        onclick: () => { state.turnMode = 'driver'; render(); },
      }, '🎧 Driver Clues'),
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.turnMode === 'passenger' ? 'active' : ''}`,
        onclick: () => { state.turnMode = 'passenger'; render(); },
      }, '📱 Passenger Clues')
    ),
    el('div', { class: 'tt-rt-label' }, 'Timer (Road-Safe Pacing)'),
    el('div', { class: 'tt-rt-seg tt-rt-seg-3' },
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.timerSeconds === 0 ? 'active' : ''}`,
        onclick: () => { state.timerSeconds = 0; render(); },
      }, '∞ Chill'),
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.timerSeconds === 60 ? 'active' : ''}`,
        onclick: () => { state.timerSeconds = 60; render(); },
      }, '⏱ 60s'),
      el('button', {
        type: 'button',
        class: `tt-rt-opt ${state.timerSeconds === 90 ? 'active' : ''}`,
        onclick: () => { state.timerSeconds = 90; render(); },
      }, '⏱ 90s')
    )
  );

  const audioPanel = el('section', { class: 'tt-rt-panel tt-rt-audio-box' },
    el('div', { class: 'tt-rt-label' }, 'Earbud Audio Check'),
    el('p', { class: 'tt-rt-note' },
      'Driver wears 1 earbud so the phone can whisper secret cards privately while the Passenger holds the phone and guards the BONK button.'
    ),
    el('button', {
      type: 'button',
      class: 'tt-rt-btn tt-rt-btn-cyan',
      onclick: () => {
        ensureAudio();
        playEarbudCue();
        state.botMood = 'talk';
        state.audioStatus = 'Testing voice chip…';
        render();
        scheduleSpeech('Beep boop. Voice chip ready. One syllable words only!', {
          onStart: () => { state.botMood = 'talk'; },
          onDone: () => {
            state.botMood = 'idle';
            state.audioStatus = '✅ Earbud whisper working!';
            render();
          },
          onError: () => {
            state.botMood = 'idle';
            state.audioStatus = '⚠️ Speech synthesis unavailable on this browser.';
            render();
          },
        });
      },
    }, '🎧 Test Earbud Whisper'),
    state.audioStatus && el('p', { class: 'tt-rt-note' }, state.audioStatus)
  );

  const startBtn = el('button', {
    type: 'button',
    class: 'tt-rt-btn tt-rt-btn-primary',
    onclick: () => {
      ensureAudio();
      state.coopScore = 0;
      state.driverScore = 0;
      state.passengerScore = 0;
      state.bonks = 0;
      const firstGiver = state.turnMode === 'passenger' ? 'passenger' : 'driver';
      beginTurn(firstGiver);
    },
  }, '🚗 Start Road Trip');

  app.replaceChildren(hero, scorePanel, audioPanel, startBtn);
}

function renderHud() {
  const isDriver = state.clueGiver === 'driver';
  const scorePills = state.scoreMode === 'coop'
    ? [
        el('div', { class: `tt-rt-pill ${isDriver ? 'active-driver' : 'active-passenger'}` },
          el('span', { class: 'tt-rt-pill-lbl' }, 'Team Score'),
          el('span', { class: 'tt-rt-pill-val' }, String(state.coopScore))
        ),
      ]
    : [
        el('div', { class: `tt-rt-pill ${isDriver ? 'active-driver' : ''}` },
          el('span', { class: 'tt-rt-pill-lbl' }, '🎧 Driver'),
          el('span', { class: 'tt-rt-pill-val' }, String(state.driverScore))
        ),
        el('div', { class: `tt-rt-pill ${!isDriver ? 'active-passenger' : ''}` },
          el('span', { class: 'tt-rt-pill-lbl' }, '📱 Pass.'),
          el('span', { class: 'tt-rt-pill-val' }, String(state.passengerScore))
        ),
      ];

  scorePills.push(
    el('div', { class: 'tt-rt-pill bonk-pill' },
      el('span', { class: 'tt-rt-pill-lbl' }, '⚡ Bonks'),
      el('span', { class: 'tt-rt-pill-val' }, String(state.bonks))
    )
  );

  const timerText = state.timerSeconds === 0 ? '∞ CHILL' : `${state.timeLeft}s`;
  const urgent = state.timerSeconds > 0 && state.turnStarted && state.timeLeft <= 10;

  return el('div', { class: 'tt-rt-hud' },
    el('div', { class: 'tt-rt-scores' }, scorePills),
    el('div', { class: `tt-rt-timer ${urgent ? 'urgent' : ''}` }, timerText)
  );
}

function renderPlay() {
  const isDriver = state.clueGiver === 'driver';
  const botColor = isDriver ? '#ffb84d' : '#4dd8ff';

  const roleBanner = el('div', { class: `tt-rt-role-banner ${state.clueGiver}` },
    el('span', {}, isDriver ? '🎧 DRIVER GIVES CLUES' : '📱 PASSENGER GIVES CLUES'),
    el('span', {}, isDriver ? 'Passenger guesses & bonks' : 'Driver guesses & calls slips')
  );

  let cardContent;
  if (isDriver) {
    // Driver Clue-Giver: Spoiler-safe! Card hidden until passenger reveals it.
    cardContent = [
      renderBot(botColor, state.botMood),
      el('div', { class: 'tt-rt-secret-badge' },
        state.revealed ? '👁 CARD REVEALED' : '🔒 HIDDEN FROM PASSENGER'
      ),
      state.revealed
        ? [
            el('div', { class: 'tt-rt-word-tier' },
              el('div', { class: 'tt-rt-tier-tag' }, '1 Point Word'),
              el('div', { class: 'tt-rt-word-text' }, state.card.easy)
            ),
            el('div', { class: 'tt-rt-word-tier bonus' },
              el('div', { class: 'tt-rt-tier-tag' }, '3 Point Bonus'),
              el('div', { class: 'tt-rt-word-text' }, state.card.hard)
            ),
          ]
        : el('p', { class: 'tt-rt-note' },
            'Tap below to whisper the 1-pt word & 3-pt bonus into the Driver’s earbud.'
          ),
      el('div', { class: 'tt-rt-whisper-row' },
        el('button', {
          type: 'button',
          class: 'tt-rt-btn tt-rt-btn-primary',
          onclick: handleWhisper,
        }, state.whispered ? '🔊 Replay Whisper' : '🎧 Whisper Card to Driver'),
        el('button', {
          type: 'button',
          class: 'tt-rt-btn tt-rt-btn-ghost',
          onclick: () => { state.revealed = !state.revealed; render(); },
        }, state.revealed ? '🙈 Hide' : '👁 Reveal')
      ),
    ];
  } else if (state.timerSeconds > 0 && !state.turnStarted) {
    // Timed Passenger turn waiting to start so timer doesn't tick before ready
    cardContent = [
      renderBot(botColor, 'idle'),
      el('p', { class: 'tt-rt-note' },
        `Passenger gives one-syllable clues from the screen. Ready for ${state.timerSeconds}s?`
      ),
      el('button', {
        type: 'button',
        class: 'tt-rt-btn tt-rt-btn-cyan',
        onclick: () => { ensureAudio(); startTurnTimer(); render(); },
      }, `▶ Start ${state.timerSeconds}s Turn`),
    ];
  } else {
    // Passenger Clue-Giver: Card visible on screen
    cardContent = [
      renderBot(botColor, state.botMood),
      el('div', { class: 'tt-rt-word-tier' },
        el('div', { class: 'tt-rt-tier-tag' }, '1 Point Word'),
        el('div', { class: 'tt-rt-word-text' }, state.card.easy)
      ),
      el('div', { class: 'tt-rt-word-tier bonus' },
        el('div', { class: 'tt-rt-tier-tag' }, '3 Point Bonus'),
        el('div', { class: 'tt-rt-word-text' }, state.card.hard)
      ),
    ];
  }

  const cardEl = el('section', { class: `tt-rt-card ${state.bonkFlash ? 'bonked' : ''}` }, cardContent);

  const waitingPassengerStart = !isDriver && state.timerSeconds > 0 && !state.turnStarted;
  const actions = el('section', { class: 'tt-rt-actions' },
    el('button', {
      type: 'button',
      class: 'tt-rt-btn tt-rt-btn-green',
      disabled: waitingPassengerStart,
      onclick: () => handleScore(1),
    }, '✅ Got 1 pt'),
    el('button', {
      type: 'button',
      class: 'tt-rt-btn tt-rt-btn-gold',
      disabled: waitingPassengerStart,
      onclick: () => handleScore(3),
    }, '🌟 Got 3 pts'),
    el('button', {
      type: 'button',
      class: 'tt-rt-btn tt-rt-btn-red tt-rt-btn-bonk',
      disabled: waitingPassengerStart,
      onclick: handleBonk,
    }, '⚡ BONK! (-1 pt)'),
    el('button', {
      type: 'button',
      class: 'tt-rt-btn tt-rt-btn-ghost',
      disabled: waitingPassengerStart,
      onclick: handleSkip,
    }, '⏭ Skip Card'),
    state.turnMode === 'alternate'
      ? el('button', {
          type: 'button',
          class: 'tt-rt-btn tt-rt-btn-ghost',
          onclick: swapClueGiver,
        }, '🔄 Swap Turns')
      : el('button', {
          type: 'button',
          class: 'tt-rt-btn tt-rt-btn-ghost',
          onclick: () => {
            clearTimer();
            stopSpeech();
            state.screen = 'setup';
            render();
          },
        }, '⚙️ Settings')
  );

  const footer = state.turnMode === 'alternate'
    ? el('div', { class: 'tt-rt-footer-controls' },
        el('button', {
          type: 'button',
          class: 'tt-rt-btn tt-rt-btn-ghost',
          onclick: () => {
            clearTimer();
            stopSpeech();
            state.screen = 'setup';
            render();
          },
        }, '⚙️ Settings'),
        el('button', {
          type: 'button',
          class: 'tt-rt-btn tt-rt-btn-ghost',
          onclick: () => {
            clearTimer();
            stopSpeech();
            state.screen = 'turnEnd';
            render();
          },
        }, '🏁 End Turn')
      )
    : null;

  const nodes = [
    renderHud(),
    roleBanner,
    cardEl,
    el('div', { class: 'tt-rt-toast' }, state.toast),
    actions,
  ];
  if (footer) nodes.push(footer);
  app.replaceChildren(...nodes);
}

function renderTurnEnd() {
  const isDriver = state.clueGiver === 'driver';
  const nextGiver = state.turnMode === 'alternate'
    ? (isDriver ? 'passenger' : 'driver')
    : state.clueGiver;

  const summaryCard = el('section', { class: 'tt-rt-card' },
    renderBot(isDriver ? '#ffb84d' : '#4dd8ff', state.turnPoints > 0 ? 'happy' : 'idle'),
    el('div', { class: 'tt-rt-word-text' }, 'Time’s Up!'),
    el('p', { class: 'tt-rt-note' },
      `${isDriver ? 'Driver' : 'Passenger'} scored ${state.turnPoints} pt${Math.abs(state.turnPoints) === 1 ? '' : 's'} with ${state.turnBonks} bonk${state.turnBonks === 1 ? '' : 's'}.`
    ),
    state.turnLog.length > 0 && el('div', { class: 'tt-rt-summary-list' },
      state.turnLog.map((item) =>
        el('span', { class: `tt-rt-summary-chip ${item.status}` },
          item.status === 'got' ? `${item.word} (+${item.pts})` : `${item.word} (skip)`
        )
      )
    )
  );

  const nextBtn = el('button', {
    type: 'button',
    class: 'tt-rt-btn tt-rt-btn-primary',
    onclick: () => beginTurn(nextGiver),
  }, `▶ Next Turn (${nextGiver === 'driver' ? '🎧 Driver Clues' : '📱 Passenger Clues'})`);

  const setupBtn = el('button', {
    type: 'button',
    class: 'tt-rt-btn tt-rt-btn-ghost',
    onclick: () => { state.screen = 'setup'; render(); },
  }, '⚙️ Back to Setup');

  app.replaceChildren(renderHud(), summaryCard, nextBtn, setupBtn);
}

function render() {
  if (state.screen === 'setup') renderSetup();
  else if (state.screen === 'play') renderPlay();
  else renderTurnEnd();
}

render();
