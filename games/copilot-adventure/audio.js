let audioCtx = null;

function getCtx() {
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

function playTone(freq, duration, { type = 'sine', gain = 0.08, delay = 0, slideTo = null } = {}) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  }

  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.exponentialRampToValueAtTime(gain, now + 0.02);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTap() {
  playTone(320, 0.06, { type: 'triangle', gain: 0.05, slideTo: 220 });
}

export function playWhisperChime() {
  playTone(523.25, 0.22, { type: 'sine', gain: 0.07, delay: 0 });
  playTone(659.25, 0.32, { type: 'sine', gain: 0.06, delay: 0.12 });
}

export function playDiceRoll() {
  for (let i = 0; i < 5; i += 1) {
    playTone(220 + i * 55, 0.05, { type: 'triangle', gain: 0.05, delay: i * 0.06 });
  }
}

export function playSuccess() {
  playTone(440, 0.14, { type: 'sine', gain: 0.07, delay: 0 });
  playTone(554.37, 0.14, { type: 'sine', gain: 0.07, delay: 0.09 });
  playTone(659.25, 0.28, { type: 'sine', gain: 0.08, delay: 0.18 });
}

export function playFail() {
  playTone(260, 0.18, { type: 'sawtooth', gain: 0.045, delay: 0, slideTo: 185 });
  playTone(185, 0.28, { type: 'sawtooth', gain: 0.045, delay: 0.15, slideTo: 130 });
}

export function playEnding(type) {
  if (type === 'chaotic') {
    playTone(311, 0.16, { type: 'sawtooth', gain: 0.05, delay: 0 });
    playTone(277, 0.16, { type: 'sawtooth', gain: 0.05, delay: 0.14 });
    playTone(370, 0.35, { type: 'triangle', gain: 0.07, delay: 0.28 });
    return;
  }
  const notes = type === 'secret' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25, 880];
  notes.forEach((n, idx) => {
    playTone(n, 0.3, { type: 'sine', gain: 0.07, delay: idx * 0.11 });
  });
}

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

export function stopWhisper() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speechSynthesis cancel errors on mobile browsers
  }
}

function pickVoice() {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const en = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
  return en.find((v) => /natural|neural|samantha|daniel|google/i.test(v.name)) || en[0] || voices[0];
}

export function speakWhisper(text, { pitch = 0.95, rate = 0.98, onStart, onEnd, onError } = {}) {
  playWhisperChime();

  if (!isSpeechSupported()) {
    onError?.('Speech synthesis unavailable in this browser.');
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) utter.voice = voice;
    utter.pitch = pitch;
    utter.rate = rate;
    utter.volume = 1;

    utter.onstart = () => onStart?.();
    utter.onend = () => onEnd?.();
    utter.onerror = () => onError?.('Audio cue interrupted.');

    // Slight delay so the chime finishes before the voice begins
    setTimeout(() => {
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        onError?.('Could not start voice playback.');
      }
    }, 260);

    return true;
  } catch {
    onError?.('Speech synthesis failed.');
    return false;
  }
}

export function playEarbudCheck(callbacks = {}) {
  return speakWhisper(
    'Earbud check complete. Driver, you are tuned in to your private channel. Keep your eyes on the road.',
    { pitch: 0.96, rate: 0.98, ...callbacks }
  );
}
