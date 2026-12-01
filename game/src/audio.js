// audio.js — tiny synthesized sound effects for Emberfall Hollow.
// No audio files: every sound is an oscillator envelope built with WebAudio.
let context = null;
let muted = false;

export function unlockAudio() {
  try {
    if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === 'suspended') void context.resume();
  } catch {
    context = null;
  }
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (!context || muted) return;
  try {
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain).connect(context.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  } catch {
    // Sound is garnish; a failure here must never break the game.
  }
}

export const sfx = {
  chop() { tone(180, 0.09, 'square', 0.10, 90); tone(320, 0.05, 'triangle', 0.06, 240); },
  pickup() { tone(520, 0.08, 'sine', 0.10, 760); },
  eat() { tone(300, 0.12, 'sine', 0.10, 420); tone(380, 0.10, 'sine', 0.08, 520); },
  craft() { tone(440, 0.10, 'triangle', 0.10, 660); tone(660, 0.14, 'triangle', 0.08, 880); },
  hurt() { tone(140, 0.25, 'sawtooth', 0.14, 60); },
  wolfHit() { tone(220, 0.08, 'square', 0.12, 110); },
  wolfDie() { tone(300, 0.4, 'sawtooth', 0.10, 50); },
  howl() { tone(620, 0.9, 'sine', 0.05, 340); tone(930, 0.7, 'sine', 0.03, 500); },
  fire() { tone(90, 0.3, 'triangle', 0.06, 60); },
  dawn() { tone(392, 0.3, 'sine', 0.07, 523); tone(523, 0.4, 'sine', 0.06, 659); },
  denied() { tone(160, 0.15, 'square', 0.08, 120); },
};
