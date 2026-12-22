// Shared app store + small UI helpers
import * as C from './core.js';
import { icon } from './icons.js';

export const S = {
  state: null,   // persisted user state
  base: null,    // {catalog, recipes, deals, prices}
  ctx: null,     // derived index
  family: null,  // decrypted shared week (viewer)
  route: { tab: 'week', sub: null },
  render: () => {},
};

const KEY = 'sundaytable.v1';
export function loadState() {
  let st = null;
  try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
  const d = C.defaultState();
  if (!st) return d;
  // shallow-merge defaults so new settings appear after updates
  const merged = { ...d, ...st, settings: { ...d.settings, ...(st.settings || {}) } };
  merged.settings.meals = { lunch: { ...d.settings.meals.lunch, ...(st.settings?.meals?.lunch || {}) }, dinner: { ...d.settings.meals.dinner, ...(st.settings?.meals?.dinner || {}) } };
  merged.settings.kitchen = { ...d.settings.kitchen, ...(st.settings?.kitchen || {}) };
  merged.settings.prep = { ...d.settings.prep, ...(st.settings?.prep || {}) };
  merged.ratings = st.ratings || {};
  merged.spend = st.spend || [];
  merged.prepDone = st.prepDone || {};
  merged.pantry = { items: {}, staples: {}, ...(st.pantry || {}) };
  merged.list = { extra: [], checked: {}, cart: {}, ...(st.list || {}) };
  merged.sync = { ...d.sync, ...(st.sync || {}) };
  merged.ai = { ...d.ai, ...(st.ai || {}) };
  return merged;
}
let saveTimer = null;
export function save(now = false) {
  const doSave = () => { try { localStorage.setItem(KEY, JSON.stringify(S.state)); } catch (e) { toast('Could not save on this device. Storage may be full.'); } };
  clearTimeout(saveTimer);
  if (now) doSave(); else saveTimer = setTimeout(doSave, 150);
}
export function reindex() { S.ctx = C.buildIndex(S.base, S.state); }
export function commit(opts = {}) { if (opts.reindex) reindex(); save(); S.render(); }

// ---------- html helpers ----------
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export { icon };
export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

// delegate clicks: data-act="name" with handlers registry
const acts = {};
export function on(name, fn) { acts[name] = fn; }
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = acts[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const fn = acts[el.dataset.change];
  if (fn) fn(el, e);
});

// ---------- toast ----------
let toastTimer = null;
export function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button class="toast-btn" data-act="toast-action">${esc(action.label)}</button>` : '');
  t.classList.add('show');
  acts['toast-action'] = () => { t.classList.remove('show'); action.fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6000 : 3200);
}

// ---------- bottom sheet ----------
let sheetClose = null;
export function sheet(title, bodyHtml, opts = {}) {
  const el = $('#sheet');
  el.innerHTML = `<div class="sheet-scrim" data-act="sheet-close"></div>
    <section class="sheet-panel ${opts.tall ? 'tall' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn" data-act="sheet-close" aria-label="Close">${icon('x')}</button></header>
      <div class="sheet-body">${bodyHtml}</div>
    </section>`;
  el.classList.add('open');
  document.body.classList.add('sheet-open');
  sheetClose = opts.onClose || null;
  const first = el.querySelector('input,button.primary');
  if (first && opts.focus !== false) setTimeout(() => first.focus(), 60);
  return el.querySelector('.sheet-body');
}
export function closeSheet() {
  const el = $('#sheet');
  el.classList.remove('open');
  document.body.classList.remove('sheet-open');
  el.innerHTML = '';
  if (sheetClose) { const f = sheetClose; sheetClose = null; f(); }
}
on('sheet-close', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#sheet').classList.contains('open')) closeSheet(); });

export function confirmSheet(title, text, okLabel, fn, danger = false) {
  sheet(title, `<p class="sheet-text">${esc(text)}</p>
    <div class="row-actions"><button class="btn" data-act="sheet-close">Cancel</button>
    <button class="btn ${danger ? 'danger' : 'primary'}" data-act="confirm-ok">${esc(okLabel)}</button></div>`);
  on('confirm-ok', () => { closeSheet(); fn(); });
}

// ---------- formatting ----------
export function costChip(x, est) {
  if (x == null) return '';
  return `<span class="cost${est ? ' est' : ''}" title="${est ? 'Estimated price' : ''}">${C.money(x)}${est ? '<sup>*</sup>' : ''}</span>`;
}
export function minutes(m) { return `${m} min`; }
export function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }
export function timeAgo(iso) {
  if (!iso) return 'never';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
