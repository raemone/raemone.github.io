// Photos tab: a full-screen slideshow. Two <img> elements only: one showing,
// one loading the next photo. Shuffled, no repeat until every photo has shown.
// Data: GET /hub/photos (sample data until M2).
import { t } from '../i18n.js';
import { clockParts } from '../time.js';
import { load } from '../api.js';
import { longPressOpens } from '../debug.js';
import { el, message } from './shared.js';

const SHOW_MS = 12000;
const FADE_MS = 1000;

export function createPhotos(ctx) {
  const cfg = ctx.cfg;
  const root = el('section');
  const stage = el('div', 'slides');
  const imgs = [el('img', 'slide'), el('img', 'slide')];
  for (const img of imgs) {
    img.alt = '';
    img.decoding = 'async';
    stage.append(img);
  }
  const clock = el('div', 'slides-clock');
  longPressOpens(clock);
  const note = el('div', 'slides-note');
  root.append(stage, clock, note);

  const s = { photos: [], bag: [], front: 0, timer: 0, running: false, seq: 0 };

  function nextPhoto() {
    if (!s.bag.length) {
      s.bag = s.photos.slice();
      // Fisher–Yates shuffle.
      for (let i = s.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const x = s.bag[i];
        s.bag[i] = s.bag[j];
        s.bag[j] = x;
      }
    }
    return s.bag.pop();
  }

  // Loads the next photo into the hidden <img>, then crossfades to it.
  function advance(tries) {
    clearTimeout(s.timer);
    if (!s.running || !s.photos.length) return;
    const photo = nextPhoto();
    const back = imgs[1 - s.front];
    const seq = ++s.seq;
    back.onload = () => {
      if (seq !== s.seq) return;
      const front = imgs[s.front];
      back.classList.add('is-shown');
      front.classList.remove('is-shown');
      s.front = 1 - s.front;
      // Free the old photo's memory once it has faded out.
      setTimeout(() => {
        if (!front.classList.contains('is-shown')) front.removeAttribute('src');
      }, FADE_MS + 100);
      s.timer = setTimeout(() => advance(0), SHOW_MS);
    };
    back.onerror = () => {
      if (seq !== s.seq) return;
      ctx.report('photos', new Error(`Photo ${photo.id} failed to load`));
      // Skip it; give up for a while after a full round of failures.
      if ((tries || 0) < s.photos.length) advance((tries || 0) + 1);
      else s.timer = setTimeout(() => advance(0), SHOW_MS);
    };
    back.src = photo.url;
  }

  async function refresh() {
    try {
      const res = await load('photos', null, { cfg });
      ctx.setSource('photos', res);
      s.photos = (res.data && res.data.photos) || [];
      s.bag = [];
      note.replaceChildren();
      if (!s.photos.length) note.append(message('empty', `${t('photos.empty')}. ${t('photos.emptyHint')}`));
      else if (!imgs[s.front].getAttribute('src')) advance(0);
    } catch (e) {
      ctx.report('photos', e);
      // Keep cycling whatever is already loaded.
      if (!s.photos.length) note.replaceChildren(message('error', t('state.error'), refresh));
    }
  }

  function renderClock(now) {
    const { time, suffix } = clockParts(now, cfg);
    clock.textContent = suffix ? `${time} ${suffix}` : time;
  }
  ctx.onTick(renderClock);
  renderClock(new Date());

  return {
    el: root,
    show() {
      s.running = true;
      if (!s.photos.length) refresh();
      else s.timer = setTimeout(() => advance(0), imgs[s.front].getAttribute('src') ? SHOW_MS : 0);
    },
    hide() {
      s.running = false;
      clearTimeout(s.timer);
    },
  };
}
