// Tracks the last touch anywhere on the screen. Idle-to-photos (M2) and night
// mode's wake-up (M4) build on this.

let last = Date.now();
const listeners = [];

export function installIdle() {
  const touch = () => {
    last = Date.now();
    for (const fn of listeners) fn();
  };
  // Capture, so a tab that stops propagation still counts as activity.
  document.addEventListener('pointerdown', touch, { capture: true, passive: true });
}

/** Milliseconds since the last touch. */
export function idleFor() {
  return Date.now() - last;
}

/** Calls fn on every touch. */
export function onActivity(fn) {
  listeners.push(fn);
}
