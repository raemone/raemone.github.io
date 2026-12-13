// Small helpers the tabs share.
import { t } from '../i18n.js';

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined && text !== null) e.textContent = text;
  return e;
}

export function button(className, text, onClick, label) {
  const b = el('button', className, text);
  b.type = 'button';
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

/** A centered loading / empty / error message. With onRetry, adds a Try again button. */
export function message(kind, text, onRetry) {
  const box = el('div', `msg msg-${kind}`);
  box.append(el('p', 'msg-text', text));
  if (onRetry) box.append(button('btn', t('state.retry'), onRetry));
  return box;
}

/** Calls onSwipe(-1) for a swipe right (go back) and onSwipe(1) for a swipe left. */
export function onSwipe(target, handler) {
  let x = 0;
  let y = 0;
  let id = null;
  target.addEventListener('pointerdown', (e) => {
    id = e.pointerId;
    x = e.clientX;
    y = e.clientY;
  });
  target.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    id = null;
    const dx = e.clientX - x;
    const dy = e.clientY - y;
    if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 1.5) handler(dx < 0 ? 1 : -1);
  });
  target.addEventListener('pointercancel', () => {
    id = null;
  });
}

/** '#RRGGBB' → 'rgba(r, g, b, alpha)'. (color-mix() is Safari 16.2+.) */
export function tint(hex, alpha) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x777777;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Dark or white text, whichever reads better on this background. */
export function textOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0x777777;
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.35 ? '#1d1b18' : '#ffffff';
}
