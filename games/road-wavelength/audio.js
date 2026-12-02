/**
 * Web Audio chimes + Web Speech API ("Whisper to Driver") utilities.
 * Designed for one-earbud private driver audio and subtle passenger feedback.
 */

let audioCtx = null;
let whisperTimer = null;

function getAudioCtx() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Call inside a user click/tap handler to unlock Web Audio & Speech on iOS/Android. */
export function unlockAudio() {
  getAudioCtx();
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.getVoices();
    } catch {
      // Ignore browser quirks
    }
  }
}

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function playTone(freq, startOffset, duration, { type = 'sine', gain = 0.14, freqEnd = null } = {}) {
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.linearRampToValueAtTime(gain, now + 0.02);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Gentle two-note chime played before whispering to the driver's earbud. */
export function playWhisperChime() {
  playTone(523.25, 0, 0.22, { type: 'sine', gain: 0.12 }); // C5
  playTone(783.99, 0.14, 0.3, { type: 'sine', gain: 0.13 }); // G5
}

/** Tactile lock-in sound when submitting a guess. */
export function playLockChime() {
  playTone(360, 0, 0.09, { type: 'triangle', gain: 0.12, freqEnd: 520 });
}

/** Celebratory or gentle miss chime based on points scored (0–4). */
export function playResultChime(points) {
  if (points >= 4) {
    // Bullseye! Bright 4-note arpeggio
    playTone(523.25, 0, 0.22, { type: 'triangle', gain: 0.14 });
    playTone(659.25, 0.09, 0.22, { type: 'triangle', gain: 0.14 });
    playTone(783.99, 0.18, 0.24, { type: 'triangle', gain: 0.15 });
    playTone(1046.5, 0.27, 0.45, { type: 'sine', gain: 0.16 });
  } else if (points === 3) {
    // Close! Clean triad
    playTone(493.88, 0, 0.2, { type: 'triangle', gain: 0.13 });
    playTone(659.25, 0.1, 0.22, { type: 'triangle', gain: 0.13 });
    playTone(783.99, 0.2, 0.35, { type: 'sine', gain: 0.14 });
  } else if (points >= 1) {
    // Warm / Near
    playTone(440, 0, 0.18, { type: 'sine', gain: 0.12 });
    playTone(554.37, 0.11, 0.26, { type: 'sine', gain: 0.12 });
  } else {
    // Miss
    playTone(240, 0, 0.24, { type: 'sine', gain: 0.1, freqEnd: 170 });
  }
}

export function stopSpeech() {
  if (whisperTimer) {
    clearTimeout(whisperTimer);
    whisperTimer = null;
  }
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

function pickVoice() {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || !voices.length) return null;
  // Prefer a clear local English voice if available
  const en = voices.filter((v) => /^en/i.test(v.lang));
  return en.find((v) => v.localService) || en[0] || voices[0];
}

function speakText(text, { rate = 0.96, onStart, onEnd, onError } = {}) {
  if (!isSpeechSupported()) {
    onError?.('Speech synthesis is not supported in this browser.');
    return false;
  }

  stopSpeech();
  playWhisperChime();

  whisperTimer = setTimeout(() => {
    whisperTimer = null;
    try {
      const utter = new SpeechSynthesisUtterance(text);
      const voice = pickVoice();
      if (voice) utter.voice = voice;
      utter.rate = rate;
      utter.pitch = 1.0;
      utter.volume = 1.0;

      let settled = false;
      const finish = (cb, arg) => {
        if (settled) return;
        settled = true;
        cb?.(arg);
      };

      utter.onstart = () => onStart?.();
      utter.onend = () => finish(onEnd);
      utter.onerror = (e) => finish(onError, e?.error || 'Audio playback failed');

      onStart?.();
      window.speechSynthesis.speak(utter);
    } catch (err) {
      onError?.(err?.message || 'Unable to speak');
    }
  }, 360);

  return true;
}

/**
 * Speaks the spectrum and secret target into the driver's earbud.
 */
export function whisperToDriver({ left, right, target, rate = 0.95, onStart, onEnd, onError }) {
  const script = `Left is ${left}. Right is ${right}. Your target is ${target}. Repeat: ${target}.`;
  return speakText(script, { rate, onStart, onEnd, onError });
}

/**
 * Quick earbud check on the start screen.
 */
export function speakAudioCheck({ onStart, onEnd, onError } = {}) {
  return speakText('Earbud check! Loud and clear. Ready for the road.', {
    rate: 1.0,
    onStart,
    onEnd,
    onError,
  });
}
