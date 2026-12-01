// daynight.js — the hollow's clock: a full day is DAY_LENGTH seconds, split
// into dawn, day, dusk and night. Light level, phase names and rain live here.
export const DAY_LENGTH = 150;
export const PHASES = [
  { from: 0.00, to: 0.06, name: 'Dawn', light: 0.55 },
  { from: 0.06, to: 0.58, name: 'Day', light: 1.00 },
  { from: 0.58, to: 0.68, name: 'Dusk', light: 0.55 },
  { from: 0.68, to: 1.00, name: 'Night', light: 0.16 },
];

export function phaseAt(dayTime) {
  for (const phase of PHASES) {
    if (dayTime >= phase.from && dayTime < phase.to) return phase;
  }
  return PHASES[1];
}

export function isNight(dayTime) {
  return dayTime >= 0.68 || dayTime < 0.0;
}

/** Smooth light level 0..1 for a moment in the day (eased at the edges). */
export function lightAt(dayTime) {
  const phase = phaseAt(dayTime);
  const span = phase.to - phase.from;
  const local = (dayTime - phase.from) / span;
  const next = PHASES[(PHASES.indexOf(phase) + 1) % PHASES.length];
  const prev = PHASES[(PHASES.indexOf(phase) + PHASES.length - 1) % PHASES.length];
  let light = phase.light;
  if (local < 0.25) light = prev.light + (phase.light - prev.light) * (local / 0.25);
  if (local > 0.75) light = phase.light + (next.light - phase.light) * ((local - 0.75) / 0.25);
  return Math.max(0.08, Math.min(1, light));
}

/** Sun/moon dial angle in radians, for the HUD: 0 is sunrise, PI is sunset. */
export function dialAngle(dayTime) {
  return Math.PI * Math.min(1, dayTime / 0.68);
}

/** Advance the rain state machine; returns the new intensity 0..1. */
export function updateRain(rain, dt, random) {
  let next = { ...rain };
  next.timer -= dt;
  if (next.timer <= 0) {
    if (next.active) {
      next.active = false;
      next.timer = 50 + random() * 70;
    } else {
      next.active = true;
      next.timer = 14 + random() * 18;
    }
  }
  const target = next.active ? 1 : 0;
  next.intensity += (target - next.intensity) * Math.min(1, dt * 0.5);
  return next;
}

export function newRain() {
  return { active: false, intensity: 0, timer: 40 + Math.random() * 40 };
}
