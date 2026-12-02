import { SPECTRA } from './spectra.js';
import { createDial, scoreGuess } from './dial.js';
import {
  unlockAudio,
  isSpeechSupported,
  whisperToDriver,
  speakAudioCheck,
  stopSpeech,
  playLockChime,
  playResultChime,
} from './audio.js';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function h(tag, attrsOrChild, ...children) {
  const [tagName, ...classes] = tag.split('.');
  const el = document.createElement(tagName);
  const isNode = (v) =>
    typeof Node !== 'undefined' ? v instanceof Node : Boolean(v && typeof v === 'object' && 'nodeType' in v);
  const isAttrs =
    attrsOrChild != null &&
    typeof attrsOrChild === 'object' &&
    !Array.isArray(attrsOrChild) &&
    !isNode(attrsOrChild);

  const attrs = isAttrs ? attrsOrChild : {};
  const allChildren = isAttrs ? children : [attrsOrChild, ...children];

  if (classes.length > 0) {
    el.className = classes.join(' ');
  }

  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'className') {
      el.className = el.className ? `${el.className} ${v}` : v;
    } else if (k.startsWith('on') && typeof v === 'function') {
      el.addEventListener(k.slice(2).toLowerCase(), v);
    } else if (k === 'disabled') {
      el.disabled = Boolean(v);
    } else {
      el.setAttribute(k, String(v));
    }
  }
  for (const ch of allChildren.flat()) {
    if (ch == null || ch === false) continue;
    el.append(typeof ch === 'string' || typeof ch === 'number' ? document.createTextNode(String(ch)) : ch);
  }
  return el;
}

function getCoopRating(avgPts) {
  if (avgPts >= 3.2) return { title: 'Telepathic Co-Pilots', badge: '🔮' };
  if (avgPts >= 2.4) return { title: 'Same Wavelength', badge: '📡' };
  if (avgPts >= 1.6) return { title: 'Scenic Detour', badge: '🗺️' };
  if (avgPts >= 0.8) return { title: 'Different Radio Stations', badge: '📻' };
  return { title: 'Two Separate Cars', badge: '🚗' };
}

export function mountRoadWavelength(root, options = {}) {
  const { onExit = null } = options;

  const state = {
    screen: 'setup', // 'setup' | 'play' | 'summary'
    turnMode: 'alternating', // 'alternating' | 'driver' | 'passenger'
    lengthMode: '10', // '10' | 'endless'
    deck: [],
    round: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    history: [],
    audioCheckStatus: null, // null | 'speaking' | 'ok' | 'err'
    audioCheckError: '',
    turn: null,
  };

  let dialInstance = null;

  function nextRole(roundNum) {
    if (state.turnMode === 'driver') return 'driver';
    if (state.turnMode === 'passenger') return 'passenger';
    return roundNum % 2 === 1 ? 'passenger' : 'driver';
  }

  function drawSpectrum() {
    if (state.deck.length === 0) {
      state.deck = shuffle(SPECTRA);
    }
    return state.deck.pop();
  }

  function startTrip() {
    unlockAudio();
    stopSpeech();
    state.deck = shuffle(SPECTRA);
    state.round = 0;
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.history = [];
    state.screen = 'play';
    startNextRound();
  }

  function startNextRound() {
    stopSpeech();
    state.round += 1;
    const [left, right] = drawSpectrum();
    const role = nextRole(state.round);
    state.turn = {
      role,
      left,
      right,
      target: Math.floor(Math.random() * 100) + 1,
      guess: 50,
      phase: 'clue', // 'clue' | 'reveal'
      whispered: false,
      speaking: false,
      audioError: null,
      result: null,
    };
    render();
  }

  function triggerWhisper() {
    if (!state.turn || state.turn.role !== 'driver') return;
    unlockAudio();
    const t = state.turn;
    t.audioError = null;
    t.speaking = true;
    t.whispered = true;
    renderWhisperStatusOnly();

    whisperToDriver({
      left: t.left,
      right: t.right,
      target: t.target,
      onStart: () => {
        if (state.turn !== t) return;
        t.speaking = true;
        renderWhisperStatusOnly();
      },
      onEnd: () => {
        if (state.turn !== t) return;
        t.speaking = false;
        renderWhisperStatusOnly();
      },
      onError: (msg) => {
        if (state.turn !== t) return;
        t.speaking = false;
        t.audioError = msg || 'Could not play audio.';
        renderWhisperStatusOnly();
      },
    });
  }

  function lockInGuess() {
    const t = state.turn;
    if (!t || t.phase !== 'clue') return;
    unlockAudio();
    stopSpeech();
    t.speaking = false;

    const res = scoreGuess(t.guess, t.target);
    t.result = res;
    t.phase = 'reveal';

    state.score += res.points;
    if (res.points >= 1) {
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    } else {
      state.streak = 0;
    }

    state.history.push({
      round: state.round,
      left: t.left,
      right: t.right,
      target: t.target,
      guess: t.guess,
      points: res.points,
      label: res.label,
      role: t.role,
    });

    playLockChime();
    setTimeout(() => playResultChime(res.points), 140);
    render();
  }

  function finishTrip() {
    stopSpeech();
    state.screen = 'summary';
    render();
  }

  function runAudioCheck() {
    unlockAudio();
    state.audioCheckStatus = 'speaking';
    state.audioCheckError = '';
    render();

    speakAudioCheck({
      onStart: () => {
        state.audioCheckStatus = 'speaking';
        render();
      },
      onEnd: () => {
        state.audioCheckStatus = 'ok';
        render();
      },
      onError: (msg) => {
        state.audioCheckStatus = 'err';
        state.audioCheckError = msg || 'Speech synthesis unavailable.';
        render();
      },
    });
  }

  // Lightweight partial update for whisper button so we don't interrupt dial dragging
  function renderWhisperStatusOnly() {
    const btn = root.querySelector('[data-whisper-btn]');
    const status = root.querySelector('[data-whisper-status]');
    const t = state.turn;
    if (!t) return;
    if (btn) {
      btn.textContent = t.speaking
        ? '🔊 Whispering to Driver…'
        : t.whispered
          ? '🔊 Replay Whisper'
          : '🎧 Whisper to Driver';
      btn.classList.toggle('is-speaking', t.speaking);
    }
    if (status) {
      if (t.audioError) {
        status.textContent = `⚠️ ${t.audioError}`;
        status.className = 'rw-whisper-note is-err';
      } else if (t.speaking) {
        status.textContent = 'Playing privately in driver’s earbud…';
        status.className = 'rw-whisper-note is-live';
      } else if (t.whispered) {
        status.textContent = 'Driver heard the target. Tap Replay anytime.';
        status.className = 'rw-whisper-note';
      } else {
        status.textContent = 'Tap when driver has one earbud in.';
        status.className = 'rw-whisper-note';
      }
    }
  }

  function renderSetup() {
    const speechOk = isSpeechSupported();

    const audioBtnText =
      state.audioCheckStatus === 'speaking'
        ? '🔊 Playing Earbud Check…'
        : state.audioCheckStatus === 'ok'
          ? '✅ Earbud Check Passed (Tap to Retest)'
          : '🎧 Test Earbud Audio';

    return h(
      'div.rw-shell',
      h(
        'header.rw-hero',
        h('div.rw-logo-badge', '🛣️ ROADTRIP WAVELENGTH'),
        h('h1.rw-title', 'Two Minds. One Earbud.'),
        h(
          'p.rw-subtitle',
          'Passenger holds the phone. Driver wears one earbud. Give clues aloud and tune the dial together.',
        ),
      ),

      h(
        'section.rw-card',
        h('div.rw-section-label', '1. Earbud Audio Check'),
        h(
          'p.rw-help',
          'Connect one earbud for the driver so they can hear secret targets privately without looking at the screen.',
        ),
        h(
          'button',
          {
            type: 'button',
            className: `rw-btn rw-btn-audio ${state.audioCheckStatus === 'speaking' ? 'is-speaking' : ''}`,
            onclick: runAudioCheck,
          },
          audioBtnText,
        ),
        !speechOk &&
          h(
            'p.rw-warn',
            '⚠️ Web Speech API is unavailable in this browser. Passenger Clue-Giver mode still works fully!',
          ),
        state.audioCheckStatus === 'err' &&
          h('p.rw-warn', `⚠️ ${state.audioCheckError}`),
      ),

      h(
        'section.rw-card',
        h('div.rw-section-label', '2. Turn Mode'),
        h(
          'div.rw-seg-grid',
          [
            { id: 'alternating', title: 'Alternating', sub: 'Take turns giving clues' },
            { id: 'driver', title: 'Driver Clues', sub: 'Always Whisper to Driver' },
            { id: 'passenger', title: 'Passenger Clues', sub: 'Always on-screen target' },
          ].map((opt) =>
            h(
              'button',
              {
                type: 'button',
                className: `rw-seg-btn ${state.turnMode === opt.id ? 'is-active' : ''}`,
                onclick: () => {
                  state.turnMode = opt.id;
                  render();
                },
              },
              h('span.rw-seg-title', opt.title),
              h('span.rw-seg-sub', opt.sub),
            ),
          ),
        ),
        h('div.rw-section-label', { style: 'margin-top: 16px;' }, '3. Trip Length'),
        h(
          'div.rw-seg-row',
          [
            { id: '10', title: '10 Rounds', sub: 'Quick drive' },
            { id: 'endless', title: 'Endless', sub: 'Open highway' },
          ].map((opt) =>
            h(
              'button',
              {
                type: 'button',
                className: `rw-seg-btn ${state.lengthMode === opt.id ? 'is-active' : ''}`,
                onclick: () => {
                  state.lengthMode = opt.id;
                  render();
                },
              },
              h('span.rw-seg-title', opt.title),
              h('span.rw-seg-sub', opt.sub),
            ),
          ),
        ),
      ),

      h(
        'div.rw-actions',
        h(
          'button',
          {
            type: 'button',
            className: 'rw-btn rw-btn-primary',
            onclick: startTrip,
          },
          'Start Roadtrip →',
        ),
        onExit &&
          h(
            'button',
            {
              type: 'button',
              className: 'rw-btn rw-btn-ghost',
              onclick: () => {
                stopSpeech();
                onExit();
              },
            },
            'Back to Party Hall Lobby',
          ),
      ),
    );
  }

  function renderPlay() {
    const t = state.turn;
    const isDriverClue = t.role === 'driver';
    const isReveal = t.phase === 'reveal';
    const roundLabel =
      state.lengthMode === '10' ? `Round ${state.round} / 10` : `Round ${state.round}`;

    // Build or update dial
    const showTargetOnDial = isReveal || !isDriverClue;
    if (!dialInstance) {
      dialInstance = createDial({
        guess: t.guess,
        target: showTargetOnDial ? t.target : null,
        showTarget: showTargetOnDial,
        interactive: !isReveal,
        onChange: (val) => {
          if (state.turn) state.turn.guess = val;
        },
      });
    } else {
      dialInstance.update({
        guess: t.guess,
        target: showTargetOnDial ? t.target : null,
        showTarget: showTargetOnDial,
        interactive: !isReveal,
      });
    }

    const isLastRound = state.lengthMode === '10' && state.round >= 10;

    return h(
      'div.rw-shell',
      // Top HUD
      h(
        'header.rw-hud',
        h('div.rw-hud-pill', roundLabel),
        h(
          'div.rw-hud-stats',
          h('span.rw-stat', `⭐ ${state.score} pts`),
          h('span.rw-stat', `🔥 ${state.streak}`),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'rw-hud-end',
            onclick: finishTrip,
          },
          'End Trip',
        ),
      ),

      // Role Banner
      h(
        'div',
        { className: `rw-role-banner ${isDriverClue ? 'is-driver' : 'is-passenger'}` },
        h(
          'div.rw-role-top',
          h(
            'span.rw-role-badge',
            isDriverClue ? '🎧 DRIVER CLUE-GIVER' : '📱 PASSENGER CLUE-GIVER',
          ),
          isDriverClue && !isReveal
            ? h('span.rw-spoiler-pill', '🔒 SPOILER-SAFE')
            : h('span.rw-target-pill', `🎯 Target: ${t.target}`),
        ),
        h(
          'p.rw-role-desc',
          isReveal
            ? `Target was ${t.target}. You dialed ${t.guess} (off by ${t.result.diff}).`
            : isDriverClue
              ? 'Target is hidden! Whisper it to the driver’s earbud, then dial their clue.'
              : 'Give a clue aloud for this target. Slide the dial to the driver’s guess!',
        ),
      ),

      // Spectrum Card
      h(
        'div.rw-spectrum-card',
        h(
          'div.rw-spectrum-side.is-left',
          h('span.rw-spectrum-arrow', '← 1'),
          h('span.rw-spectrum-text', t.left),
        ),
        h('div.rw-spectrum-divider'),
        h(
          'div.rw-spectrum-side.is-right',
          h('span.rw-spectrum-arrow', '100 →'),
          h('span.rw-spectrum-text', t.right),
        ),
      ),

      // Whisper to Driver controls (only during Driver Clue-Giver clue phase)
      isDriverClue &&
        !isReveal &&
        h(
          'div.rw-whisper-box',
          h(
            'button',
            {
              type: 'button',
              'data-whisper-btn': 'true',
              className: `rw-btn rw-btn-whisper ${t.speaking ? 'is-speaking' : ''}`,
              onclick: triggerWhisper,
            },
            t.speaking
              ? '🔊 Whispering to Driver…'
              : t.whispered
                ? '🔊 Replay Whisper'
                : '🎧 Whisper to Driver',
          ),
          h(
            'div',
            {
              'data-whisper-status': 'true',
              className: `rw-whisper-note ${t.audioError ? 'is-err' : t.speaking ? 'is-live' : ''}`,
            },
            t.audioError
              ? `⚠️ ${t.audioError}`
              : t.speaking
                ? 'Playing privately in driver’s earbud…'
                : t.whispered
                  ? 'Driver heard the target. Tap Replay anytime.'
                  : 'Tap when driver has one earbud in.',
          ),
        ),

      // Semicircular Dial
      dialInstance.el,

      // Reveal Result Banner OR Lock-In Button
      isReveal
        ? h(
            'div.rw-reveal-box',
            h(
              'div',
              { className: `rw-result-badge ${t.result.badgeClass}` },
              h('span.rw-result-label', t.result.label),
              h('span.rw-result-pts', `+${t.result.points} pts`),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'rw-btn rw-btn-primary',
                onclick: isLastRound ? finishTrip : startNextRound,
              },
              isLastRound ? 'View Trip Summary →' : 'Next Round →',
            ),
          )
        : h(
            'div.rw-actions',
            h(
              'button',
              {
                type: 'button',
                className: 'rw-btn rw-btn-primary',
                onclick: lockInGuess,
              },
              isDriverClue ? 'Lock In & Reveal Target' : 'Lock In & Score',
            ),
          ),
    );
  }

  function renderSummary() {
    const roundsPlayed = state.history.length;
    const avg = roundsPlayed > 0 ? state.score / roundsPlayed : 0;
    const rating = getCoopRating(avg);

    return h(
      'div.rw-shell',
      h(
        'header.rw-hero',
        h('div.rw-summary-icon', rating.badge),
        h('h1.rw-title', rating.title),
        h('p.rw-subtitle', `Trip complete after ${roundsPlayed} round${roundsPlayed === 1 ? '' : 's'}.`),
      ),

      h(
        'section.rw-summary-stats',
        h(
          'div.rw-stat-box',
          h('div.rw-stat-big', String(state.score)),
          h('div.rw-stat-cap', 'Total Score'),
        ),
        h(
          'div.rw-stat-box',
          h('div.rw-stat-big', `${state.bestStreak} 🔥`),
          h('div.rw-stat-cap', 'Best Streak'),
        ),
        h(
          'div.rw-stat-box',
          h('div.rw-stat-big', avg.toFixed(1)),
          h('div.rw-stat-cap', 'Avg / Round'),
        ),
      ),

      roundsPlayed > 0 &&
        h(
          'section.rw-card',
          h('div.rw-section-label', 'Round Log'),
          h(
            'div.rw-history-list',
            state.history.map((item) =>
              h(
                'div.rw-history-row',
                h(
                  'div.rw-history-main',
                  h('span.rw-history-role', item.role === 'driver' ? '🎧' : '📱'),
                  h('span.rw-history-spec', `${item.left} ↔ ${item.right}`),
                ),
                h(
                  'div.rw-history-meta',
                  h('span', `Target ${item.target} · Dial ${item.guess}`),
                  h('span.rw-history-pts', `+${item.points}`),
                ),
              ),
            ),
          ),
        ),

      h(
        'div.rw-actions',
        h(
          'button',
          {
            type: 'button',
            className: 'rw-btn rw-btn-primary',
            onclick: startTrip,
          },
          '↻ Play Again',
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'rw-btn rw-btn-ghost',
            onclick: () => {
              state.screen = 'setup';
              render();
            },
          },
          'Change Mode / Settings',
        ),
        onExit &&
          h(
            'button',
            {
              type: 'button',
              className: 'rw-btn rw-btn-ghost',
              onclick: onExit,
            },
            'Back to Party Hall Lobby',
          ),
      ),
    );
  }

  function render() {
    if (state.screen !== 'play') {
      dialInstance = null;
    }
    let view;
    if (state.screen === 'setup') view = renderSetup();
    else if (state.screen === 'play') view = renderPlay();
    else view = renderSummary();
    root.replaceChildren(view);
  }

  render();

  return {
    destroy() {
      stopSpeech();
    },
  };
}
