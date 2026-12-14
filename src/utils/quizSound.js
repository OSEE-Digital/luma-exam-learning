// Synthesized Quizizz-inspired Web Audio sound effects + SpeechSynthesis helper

class QuizSoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureCtx() {
    if (this.muted || typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, startOffset, duration, type = "sine", gainVal = 0.14) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(gainVal, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        ctx.currentTime + startOffset + duration,
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    } catch {
      // Ignore audio failures in restricted browsers
    }
  }

  playCorrect() {
    this._tone(523.25, 0, 0.14, "triangle", 0.16);
    this._tone(659.25, 0.09, 0.16, "triangle", 0.16);
    this._tone(783.99, 0.18, 0.24, "triangle", 0.18);
  }

  playWrong() {
    this._tone(240, 0, 0.18, "sawtooth", 0.1);
    this._tone(185, 0.14, 0.26, "sawtooth", 0.1);
  }

  playTick() {
    this._tone(880, 0, 0.06, "square", 0.05);
  }

  playPowerup() {
    this._tone(440, 0, 0.09, "sine", 0.14);
    this._tone(660, 0.07, 0.11, "sine", 0.14);
    this._tone(880, 0.14, 0.18, "sine", 0.14);
  }

  playVictory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this._tone(f, i * 0.11, 0.28, "triangle", 0.15),
    );
  }

  speak(text) {
    if (
      this.muted ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      !text
    )
      return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text).slice(0, 260));
      u.lang = "en-US";
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore speech synthesis errors
    }
  }
}

export const quizSound = new QuizSoundEngine();
