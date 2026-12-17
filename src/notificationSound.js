let audioCtx = null;
let lastPlayedAt = 0;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) audioCtx = new Ctor();
  return audioCtx;
}

export function primeNotificationSound() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
}

export function playNotificationSound() {
  const now = Date.now();
  if (now - lastPlayedAt < 900) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  lastPlayedAt = now;
  const play = () => {
    const start = ctx.currentTime + 0.02;
    const notes = [
      [880, 0],
      [1318.51, 0.13],
    ];
    for (const [freq, offset] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start + offset);
      gain.gain.exponentialRampToValueAtTime(0.18, start + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + offset);
      osc.stop(start + offset + 0.28);
    }
  };
  if (ctx.state === "suspended") {
    ctx
      .resume()
      .then(play)
      .catch(() => {});
  } else {
    play();
  }
}

if (typeof window !== "undefined") {
  const unlock = () => primeNotificationSound();
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}
