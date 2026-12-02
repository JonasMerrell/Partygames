import { MISSIONS } from './missions.js';
import { audio } from './audio.js';

const STORAGE_KEY = 'wiretap_campaign_v1';

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : { results: {} };
  } catch {
    return { results: {} };
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors.
  }
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'className') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }
  return node;
}

const state = {
  screen: 'home', // 'home' | 'mission' | 'debrief'
  progress: loadProgress(),
  missionIndex: 0,
  activeChannelId: null,
  audioCheckPlaying: false,

  // Per-mission transient state
  attempts: 0,
  usedHint: false,
  usedTranscript: false,
  confirmTranscript: false,
  feedback: null, // { type: 'error' | 'success', text: string }
  lastStars: 3,

  // Input states
  selectedDossier: null,
  keypadDigits: '',
  selectedRoom: null,
  cipherParts: { p1: null, p2: null, p3: null },
  extractionTab: 'timetable',
  extractionParts: { prefix: null, digit: null, suffix: null },
};

audio.onStateChange = (playing) => {
  if (!playing) {
    state.activeChannelId = null;
    state.audioCheckPlaying = false;
  }
  render();
};

function currentMission() {
  return MISSIONS[state.missionIndex];
}

function startMission(index) {
  audio.stop();
  state.missionIndex = index;
  state.screen = 'mission';
  state.attempts = 0;
  state.usedHint = false;
  state.usedTranscript = false;
  state.confirmTranscript = false;
  state.feedback = null;
  state.selectedDossier = null;
  state.keypadDigits = '';
  state.selectedRoom = null;
  state.cipherParts = { p1: null, p2: null, p3: null };
  state.extractionTab = 'timetable';
  state.extractionParts = { prefix: null, digit: null, suffix: null };
  render();
}

function goHome() {
  audio.stop();
  state.screen = 'home';
  render();
}

async function runAudioCheck() {
  if (state.audioCheckPlaying) {
    audio.stop();
    return;
  }
  state.audioCheckPlaying = true;
  render();
  await audio.playScript([
    { type: 'static', duration: 0.25 },
    { type: 'speech', rate: 0.96, pitch: 1.0, text: 'Wiretap earbud check. If the driver hears this clearly, you are ready to begin.' },
    { type: 'tones', gapMs: 220, items: [{ freq: 440, ms: 160 }, { freq: 880, ms: 160 }] },
  ]);
}

async function toggleChannel(channel) {
  if (state.activeChannelId === channel.id && audio.playing) {
    audio.stop();
    return;
  }
  state.activeChannelId = channel.id;
  state.audioCheckPlaying = false;
  render();
  await audio.playScript(channel.segments);
}

function computeStars() {
  if (state.usedTranscript) return 1;
  if (state.attempts === 0 && !state.usedHint) return 3;
  return 2;
}

function submitAnswer(rawValue) {
  const mission = currentMission();
  const value = String(rawValue || '').trim().toUpperCase();
  if (!value) return;

  if (value === mission.solution.toUpperCase()) {
    audio.stop();
    audio.playUiFeedback('success');
    const stars = computeStars();
    state.lastStars = stars;
    const prev = state.progress.results[mission.id]?.stars || 0;
    state.progress.results[mission.id] = {
      stars: Math.max(prev, stars),
      completedAt: Date.now(),
    };
    saveProgress(state.progress);
    state.screen = 'debrief';
    render();
  } else {
    audio.playUiFeedback('error');
    state.attempts += 1;
    state.feedback = {
      type: 'error',
      text: 'ACCESS DENIED — Intel mismatch. Replay the intercept and verify with the driver.',
    };
    render();
  }
}

function starsString(count) {
  return '★'.repeat(count) + '☆'.repeat(3 - count);
}

function renderTopbar(rightNode) {
  return el('header', { className: 'topbar' },
    el('div', { className: 'brand' }, '🎧 WIRETAP'),
    rightNode
  );
}

function renderHome() {
  const completedCount = MISSIONS.filter((m) => state.progress.results[m.id]).length;
  const totalStars = MISSIONS.reduce((sum, m) => sum + (state.progress.results[m.id]?.stars || 0), 0);

  return el('div', { className: 'stack' },
    renderTopbar(el('span', { className: 'pill accent' }, `${completedCount}/${MISSIONS.length} OPS • ${totalStars}/${MISSIONS.length * 3} ★`)),

    el('section', { className: 'card stack' },
      el('div', { className: 'hero-title' }, 'WIRETAP'),
      el('p', { className: 'muted', style: 'margin:0' },
        'Two-player road-trip spy heist. Keep the phone screen hidden from the driver—every mission requires both players.'
      ),
      el('div', { className: 'role-grid' },
        el('div', { className: 'role-box' },
          el('strong', {}, '📱 PASSENGER'),
          el('span', { className: 'muted' }, 'Reads visual dossiers, maps & codebooks. Controls intercept playback.')
        ),
        el('div', { className: 'role-box' },
          el('strong', {}, '🎧 DRIVER (EARBUD)'),
          el('span', { className: 'muted' }, 'Eyes on the road. Listens to private audio intercepts and relays clues.')
        )
      ),
      el('button', {
        className: `btn-intercept ${state.audioCheckPlaying ? 'playing' : ''}`,
        onclick: runAudioCheck,
      },
        el('div', {},
          el('div', {}, state.audioCheckPlaying ? '⏹ Stop Earbud Check' : '🔊 Test Earbud Audio'),
          el('div', { className: 'intercept-meta' }, state.audioCheckPlaying ? 'TRANSMITTING TO EARBUD...' : 'Verify Bluetooth earbud volume before starting')
        ),
        el('span', { className: 'pill' }, state.audioCheckPlaying ? 'LIVE' : 'CHECK')
      ),
      !audio.isSpeechSupported()
        ? el('div', { className: 'banner hint' },
            'Speech synthesis is unavailable in this browser. Tone/Morse cues still play, and Emergency Transcript Reveal is available in each mission.'
          )
        : null
    ),

    el('section', { className: 'stack' },
      el('div', { className: 'row', style: 'justify-content:space-between; padding: 0 4px;' },
        el('span', { className: 'card-title', style: 'margin:0' }, '5-MISSION CAMPAIGN'),
        completedCount > 0
          ? el('button', {
              className: 'btn-ghost',
              style: 'flex:0; min-height:32px; padding:4px 10px;',
              onclick: () => {
                state.progress = { results: {} };
                saveProgress(state.progress);
                render();
              },
            }, 'Reset')
          : null
      ),
      el('div', { className: 'mission-list' },
        ...MISSIONS.map((m, idx) => {
          const res = state.progress.results[m.id];
          return el('button', {
            className: `mission-item ${res ? 'done' : ''}`,
            onclick: () => startMission(idx),
          },
            el('div', {},
              el('div', { style: 'font-family:var(--mono); font-weight:700; font-size:0.98rem;' },
                `OP 0${m.number} // ${m.codename}`
              ),
              el('div', { className: 'muted', style: 'font-size:0.82rem; margin-top:2px;' },
                res ? 'Completed • Tap to replay' : 'Untimed • Ready for dispatch'
              )
            ),
            res
              ? el('span', { className: 'stars' }, starsString(res.stars))
              : el('span', { className: 'pill accent' }, 'DEPLOY →')
          );
        })
      )
    )
  );
}

function renderInterceptControls(mission) {
  return el('section', { className: 'card stack' },
    el('div', { className: 'row', style: 'justify-content:space-between' },
      el('h2', { className: 'card-title', style: 'margin:0' }, 'EARBUD INTERCEPT'),
      el('span', { className: 'pill' }, 'DRIVER EYES-FREE')
    ),
    el('p', { className: 'muted', style: 'margin:0; font-size:0.86rem;' }, mission.brief),
    ...mission.channels.map((ch) => {
      const isPlaying = state.activeChannelId === ch.id && audio.playing;
      return el('button', {
        className: `btn-intercept ${isPlaying ? 'playing' : ''}`,
        onclick: () => toggleChannel(ch),
      },
        el('div', {},
          el('div', {}, isPlaying ? `⏹ Stop ${ch.id.toUpperCase()}` : `▶ ${ch.label}`),
          el('div', { className: 'intercept-meta' }, isPlaying ? 'TRANSMITTING TO EARBUD...' : ch.sublabel)
        ),
        el('span', { className: 'pill' }, isPlaying ? 'LIVE' : 'REPLAYABLE')
      );
    })
  );
}

function renderMissionIntelAndInput(mission) {
  if (mission.type === 'DOSSIER_PICK') {
    return el('section', { className: 'card stack' },
      el('h2', { className: 'card-title' }, 'SUSPECT DOSSIERS'),
      el('div', { className: 'dossier-grid' },
        ...mission.intel.suspects.map((s) =>
          el('button', {
            className: `dossier-card ${state.selectedDossier === s.id ? 'selected' : ''}`,
            onclick: () => {
              audio.playUiFeedback('click');
              state.selectedDossier = s.id;
              state.feedback = null;
              render();
            },
          },
            el('div', { className: 'dossier-head' },
              el('span', {}, `${s.id} — ${s.name}`),
              el('span', { className: 'pill' }, s.dept)
            ),
            el('div', { className: 'dossier-tags' },
              el('span', { className: 'tag' }, `Clearance: ${s.clearance}`),
              el('span', { className: 'tag' }, s.habit),
              el('span', { className: 'tag' }, s.detail)
            )
          )
        )
      ),
      el('button', {
        className: 'btn-primary',
        disabled: !state.selectedDossier,
        onclick: () => submitAnswer(state.selectedDossier),
      }, state.selectedDossier ? `IDENTIFY MOLE: ${state.selectedDossier}` : 'SELECT A SUSPECT')
    );
  }

  if (mission.type === 'KEYPAD_4') {
    const pressDigit = (d) => {
      if (state.keypadDigits.length >= 4) return;
      audio.playUiFeedback('click');
      state.keypadDigits += d;
      state.feedback = null;
      render();
    };
    const display = state.keypadDigits.padEnd(4, '_').split('').join(' ');

    return el('section', { className: 'card stack' },
      el('h2', { className: 'card-title' }, 'HARMONIC LOCK SCHEMATIC'),
      el('table', { className: 'intel-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Tone'), el('th', {}, 'Audio Profile'), el('th', {}, 'Digit'))),
        el('tbody', {},
          ...mission.intel.toneTable.map((row) =>
            el('tr', {},
              el('td', {}, row.label),
              el('td', { className: 'muted' }, row.desc),
              el('td', { className: 'mono' }, row.digit)
            )
          )
        )
      ),
      el('div', { className: 'stack', style: 'gap:6px' },
        ...mission.intel.overrides.map((ov) =>
          el('div', {
            style: `display:flex; gap:8px; align-items:center; padding:8px 10px; border-radius:8px; background:var(--surface-2); border-left:4px solid ${ov.badge}; font-size:0.85rem;`,
          },
            el('strong', { style: `font-family:var(--mono); min-width:74px; color:${ov.badge}` }, ov.color),
            el('span', {}, ov.rule)
          )
        )
      ),
      el('div', { className: 'code-display' }, display),
      el('div', { className: 'keypad' },
        ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) =>
          el('button', { onclick: () => pressDigit(d) }, d)
        ),
        el('button', {
          className: 'btn-amber',
          onclick: () => {
            audio.playUiFeedback('click');
            state.keypadDigits = '';
            state.feedback = null;
            render();
          },
        }, 'CLR'),
        el('button', { onclick: () => pressDigit('0') }, '0'),
        el('button', {
          className: 'btn-primary',
          disabled: state.keypadDigits.length !== 4,
          onclick: () => submitAnswer(state.keypadDigits),
        }, 'UNLOCK')
      )
    );
  }

  if (mission.type === 'FLOORPLAN_PICK') {
    return el('section', { className: 'card stack' },
      el('h2', { className: 'card-title' }, 'WEST WING FLOORPLAN'),
      el('div', { className: 'floorplan' },
        ...mission.intel.rooms.map((r) =>
          el('button', {
            className: `room-tile ${r.hazard ? 'hazard' : ''} ${state.selectedRoom === r.id ? 'selected' : ''}`,
            onclick: () => {
              audio.playUiFeedback('click');
              state.selectedRoom = r.id;
              state.feedback = null;
              render();
            },
          },
            el('div', { className: 'row', style: 'justify-content:space-between' },
              el('span', { className: 'room-id' }, r.id),
              el('span', { className: 'room-status' }, r.hazard ? 'BLOCKED' : 'OPEN')
            ),
            el('div', { className: 'room-name' }, r.name),
            el('div', { className: 'room-status' }, r.status)
          )
        )
      ),
      el('button', {
        className: 'btn-primary',
        disabled: !state.selectedRoom,
        onclick: () => submitAnswer(state.selectedRoom),
      }, state.selectedRoom ? `EXTRACT TO ROOM ${state.selectedRoom}` : 'TAP SAFE ROOM ON MAP')
    );
  }

  if (mission.type === 'CIPHER_3') {
    const code = `${state.cipherParts.p1 || '_'}${state.cipherParts.p2 || '_'}${state.cipherParts.p3 || '_'}`;
    return el('section', { className: 'card stack' },
      el('h2', { className: 'card-title' }, 'CHOPPER ABORT CODEBOOK'),
      el('table', { className: 'intel-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Morse'), el('th', {}, 'Cadence'), el('th', {}, 'Letter'))),
        el('tbody', {},
          ...mission.intel.part1.map((row) =>
            el('tr', {}, el('td', { className: 'mono' }, row.pattern), el('td', { className: 'muted' }, row.label), el('td', { className: 'mono' }, row.value))
          )
        )
      ),
      el('div', { className: 'role-grid' },
        el('table', { className: 'intel-table' },
          el('thead', {}, el('tr', {}, el('th', {}, 'Callsign'), el('th', {}, 'Band'))),
          el('tbody', {}, ...mission.intel.part2.map((r) => el('tr', {}, el('td', {}, r.key), el('td', { className: 'mono' }, r.value))))
        ),
        el('table', { className: 'intel-table' },
          el('thead', {}, el('tr', {}, el('th', {}, 'Weather'), el('th', {}, 'Suffix'))),
          el('tbody', {}, ...mission.intel.part3.map((r) => el('tr', {}, el('td', {}, r.key), el('td', { className: 'mono' }, r.value))))
        )
      ),
      el('div', { className: 'code-display' }, code.split('').join(' ')),
      el('div', { className: 'card-title', style: 'margin-top:4px' }, '1. SELECT LETTER'),
      el('div', { className: 'picker-grid' },
        ...mission.intel.part1.map((r) =>
          el('button', {
            className: state.cipherParts.p1 === r.value ? 'selected' : '',
            onclick: () => { audio.playUiFeedback('click'); state.cipherParts.p1 = r.value; state.feedback = null; render(); },
          }, r.value)
        )
      ),
      el('div', { className: 'card-title', style: 'margin-top:4px' }, '2. SELECT BAND'),
      el('div', { className: 'picker-grid' },
        ...mission.intel.part2.map((r) =>
          el('button', {
            className: state.cipherParts.p2 === r.value ? 'selected' : '',
            onclick: () => { audio.playUiFeedback('click'); state.cipherParts.p2 = r.value; state.feedback = null; render(); },
          }, r.value)
        )
      ),
      el('div', { className: 'card-title', style: 'margin-top:4px' }, '3. SELECT SUFFIX'),
      el('div', { className: 'picker-grid' },
        ...mission.intel.part3.map((r) =>
          el('button', {
            className: state.cipherParts.p3 === r.value ? 'selected' : '',
            onclick: () => { audio.playUiFeedback('click'); state.cipherParts.p3 = r.value; state.feedback = null; render(); },
          }, r.value)
        )
      ),
      el('button', {
        className: 'btn-primary',
        disabled: !(state.cipherParts.p1 && state.cipherParts.p2 && state.cipherParts.p3),
        onclick: () => submitAnswer(`${state.cipherParts.p1}${state.cipherParts.p2}${state.cipherParts.p3}`),
      }, 'TRANSMIT ABORT CODE')
    );
  }

  if (mission.type === 'EXTRACTION_LOCK') {
    const ep = state.extractionParts;
    const preview = `${ep.prefix || '__'}${ep.digit ?? '_'}${ep.suffix || '_'}`;

    let tabBody = null;
    if (state.extractionTab === 'timetable') {
      tabBody = el('table', { className: 'intel-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Time'), el('th', {}, 'Route'), el('th', {}, 'Cargo'), el('th', {}, 'Escort'))),
        el('tbody', {},
          ...mission.intel.timetable.map((r) =>
            el('tr', {},
              el('td', { className: 'mono' }, r.time),
              el('td', { className: 'mono' }, r.route),
              el('td', {}, r.cargo),
              el('td', {}, r.escort)
            )
          )
        )
      );
    } else if (state.extractionTab === 'keypad') {
      tabBody = el('table', { className: 'intel-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Convoy Route'), el('th', {}, '2-Digit Prefix'))),
        el('tbody', {},
          ...mission.intel.keypadPrefixes.map((r) =>
            el('tr', {}, el('td', {}, r.route), el('td', { className: 'mono' }, r.prefix))
          )
        )
      );
    } else {
      tabBody = el('table', { className: 'intel-table' },
        el('thead', {}, el('tr', {}, el('th', {}, 'Beacons Heard (CH-2)'), el('th', {}, 'Suffix Letter'))),
        el('tbody', {},
          ...mission.intel.manifestSuffixes.map((r) =>
            el('tr', {}, el('td', {}, r.beacons), el('td', { className: 'mono' }, r.suffix))
          )
        )
      );
    }

    return el('section', { className: 'card stack' },
      el('h2', { className: 'card-title' }, 'MULTI-TAB INTELLIGENCE'),
      el('div', { className: 'tabs' },
        ...['timetable', 'keypad', 'manifest'].map((tab) =>
          el('button', {
            className: `tab-btn ${state.extractionTab === tab ? 'active' : ''}`,
            onclick: () => { state.extractionTab = tab; render(); },
          }, tab.toUpperCase())
        )
      ),
      tabBody,
      el('div', { className: 'code-display' }, preview.split('').join(' ')),
      el('div', { className: 'card-title', style: 'margin-top:4px' }, '1. ROUTE PREFIX (2 DIGITS)'),
      el('div', { className: 'picker-grid' },
        ...mission.intel.keypadPrefixes.map((r) =>
          el('button', {
            className: ep.prefix === r.prefix ? 'selected' : '',
            onclick: () => { audio.playUiFeedback('click'); ep.prefix = r.prefix; state.feedback = null; render(); },
          }, r.prefix)
        )
      ),
      el('div', { className: 'card-title', style: 'margin-top:4px' }, '2. FINAL GATE DIGIT (CH-2)'),
      el('div', { className: 'picker-grid', style: 'grid-template-columns: repeat(5, 1fr);' },
        ...['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) =>
          el('button', {
            className: ep.digit === d ? 'selected' : '',
            onclick: () => { audio.playUiFeedback('click'); ep.digit = d; state.feedback = null; render(); },
          }, d)
        )
      ),
      el('div', { className: 'card-title', style: 'margin-top:4px' }, '3. BEACON SUFFIX'),
      el('div', { className: 'picker-grid' },
        ...mission.intel.manifestSuffixes.map((r) =>
          el('button', {
            className: ep.suffix === r.suffix ? 'selected' : '',
            onclick: () => { audio.playUiFeedback('click'); ep.suffix = r.suffix; state.feedback = null; render(); },
          }, r.suffix)
        )
      ),
      el('button', {
        className: 'btn-primary',
        disabled: !(ep.prefix && ep.digit !== null && ep.suffix),
        onclick: () => submitAnswer(`${ep.prefix}${ep.digit}${ep.suffix}`),
      }, 'EXECUTE EXTRACTION')
    );
  }

  return null;
}

function renderMission() {
  const mission = currentMission();
  return el('div', { className: 'stack' },
    renderTopbar(
      el('div', { className: 'row', style: 'flex:0; gap:8px' },
        el('span', { className: 'pill accent' }, `OP 0${mission.number}`),
        el('button', { className: 'btn-ghost', onclick: goHome }, 'Menu')
      )
    ),
    el('div', { style: 'padding: 0 4px;' },
      el('h1', { style: 'font-family:var(--mono); font-size:1.25rem; letter-spacing:0.08em;' }, mission.codename)
    ),
    renderInterceptControls(mission),
    state.feedback
      ? el('div', { className: `banner ${state.feedback.type}` }, state.feedback.text)
      : null,
    renderMissionIntelAndInput(mission),
    el('section', { className: 'card stack' },
      el('div', { className: 'row' },
        el('button', {
          className: 'btn-amber',
          onclick: () => {
            state.usedHint = true;
            render();
          },
        }, state.usedHint ? 'Hint Shown' : '💡 Tactical Hint'),
        el('button', {
          className: 'btn-danger',
          onclick: () => {
            if (state.usedTranscript) return;
            if (!state.confirmTranscript) {
              state.confirmTranscript = true;
            } else {
              state.usedTranscript = true;
            }
            render();
          },
        }, state.usedTranscript
          ? 'Transcript Revealed'
          : state.confirmTranscript
            ? 'Tap Again to Reveal'
            : '⚠ Emergency Transcript')
      ),
      state.usedHint
        ? el('div', { className: 'banner hint' }, `HINT: ${mission.hint}`)
        : null,
      state.usedTranscript
        ? el('div', { className: 'emergency-box stack' },
            ...mission.channels.map((ch) =>
              el('div', { className: 'muted', style: 'font-size:0.84rem;' }, ch.transcript)
            )
          )
        : null
    )
  );
}

function renderDebrief() {
  const mission = currentMission();
  const hasNext = state.missionIndex < MISSIONS.length - 1;
  return el('div', { className: 'stack' },
    renderTopbar(el('span', { className: 'pill accent' }, `OP 0${mission.number} CLEARED`)),
    el('section', { className: 'card stack', style: 'text-align:center; padding: 24px 18px;' },
      el('div', { className: 'stars', style: 'font-size:2rem;' }, starsString(state.lastStars)),
      el('h1', { style: 'font-family:var(--mono); color:var(--accent); font-size:1.4rem;' }, 'MISSION ACCOMPLISHED'),
      el('div', { className: 'banner success', style: 'text-align:left;' }, mission.debrief),
      el('div', { className: 'muted', style: 'font-size:0.85rem;' },
        state.lastStars === 3
          ? 'Perfect sync! Solved on first attempt with zero transcript reveals.'
          : state.lastStars === 2
            ? 'Solid fieldwork. Replay anytime for a 3-star clean run.'
            : 'Completed with Emergency Transcript. Replay to earn up to 3 stars!'
      ),
      el('div', { className: 'stack', style: 'margin-top:8px;' },
        hasNext
          ? el('button', {
              className: 'btn-primary',
              onclick: () => startMission(state.missionIndex + 1),
            }, `NEXT: OP 0${MISSIONS[state.missionIndex + 1].number} // ${MISSIONS[state.missionIndex + 1].codename} →`)
          : el('button', { className: 'btn-primary', onclick: goHome }, 'CAMPAIGN COMPLETE — VIEW DOSSIER'),
        el('div', { className: 'row' },
          el('button', { onclick: () => startMission(state.missionIndex) }, '↻ Replay Op'),
          el('button', { onclick: goHome }, 'Campaign Menu')
        )
      )
    )
  );
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  let view = null;
  if (state.screen === 'home') view = renderHome();
  else if (state.screen === 'mission') view = renderMission();
  else view = renderDebrief();
  root.replaceChildren(view);
}

render();
