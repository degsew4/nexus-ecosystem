let audioCtx = null;

const ensureAudio = () => {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
};

const playTone = (freq, start, dur, gainVal) => {
  const ctx = ensureAudio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, ctx.currentTime + start);
  gain.gain.linearRampToValueAtTime(gainVal, ctx.currentTime + start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + dur + 0.05);
};

export const playSignalSound = (type) => {
  try {
    if (type === "buy") {
      playTone(523.25, 0, 0.16, 0.18);
      playTone(783.99, 0.09, 0.22, 0.16);
    } else {
      playTone(587.33, 0, 0.16, 0.18);
      playTone(392.0, 0.09, 0.22, 0.16);
    }
  } catch (e) {
    /* audio blocked until user gesture */
  }
};

export const unlockAudio = () => {
  try {
    ensureAudio();
  } catch (e) {}
};
