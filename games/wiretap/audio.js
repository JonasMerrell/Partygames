// Web Audio API + Web Speech API engine for Wiretap.
// Synthesizes radio static, harmonic tones, Morse pulses, footsteps, chimes,
// and spoken intercepts routed to the driver's earbud.

class WiretapAudio {
  constructor() {
    this.ctx = null;
    this.activeNodes = new Set();
    this.playbackId = 0;
    this.playing = false;
    this.onStateChange = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      return this.ctx.resume().catch(() => {});
    }
    return Promise.resolve();
  }

  isSpeechSupported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  setPlaying(state, notify = true) {
    if (this.playing === state) return;
    this.playing = state;
    if (notify && this.onStateChange) this.onStateChange(state);
  }

  stop(notify = true) {
    this.playbackId++;
    for (const node of this.activeNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes.
      }
    }
    this.activeNodes.clear();
    if (this.isSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors.
      }
    }
    this.setPlaying(false, notify);
  }

  sleep(ms, token) {
    return new Promise((resolve) => {
      if (token !== this.playbackId) return resolve(false);
      setTimeout(() => resolve(token === this.playbackId), ms);
    });
  }

  trackNode(node) {
    this.activeNodes.add(node);
    return node;
  }

  untrackNode(node) {
    this.activeNodes.delete(node);
  }

  async playStatic(durationSec = 0.35, volume = 0.14, token = this.playbackId) {
    await this.ensureContext();
    if (!this.ctx || token !== this.playbackId) return;

    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1);
    }

    const src = this.trackNode(this.ctx.createBufferSource());
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 1.2;

    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.03);
    gain.gain.setValueAtTime(volume, Math.max(now + 0.04, now + durationSec - 0.05));
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    src.start(now);
    src.stop(now + durationSec + 0.02);
    await this.sleep(durationSec * 1000, token);
    this.untrackNode(src);
  }

  async playTone(freq, durationMs, volume = 0.22, wave = 'sine', token = this.playbackId) {
    await this.ensureContext();
    if (!this.ctx || token !== this.playbackId) return;

    const osc = this.trackNode(this.ctx.createOscillator());
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    const dur = durationMs / 1000;

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.setValueAtTime(volume, Math.max(now + 0.02, now + dur - 0.02));
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    await this.sleep(durationMs, token);
    this.untrackNode(osc);
  }

  async playToneSequence(items, defaultGapMs = 360, token = this.playbackId) {
    for (let i = 0; i < items.length; i++) {
      if (token !== this.playbackId) return;
      const item = items[i];
      await this.playTone(item.freq, item.ms || 340, item.volume || 0.24, item.wave || 'sine', token);
      if (i < items.length - 1) {
        await this.sleep(item.gapMs ?? defaultGapMs, token);
      }
    }
  }

  async playMorse(code, freq = 760, token = this.playbackId) {
    const dotMs = 130;
    const dashMs = 380;
    const symbolGap = 140;
    const chars = code.split('');
    for (let i = 0; i < chars.length; i++) {
      if (token !== this.playbackId) return;
      const ch = chars[i];
      if (ch === '.') {
        await this.playTone(freq, dotMs, 0.22, 'sine', token);
      } else if (ch === '-') {
        await this.playTone(freq, dashMs, 0.22, 'sine', token);
      } else if (ch === ' ') {
        await this.sleep(280, token);
        continue;
      }
      if (i < chars.length - 1 && chars[i + 1] !== ' ') {
        await this.sleep(symbolGap, token);
      }
    }
  }

  async playFootsteps(count = 4, intervalMs = 320, token = this.playbackId) {
    await this.ensureContext();
    if (!this.ctx) return;
    for (let i = 0; i < count; i++) {
      if (token !== this.playbackId) return;
      const now = this.ctx.currentTime;
      const osc = this.trackNode(this.ctx.createOscillator());
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
      await this.sleep(intervalMs, token);
      this.untrackNode(osc);
    }
  }

  async playChime(kind, token = this.playbackId) {
    if (kind === 'ring') {
      await this.playTone(440, 140, 0.16, 'sine', token);
      await this.sleep(60, token);
      await this.playTone(554, 180, 0.16, 'sine', token);
    } else if (kind === 'keycard') {
      await this.playTone(1180, 90, 0.18, 'square', token);
      await this.sleep(50, token);
      await this.playTone(1560, 130, 0.18, 'square', token);
    } else if (kind === 'clink') {
      await this.playTone(2400, 55, 0.11, 'sine', token);
      await this.sleep(45, token);
      await this.playTone(3100, 45, 0.08, 'sine', token);
    }
  }

  pickVoice() {
    if (!this.isSpeechSupported()) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    return (
      voices.find((v) => v.lang && v.lang.startsWith('en') && v.localService) ||
      voices.find((v) => v.lang && v.lang.startsWith('en')) ||
      voices[0] ||
      null
    );
  }

  playSpeech(text, { rate = 0.96, pitch = 1.0 } = {}, token = this.playbackId) {
    return new Promise((resolve) => {
      if (token !== this.playbackId || !this.isSpeechSupported()) {
        return resolve();
      }
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }

      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickVoice();
      if (voice) utter.voice = voice;
      utter.lang = 'en-US';
      utter.rate = rate;
      utter.pitch = pitch;
      utter.volume = 1.0;

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        resolve();
      };

      // Safety fallback in case mobile Safari/Chrome misses onend.
      const estMs = Math.max(3500, text.length * 95);
      const safetyTimer = setTimeout(done, estMs);

      utter.onend = done;
      utter.onerror = done;

      if (token !== this.playbackId) return done();
      window.speechSynthesis.speak(utter);
    });
  }

  async playScript(segments, onSegment) {
    this.stop(false);
    const token = ++this.playbackId;
    this.setPlaying(true);
    await this.ensureContext();

    try {
      for (let i = 0; i < segments.length; i++) {
        if (token !== this.playbackId) break;
        const seg = segments[i];
        if (onSegment) onSegment(i, segments.length, seg);

        if (seg.type === 'static') {
          await this.playStatic(seg.duration ?? 0.35, seg.volume ?? 0.14, token);
        } else if (seg.type === 'pause') {
          await this.sleep(seg.ms ?? 400, token);
        } else if (seg.type === 'tones') {
          await this.playToneSequence(seg.items, seg.gapMs ?? 380, token);
        } else if (seg.type === 'beeps') {
          const items = Array.from({ length: seg.count }, () => ({
            freq: seg.freq ?? 880,
            ms: seg.ms ?? 210,
            gapMs: seg.gapMs ?? 290,
            volume: 0.22,
          }));
          await this.playToneSequence(items, seg.gapMs ?? 290, token);
        } else if (seg.type === 'morse') {
          await this.playMorse(seg.code, seg.freq ?? 760, token);
        } else if (seg.type === 'footsteps') {
          await this.playFootsteps(seg.count ?? 4, seg.intervalMs ?? 300, token);
        } else if (seg.type === 'chime') {
          await this.playChime(seg.kind, token);
        } else if (seg.type === 'speech') {
          await this.playSpeech(seg.text, { rate: seg.rate ?? 0.96, pitch: seg.pitch ?? 1.0 }, token);
        }
      }
    } finally {
      if (token === this.playbackId) {
        this.setPlaying(false);
      }
    }
  }

  async playUiFeedback(type) {
    await this.ensureContext();
    if (!this.ctx) return;
    const token = this.playbackId;
    if (type === 'success') {
      await this.playTone(523.25, 100, 0.16, 'sine', token);
      await this.playTone(659.25, 100, 0.16, 'sine', token);
      await this.playTone(783.99, 180, 0.18, 'sine', token);
    } else if (type === 'error') {
      await this.playTone(190, 140, 0.18, 'sawtooth', token);
      await this.sleep(50, token);
      await this.playTone(145, 220, 0.18, 'sawtooth', token);
    } else if (type === 'click') {
      await this.playTone(900, 28, 0.06, 'sine', token);
    }
  }
}

export const audio = new WiretapAudio();
