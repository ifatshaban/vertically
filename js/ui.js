// Small building blocks. Text is always added as text nodes, never as HTML.
import { normalize } from './lib.js';

export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'value') node.value = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const ICONS = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  dramas: 'M7 3h10a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM2.5 6v12M21.5 6v12',
  add: 'M12 5v14M5 12h14',
  actors: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  heart: 'M12 20.5S3.5 15.5 3.5 9.3A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.5c0 6.2-8.5 11.2-8.5 11.2z',
  back: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

let toastTimer;
export function toast(message, action) {
  const box = document.getElementById('toast');
  clearTimeout(toastTimer);
  const hide = () => box.replaceChildren();
  box.replaceChildren(h('div', { class: 'toast' }, h('span', {}, message),
    action && h('button', { type: 'button', onclick: () => { hide(); action.run(); } }, action.label)));
  toastTimer = setTimeout(hide, action ? 7000 : 2800);
}

/** Shows a dialog. Resolves to the chosen action's value, or null if dismissed. */
export function ask({ title, body, actions }) {
  return new Promise((resolve) => {
    let answer = null;
    const dialog = h('dialog', { 'aria-label': title, onclose: () => { dialog.remove(); resolve(answer); } },
      h('h2', {}, title), typeof body === 'string' ? h('p', {}, body) : body,
      h('div', { class: 'actions' }, actions.map((a) => h('button', {
        type: 'button', class: `btn ${a.kind ?? ''}`, onclick: () => { answer = a.value; dialog.close(); },
      }, a.label))));
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** An image that becomes a colored cover with a big initial when there's no picture or it can't load. */
export function poster(src, title, className = '') {
  const shade = [...title].reduce((sum, c) => (sum * 31 + c.codePointAt(0)) % 9973, 7) % 6;
  const box = h('div', { class: `poster shade-${shade} ${className}`, 'aria-hidden': 'true' });
  const initial = [...title.replace(/^(the|a|an)\s+/i, '')].find((c) => /[\p{L}\p{N}]/u.test(c)) ?? '♥';
  const showTile = () => box.replaceChildren(h('span', {}, initial.toUpperCase()));
  if (src) box.append(h('img', { src, alt: '', loading: 'lazy', decoding: 'async', onerror: showTile }));
  else showTile();
  return box;
}

export function avatar(actor) {
  const initials = actor.name.split(/\s+/).map((w) => [...w][0]).slice(0, 2).join('').toUpperCase();
  const box = h('span', { class: 'avatar', 'aria-hidden': 'true' });
  const showInitials = () => box.replaceChildren(initials);
  if (actor.photo) box.append(h('img', { src: actor.photo, alt: '', loading: 'lazy', onerror: showInitials }));
  else showInitials();
  return box;
}

export function stars(rating) {
  const node = h('span', { class: 'stars', role: 'img', 'aria-label': `${rating} out of 5 stars` });
  node.style.setProperty('--fill', `${rating * 20}%`);
  return node;
}

/** Compact rating for small cards. */
export const score = (rating) => h('span', { class: 'score', role: 'img', 'aria-label': `${rating} out of 5 stars` }, `★ ${rating}`);

const ratingText = (value) => (value ? `${value} ${value === 1 ? 'star' : 'stars'}` : 'Not rated');

/** Half-star input. A real range slider underneath gives VoiceOver and keyboard support. */
export function ratingInput(value, onchange) {
  const label = h('span', { class: 'rating-text' });
  const visual = h('span', { class: 'stars big', 'aria-hidden': 'true' });
  const range = h('input', { type: 'range', min: 0, max: 5, step: 0.5, 'aria-label': 'Rating' });
  const clear = h('button', { type: 'button', class: 'link', onclick: () => set(0) }, 'Clear');
  const set = (next) => {
    range.value = next;
    visual.style.setProperty('--fill', `${next * 20}%`);
    label.textContent = ratingText(next);
    range.setAttribute('aria-valuetext', ratingText(next));
    clear.hidden = !next;
    onchange?.(next);
  };
  range.addEventListener('input', () => set(Number(range.value)));
  const pick = (event) => {
    const { left, width } = visual.getBoundingClientRect();
    set(Math.min(5, Math.max(0.5, Math.ceil(((event.clientX - left) / width) * 10) / 2)));
  };
  const pad = h('div', {
    class: 'rating-pad',
    onpointerdown: (event) => { pad.setPointerCapture(event.pointerId); pick(event); },
    onpointermove: (event) => { if (pad.hasPointerCapture(event.pointerId)) pick(event); },
  }, visual, range);
  set(value);
  return h('div', { class: 'rating' }, pad, label, clear);
}

/** A list of removable chips with a text box and suggestions. `items` is changed in place. */
export function chipField({ label, items, suggestions = [], placeholder, hint, toItem = (text) => text, textOf = (item) => item }) {
  const chips = h('div', { class: 'chips' });
  const options = h('div', { class: 'chips' });
  const id = `f-${normalize(label)}`;
  const input = h('input', {
    id, type: 'text', placeholder, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done',
    oninput: () => { if (input.value.includes(',')) commit(); else draw(); },
    onkeydown: (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); commit(); } },
  });
  const has = (text) => items.some((item) => normalize(textOf(item)) === normalize(text));
  const add = (item) => { if (normalize(textOf(item)) && !has(textOf(item))) items.push(item); };
  function commit() {
    input.value.split(',').map((t) => t.trim()).filter(Boolean).forEach((text) => {
      add(suggestions.find((s) => normalize(textOf(s)) === normalize(text)) ?? toItem(text));
    });
    input.value = '';
    draw();
  }
  function draw() {
    chips.replaceChildren(...items.map((item, i) => h('button', {
      type: 'button', class: 'chip on', 'aria-label': `Remove ${textOf(item)}`,
      onclick: () => { items.splice(i, 1); draw(); input.focus(); },
    }, textOf(item), icon('close'))));
    const typed = normalize(input.value);
    options.replaceChildren(...suggestions.filter((s) => !has(textOf(s)) && normalize(textOf(s)).includes(typed)).slice(0, 8)
      .map((s) => h('button', {
        type: 'button', class: 'chip', 'aria-label': `Add ${textOf(s)}`, onclick: () => { add(s); input.value = ''; draw(); },
      }, textOf(s))));
  }
  draw();
  const node = h('div', { class: 'field' }, h('label', { for: id }, label), chips,
    h('div', { class: 'row' }, input, h('button', { type: 'button', class: 'btn small', 'aria-label': `Add to ${label.toLowerCase()}`, onclick: commit }, 'Add')),
    hint && h('p', { class: 'hint' }, hint), options);
  return { node, commit };
}

/** Shrinks a picture from the phone so the list and its backups stay small. */
export async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 480 / img.naturalWidth, 854 / img.naturalHeight);
    const canvas = h('canvas', { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
