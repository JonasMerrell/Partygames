import { ADVENTURES } from './adventures.js';
import {
  playDiceRoll,
  playEarbudCheck,
  playEnding,
  playFail,
  playSuccess,
  playTap,
  speakWhisper,
  stopWhisper,
} from './audio.js';

const SAVE_KEY = 'copilot_adventure_save_v1';
const ENDINGS_KEY = 'copilot_adventure_endings_v1';

const els = {
  screenHome: document.getElementById('screen-home'),
  screenPlay: document.getElementById('screen-play'),
  btnEarbudCheck: document.getElementById('btn-earbud-check'),
  earbudFeedback: document.getElementById('earbud-feedback'),
  resumeContainer: document.getElementById('resume-container'),
  resumeTitle: document.getElementById('resume-title'),
  resumeSubtitle: document.getElementById('resume-subtitle'),
  btnResume: document.getElementById('btn-resume'),
  btnDiscardSave: document.getElementById('btn-discard-save'),
  adventureList: document.getElementById('adventure-list'),

  pillAdventure: document.getElementById('pill-adventure'),
  pillHealth: document.getElementById('pill-health'),
  btnExit: document.getElementById('btn-exit'),

  sceneMood: document.getElementById('scene-mood'),
  sceneTitle: document.getElementById('scene-title'),
  sceneText: document.getElementById('scene-text'),
  sceneEvents: document.getElementById('scene-events'),

  whisperBox: document.getElementById('whisper-box'),
  whisperSource: document.getElementById('whisper-source'),
  btnPeekWhisper: document.getElementById('btn-peek-whisper'),
  btnPlayWhisper: document.getElementById('btn-play-whisper'),
  btnPlayWhisperLabel: document.getElementById('btn-play-whisper-label'),
  whisperStatus: document.getElementById('whisper-status'),
  whisperPeekText: document.getElementById('whisper-peek-text'),

  checkBox: document.getElementById('check-box'),
  checkLabel: document.getElementById('check-label'),
  btnRollDice: document.getElementById('btn-roll-dice'),
  diceResult: document.getElementById('dice-result'),
  diceNumbers: document.getElementById('dice-numbers'),
  diceDetail: document.getElementById('dice-detail'),
  diceOutcome: document.getElementById('dice-outcome'),
  checkOutcomeText: document.getElementById('check-outcome-text'),
  btnCheckContinue: document.getElementById('btn-check-continue'),

  endingBox: document.getElementById('ending-box'),
  endingBanner: document.getElementById('ending-banner'),
  endingType: document.getElementById('ending-type'),
  endingTitle: document.getElementById('ending-title'),
  endingSummary: document.getElementById('ending-summary'),
  btnReplayAdv: document.getElementById('btn-replay-adv'),
  btnHomeAfterEnding: document.getElementById('btn-home-after-ending'),

  choicesList: document.getElementById('choices-list'),
  inventoryList: document.getElementById('inventory-list'),
};

let state = null;
let whisperPlayedInScene = false;
let peekVisible = false;
let checkResolvedNext = null;

function loadEndingsMap() {
  try {
    return JSON.parse(localStorage.getItem(ENDINGS_KEY) || '{}');
  } catch {
    return {};
  }
}

function recordEnding(adventureId, sceneId) {
  const map = loadEndingsMap();
  const list = Array.isArray(map[adventureId]) ? map[adventureId] : [];
  if (!list.includes(sceneId)) {
    list.push(sceneId);
    map[adventureId] = list;
    try {
      localStorage.setItem(ENDINGS_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSave() {
  if (!state) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function getAdventure(id) {
  return ADVENTURES.find((a) => a.id === id) || null;
}

function showHome() {
  stopWhisper();
  els.screenPlay.classList.add('hidden');
  els.screenHome.classList.remove('hidden');
  document.documentElement.style.setProperty('--accent', '#38bdf8');
  renderHome();
}

function showPlay() {
  els.screenHome.classList.add('hidden');
  els.screenPlay.classList.remove('hidden');
  renderScene();
}

function renderHome() {
  const saved = loadSave();
  const savedAdv = saved ? getAdventure(saved.adventureId) : null;
  if (saved && savedAdv && savedAdv.scenes[saved.sceneId] && !savedAdv.scenes[saved.sceneId].ending) {
    els.resumeContainer.classList.remove('hidden');
    els.resumeTitle.textContent = `Resume: ${savedAdv.title}`;
    els.resumeSubtitle.textContent = `Scene: ${savedAdv.scenes[saved.sceneId].title}`;
  } else {
    els.resumeContainer.classList.add('hidden');
  }

  const endingsMap = loadEndingsMap();
  els.adventureList.innerHTML = '';

  for (const adv of ADVENTURES) {
    const totalEndings = Object.values(adv.scenes).filter((s) => s.ending).length;
    const foundCount = (endingsMap[adv.id] || []).length;
    const sceneCount = Object.keys(adv.scenes).length;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'adv-card';
    btn.style.setProperty('--adv-accent', adv.accent);
    btn.innerHTML = `
      <div class="adv-header">
        <div class="adv-title-wrap">
          <span class="adv-icon">${adv.icon}</span>
          <span class="adv-title">${adv.title}</span>
        </div>
        <span class="adv-vibe">${adv.vibe}</span>
      </div>
      <p class="adv-tagline">${adv.tagline}</p>
      <div class="adv-meta">
        <span>${sceneCount} scenes · ${adv.statName}: ${adv.maxHealth}</span>
        <span>${foundCount}/${totalEndings} Endings Found</span>
      </div>
    `;
    btn.addEventListener('click', () => {
      playTap();
      startAdventure(adv.id);
    });
    els.adventureList.appendChild(btn);
  }
}

function startAdventure(adventureId) {
  const adv = getAdventure(adventureId);
  if (!adv) return;
  state = {
    adventureId: adv.id,
    sceneId: adv.startScene,
    health: adv.maxHealth,
    items: [],
    flags: [],
    appliedScenes: [],
  };
  applySceneEnterEffects();
  writeSave();
  showPlay();
}

function applySceneEnterEffects() {
  const adv = getAdventure(state.adventureId);
  const scene = adv?.scenes[state.sceneId];
  if (!scene) return;

  const visitKey = `${state.sceneId}`;
  const events = [];

  if (scene.onEnter && !state.appliedScenes.includes(visitKey)) {
    state.appliedScenes.push(visitKey);
    const { addItem, removeItem, setFlag, healthDelta } = scene.onEnter;

    if (addItem && !state.items.includes(addItem)) {
      state.items.push(addItem);
      events.push({ text: `+ Added to Satchel: ${addItem}`, type: 'good' });
    }
    if (removeItem && state.items.includes(removeItem)) {
      state.items = state.items.filter((i) => i !== removeItem);
      events.push({ text: `− Used: ${removeItem}`, type: 'good' });
    }
    if (setFlag && !state.flags.includes(setFlag)) {
      state.flags.push(setFlag);
    }
    if (typeof healthDelta === 'number' && healthDelta !== 0) {
      state.health = Math.max(0, Math.min(adv.maxHealth, state.health + healthDelta));
      if (healthDelta < 0) {
        events.push({ text: `${healthDelta} ${adv.statName}`, type: 'damage' });
        playFail();
      } else {
        events.push({ text: `+${healthDelta} ${adv.statName}`, type: 'good' });
      }
    }
  }

  state.lastEvents = events;
}

function goToScene(nextSceneId, choiceEffects = {}) {
  const adv = getAdventure(state.adventureId);
  if (!adv || !adv.scenes[nextSceneId]) return;

  stopWhisper();

  if (choiceEffects.removeItem) {
    state.items = state.items.filter((i) => i !== choiceEffects.removeItem);
  }
  if (choiceEffects.addItem && !state.items.includes(choiceEffects.addItem)) {
    state.items.push(choiceEffects.addItem);
  }
  if (choiceEffects.setFlag && !state.flags.includes(choiceEffects.setFlag)) {
    state.flags.push(choiceEffects.setFlag);
  }
  if (typeof choiceEffects.healthDelta === 'number' && choiceEffects.healthDelta !== 0) {
    state.health = Math.max(0, Math.min(adv.maxHealth, state.health + choiceEffects.healthDelta));
  }

  state.sceneId = nextSceneId;
  applySceneEnterEffects();
  writeSave();
  renderScene();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderScene() {
  const adv = getAdventure(state.adventureId);
  const scene = adv?.scenes[state.sceneId];
  if (!adv || !scene) {
    showHome();
    return;
  }

  document.documentElement.style.setProperty('--accent', adv.accent);
  els.pillAdventure.textContent = `${adv.icon} ${adv.title}`;

  const hearts = '❤️'.repeat(state.health) + '🖤'.repeat(Math.max(0, adv.maxHealth - state.health));
  els.pillHealth.textContent = `${adv.statName}: ${hearts}`;

  els.sceneMood.textContent = scene.mood || 'scene';
  els.sceneTitle.textContent = scene.title;
  els.sceneText.textContent = scene.text;

  // Scene entry events
  els.sceneEvents.innerHTML = '';
  if (state.lastEvents && state.lastEvents.length) {
    els.sceneEvents.classList.remove('hidden');
    for (const ev of state.lastEvents) {
      const div = document.createElement('div');
      div.className = `event-toast ${ev.type === 'damage' ? 'damage' : ''}`;
      div.textContent = ev.text;
      els.sceneEvents.appendChild(div);
    }
  } else {
    els.sceneEvents.classList.add('hidden');
  }

  // Whisper module
  whisperPlayedInScene = false;
  peekVisible = false;
  if (scene.whisper) {
    els.whisperBox.classList.remove('hidden');
    els.whisperSource.textContent = `🎧 ${scene.whisper.source || 'Private Earbud'}`;
    els.btnPlayWhisper.classList.remove('played');
    els.btnPlayWhisperLabel.textContent = 'Whisper to Driver';
    els.whisperStatus.textContent = 'Hidden on screen so only the Driver hears it.';
    els.whisperPeekText.textContent = scene.whisper.text;
    els.whisperPeekText.classList.add('hidden');
    els.btnPeekWhisper.textContent = '👁️ Peek / Fallback';
  } else {
    els.whisperBox.classList.add('hidden');
  }

  // Check / Dice module
  checkResolvedNext = null;
  if (scene.check) {
    els.checkBox.classList.remove('hidden');
    els.checkLabel.textContent = scene.check.label;
    els.btnRollDice.disabled = false;
    els.btnRollDice.classList.remove('hidden');
    els.diceResult.classList.add('hidden');
    els.checkOutcomeText.classList.add('hidden');
    els.btnCheckContinue.classList.add('hidden');
  } else {
    els.checkBox.classList.add('hidden');
  }

  // Ending module
  if (scene.ending) {
    els.endingBox.classList.remove('hidden');
    els.endingBanner.className = `ending-banner ${scene.ending.type}`;
    els.endingType.textContent = `${scene.ending.type.toUpperCase()} ENDING`;
    els.endingTitle.textContent = scene.ending.title;
    els.endingSummary.textContent = scene.ending.summary;
    recordEnding(adv.id, scene.id);
    clearSave();
    playEnding(scene.ending.type);
  } else {
    els.endingBox.classList.add('hidden');
  }

  // Choices
  els.choicesList.innerHTML = '';
  if (Array.isArray(scene.choices) && scene.choices.length) {
    for (const ch of scene.choices) {
      const missingItem = ch.requiresItem && !state.items.includes(ch.requiresItem);
      const missingFlag = ch.requiresFlag && !state.flags.includes(ch.requiresFlag);
      const locked = Boolean(missingItem || missingFlag);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-choice';
      btn.disabled = locked;

      const labelSpan = document.createElement('span');
      labelSpan.textContent = ch.label;
      btn.appendChild(labelSpan);

      if (locked) {
        const tag = document.createElement('span');
        tag.className = 'choice-tag';
        tag.textContent = missingItem ? `Needs ${ch.requiresItem}` : 'Clue Missing';
        btn.appendChild(tag);
      } else {
        const arrow = document.createElement('span');
        arrow.className = 'choice-arrow';
        arrow.textContent = '→';
        btn.appendChild(arrow);
        btn.addEventListener('click', () => {
          playTap();
          goToScene(ch.next, ch);
        });
      }

      els.choicesList.appendChild(btn);
    }
  }

  // Inventory
  els.inventoryList.innerHTML = '';
  if (!state.items.length) {
    const empty = document.createElement('span');
    empty.style.color = 'var(--muted)';
    empty.style.fontSize = '0.9rem';
    empty.textContent = 'Empty — search scenes for gear and clues.';
    els.inventoryList.appendChild(empty);
  } else {
    for (const item of state.items) {
      const chip = document.createElement('span');
      chip.className = 'item-chip';
      chip.textContent = `🔹 ${item}`;
      els.inventoryList.appendChild(chip);
    }
  }
}

// Event listeners
els.btnEarbudCheck.addEventListener('click', () => {
  els.earbudFeedback.textContent = 'Playing earbud test...';
  playEarbudCheck({
    onStart: () => {
      els.earbudFeedback.textContent = 'Speaking to Driver earbud now...';
    },
    onEnd: () => {
      els.earbudFeedback.textContent = 'Earbud check finished! Ready to roll.';
    },
    onError: (msg) => {
      els.earbudFeedback.textContent = `${msg} Use "Peek / Fallback" on scenes if needed.`;
    },
  });
});

els.btnResume.addEventListener('click', () => {
  const saved = loadSave();
  if (!saved) return;
  playTap();
  state = saved;
  showPlay();
});

els.btnDiscardSave.addEventListener('click', () => {
  playTap();
  clearSave();
  renderHome();
});

els.btnExit.addEventListener('click', () => {
  playTap();
  writeSave();
  showHome();
});

els.btnPlayWhisper.addEventListener('click', () => {
  const adv = getAdventure(state?.adventureId);
  const whisper = adv?.scenes[state?.sceneId]?.whisper;
  if (!whisper) return;

  els.whisperStatus.textContent = 'Sending audio cue to Driver earbud...';
  speakWhisper(whisper.text, {
    pitch: whisper.pitch ?? 0.95,
    rate: whisper.rate ?? 0.98,
    onStart: () => {
      els.whisperStatus.textContent = 'Whispering to Driver now...';
    },
    onEnd: () => {
      whisperPlayedInScene = true;
      els.btnPlayWhisper.classList.add('played');
      els.btnPlayWhisperLabel.textContent = 'Replay Whisper';
      els.whisperStatus.textContent = 'Whisper delivered. Tap Replay if the Driver missed a word.';
    },
    onError: (msg) => {
      whisperPlayedInScene = true;
      els.btnPlayWhisper.classList.add('played');
      els.btnPlayWhisperLabel.textContent = 'Replay Whisper';
      els.whisperStatus.textContent = `${msg} Tap "Peek / Fallback" to read it.`;
    },
  });
});

els.btnPeekWhisper.addEventListener('click', () => {
  peekVisible = !peekVisible;
  els.whisperPeekText.classList.toggle('hidden', !peekVisible);
  els.btnPeekWhisper.textContent = peekVisible ? '🙈 Hide Whisper' : '👁️ Peek / Fallback';
});

els.btnRollDice.addEventListener('click', () => {
  const adv = getAdventure(state?.adventureId);
  const check = adv?.scenes[state?.sceneId]?.check;
  if (!check) return;

  els.btnRollDice.disabled = true;
  playDiceRoll();

  setTimeout(() => {
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const hasBonus = check.bonusItem && state.items.includes(check.bonusItem);
    const bonus = hasBonus ? 2 : 0;
    const total = d1 + d2 + bonus;
    const passed = total >= check.target;

    els.diceResult.classList.remove('hidden');
    els.diceNumbers.textContent = `🎲 ${d1} + ${d2}${bonus ? ` + ${bonus}` : ''} = ${total}`;
    els.diceDetail.textContent = hasBonus
      ? `Target ${check.target}+ (includes +2 from ${check.bonusItem})`
      : `Target ${check.target}+`;
    els.diceOutcome.textContent = passed ? 'PASS' : 'FAIL';
    els.diceOutcome.className = `dice-outcome ${passed ? 'pass' : 'fail'}`;

    els.checkOutcomeText.textContent = passed ? check.passText : check.failText;
    els.checkOutcomeText.classList.remove('hidden');

    checkResolvedNext = passed ? check.passNext : check.failNext;
    els.btnCheckContinue.classList.remove('hidden');
    els.btnRollDice.classList.add('hidden');

    if (passed) playSuccess();
    else playFail();
  }, 340);
});

els.btnCheckContinue.addEventListener('click', () => {
  if (!checkResolvedNext) return;
  playTap();
  goToScene(checkResolvedNext);
});

els.btnReplayAdv.addEventListener('click', () => {
  if (!state?.adventureId) return;
  playTap();
  startAdventure(state.adventureId);
});

els.btnHomeAfterEnding.addEventListener('click', () => {
  playTap();
  showHome();
});

// Initialize
renderHome();
