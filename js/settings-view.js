// Settings: household, budget, kitchen, season, stores, theme, sharing, Claude, data
import * as C from './core.js';
import { S, esc, icon, on, $, toast, sheet, closeSheet, save, commit, confirmSheet, download, timeAgo } from './ui.js';
import { go, publishNow } from './app.js';
import { openImport } from './importer.js';
import * as Sync from './sync.js';
import { testAI } from './ai.js';
import { trySound } from './timers.js';

export const THEMES = [
  ['herb', 'Basil', ['#EDF1E8', '#2D6942', '#8A5C00']],
  ['saltbox', 'Saltbox', ['#E7EAEC', '#8A2D25', '#212E39']],
  ['market', 'Market', ['#FAFAF7', '#C23D24', '#17683F']],
  ['blueprint', 'Blueprint', ['#143665', '#F1F6FF', '#FFD873']],
  ['night', 'Night kitchen', ['#111412', '#8DCB9C', '#F0C15E']],
  ['auto', 'Match phone', ['#EDF1E8', '#111412', '#2D6942']],
];
export function applyTheme(t) {
  document.documentElement.dataset.theme = t || 'herb';
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg || '#2D6942');
}

const sw = (id, on_, label, sub, act = 'set-bool') => `<label class="switch"><span class="lbl">${label}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" class="toggle" data-change="${act}" data-path="${id}" ${on_ ? 'checked' : ''}></label>`;
const daysPicker = (meal, days) => `<div class="days" role="group" aria-label="${meal} days">${C.DAYS.map((d, i) => `<button type="button" data-act="day" data-meal="${meal}" data-i="${i}" aria-pressed="${!!days[i]}">${d.slice(0, 2)}</button>`).join('')}</div>`;
const stepper = (path, v, min = 1, max = 12) => `<span class="stepper"><button type="button" data-act="set-step" data-path="${path}" data-d="-1" data-min="${min}" data-max="${max}" aria-label="Fewer">−</button><span>${v}</span><button type="button" data-act="set-step" data-path="${path}" data-d="1" data-min="${min}" data-max="${max}" aria-label="More">+</button></span>`;

export function renderSettings() {
  const st = S.state, s = st.settings;
  const viewer = st.role === 'viewer';
  let html = `<div class="page-head"><h1>Settings</h1></div>`;
  if (!viewer) {
    const L = s.meals.lunch, D = s.meals.dinner;
    html += `<section class="set-group"><h2>Meals</h2><div class="panel">
      ${sw('meals.dinner.on', D.on, 'Dinners')}
      ${D.on ? `<div class="switch"><span class="lbl">Dinner servings</span>${stepper('meals.dinner.servings', D.servings)}</div><div style="padding:0 0 12px">${daysPicker('dinner', D.days)}</div>` : ''}
      ${sw('meals.lunch.on', L.on, 'Lunches')}
      ${L.on ? `<div class="switch"><span class="lbl">Lunch servings</span>${stepper('meals.lunch.servings', L.servings)}</div><div style="padding:0 0 12px">${daysPicker('lunch', L.days)}</div>
      <div class="switch"><span class="lbl">Lunch style<small>Leftovers means cooking extra at dinner for the next day</small></span></div>
      <div style="padding-bottom:12px"><div class="seg" role="group" aria-label="Lunch style">${[['recipes', 'New recipes'], ['mix', 'Mix'], ['leftovers', 'Leftovers']].map(([k, l]) => `<button type="button" data-act="set-val" data-path="meals.lunch.mode" data-v="${k}" aria-pressed="${L.mode === k}">${l}</button>`).join('')}</div></div>` : ''}
      <div class="switch"><span class="lbl">Week starts on</span><select data-change="set-num" data-path="weekStart" style="width:auto">${[0, 1, 6].map((d) => `<option value="${d}" ${s.weekStart === d ? 'selected' : ''}>${C.DAYS_LONG[d]}</option>`).join('')}</select></div>
    </div></section>

    <section class="set-group"><h2>Budget and time</h2><div class="panel">
      <label class="switch"><span class="lbl">Weekly budget<small>What this week's meals should cost</small></span><input type="number" inputmode="decimal" min="20" step="5" style="width:110px" data-change="set-num" data-path="budget" value="${s.budget}"></label>
      <div class="switch stack"><span class="lbl">Budget covers</span><div class="seg" role="group" aria-label="Budget covers">${[['meals', 'Meals'], ['all', 'Whole list']].map(([k, l]) => `<button type="button" data-act="set-val" data-path="budgetScope" data-v="${k}" aria-pressed="${s.budgetScope === k}">${l}</button>`).join('')}</div></div>
      <div class="switch stack"><span class="lbl">Longest cook time</span><div class="seg" role="group" aria-label="Longest cook time">${[15, 20, 25, 30].map((m) => `<button type="button" data-act="set-val" data-path="maxTime" data-v="${m}" data-num="1" aria-pressed="${s.maxTime === m}">${m} min</button>`).join('')}</div></div>
    </div></section>

    <section class="set-group"><h2>Kitchen</h2><p class="hint">Switch off anything you don't have or don't feel like right now. Recipes that need it are skipped.</p><div class="panel">
      ${C.KITCHEN.map(([k, l]) => sw(`kitchen.${k}`, s.kitchen[k] !== false, l)).join('')}
    </div>
    <div class="field" style="margin-top:14px"><span class="small"><b>Season</b></span><div class="seg" role="group" aria-label="Season">${C.SEASONS.map((x) => `<button type="button" data-act="season" data-v="${x}" aria-pressed="${s.season === x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
    <p class="hint">Favors in-season recipes. Winter switches the grill off and summer switches it back on; you can still change it above.</p></div></section>

    <section class="set-group"><h2>Family</h2><div class="panel">
      ${sw('toddler', s.toddler, 'Toddler-friendly nudge', 'Gives a slight edge to mild, easy-to-eat meals and shows toddler notes')}
      <label class="field" style="margin:10px 0 0"><span>Toddler's name (optional)</span><input type="text" data-change="set-plain" data-path="kidName" value="${esc(s.kidName || '')}" placeholder="Used when you rate meals" autocomplete="off"><div class="hint">Stays on this phone.</div></label>
      <label class="field" style="margin:10px 0 14px"><span>Foods to avoid</span><input type="text" data-change="set-text" data-path="avoid" value="${esc(s.avoid)}" placeholder="e.g. mushrooms, olives"><div class="hint">Comma-separated. Recipes that use these are skipped.</div></label>
    </div></section>

    <section class="set-group"><h2>Stores</h2><div class="panel">
      <div class="switch"><span class="lbl">Whole Foods<small>${esc(s.stores.wfm)}, CT. Sales flyer and shelf prices</small></span></div>
      ${sw('prime', s.prime, 'Use Prime member prices')}
      <div class="switch"><span class="lbl">Big Y<small>${esc(s.stores.bigy)}, CT. Enter Big Y prices on any list item</small></span></div>
      <div class="switch"><span class="lbl">Costco<small>Bulk staples go on the Costco list when the pantry runs low</small></span></div>
      ${sw('includeOptional', s.includeOptional, 'Include optional garnishes on the list', 'Cilantro, sesame seeds and the like')}
    </div>${flyerStatus()}</section>`;
  }
  const P = s.prep;
  html += `<section class="set-group"><h2>Prep and reminders</h2><p class="hint">Used for the prep list and the calendar alerts it adds.</p><div class="panel">
      <div class="switch"><span class="lbl">Prep day<small>When you shop and prep for the week</small></span><select data-change="set-prep" data-path="day" data-num="1" style="width:auto">${C.DAYS_LONG.map((d, i) => `<option value="${i}" ${P.day === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
      <label class="switch"><span class="lbl">Prep starts at</span><input type="time" data-change="set-prep" data-path="time" value="${esc(P.time)}" style="width:auto"></label>
      <label class="switch"><span class="lbl">Night-before reminders at<small>Thawing and anything best done the night before</small></span><input type="time" data-change="set-prep" data-path="remind" value="${esc(P.remind)}" style="width:auto"></label>
      <label class="switch"><span class="lbl">Dinner is ready at<small>For the optional start-dinner alerts</small></span><input type="time" data-change="set-prep" data-path="dinner" value="${esc(P.dinner)}" style="width:auto"></label>
    </div></section>`;
  html += `<section class="set-group"><h2>Cooking timers</h2><div class="panel" style="padding-bottom:12px">
      <p class="small" style="margin-top:12px">Tap any time in a recipe to start one. It keeps the screen on and rings for up to two minutes, or until you stop it. Sunday Table has to be on screen to ring; if you leave, the count carries on and shows when you come back.</p>
      <div class="row-actions"><button class="btn" data-act="timer-sound">${icon('bell')} Play the timer sound</button></div>
    </div></section>`;
  html += `<section class="set-group"><h2>Theme</h2><div class="themes">${THEMES.map(([k, l, c]) => `<button class="theme-sw" data-act="theme" data-v="${k}" aria-pressed="${s.theme === k}"><span class="dots">${c.map((x) => `<i style="background:${x}"></i>`).join('')}</span><b>${l}</b></button>`).join('')}</div></section>`;
  html += `<section class="set-group" id="set-share"><h2>Family sharing</h2><div class="panel" style="padding-bottom:12px">`;
  if (viewer) {
    html += `<p style="margin-top:12px">This phone follows the planner's week. ${S.family ? `Last update ${esc(timeAgo(S.family.publishedAt))}.` : ''}</p>
      <div class="row-actions"><button class="btn" data-act="passcode">${icon('key')} Change passcode</button><button class="btn primary" data-act="sync-pill">${icon('refresh-cw')} Check for updates</button></div>`;
  } else {
    html += `<p class="small" style="margin-top:12px">Megan's phone reads the locked week from your GitHub repo. It's encrypted with the family passcode, so the public file is unreadable without it.</p>
      <label class="field"><span>Family passcode</span><input type="password" autocomplete="new-password" data-change="sync-text" data-path="passcode" value="${esc(st.sync.passcode)}" placeholder="Something both of you will remember"></label>
      <label class="field"><span>GitHub key for publishing</span><input type="password" autocomplete="off" data-change="sync-text" data-path="token" value="${esc(st.sync.token)}" placeholder="github_pat_…"><div class="hint">A fine-grained token with Contents read and write on andrew-justice/sunday-table only. It stays on this phone.</div></label>
      <div class="row-actions"><button class="btn primary" data-act="publish" ${st.sync.token && st.sync.passcode ? '' : 'disabled'}>${icon('cloud-upload')} Share this week now</button></div>
      <p class="hint">${st.sync.lastPublished ? `Last shared ${esc(timeAgo(st.sync.lastPublished))}. ` : ''}The week is shared automatically when you lock it.</p>`;
  }
  html += `</div></section>`;
  if (!viewer) {
    html += `<section class="set-group" id="set-ai"><h2>Claude (optional)</h2><div class="panel" style="padding-bottom:12px">
      <p class="small" style="margin-top:12px">Adds receipt reading, pantry photos, PDF and Word cookbooks, and fresh swap ideas. Everything else works without it. Usage is billed to your Anthropic account, usually a few cents per photo.</p>
      <label class="field"><span>Anthropic API key</span><input type="password" autocomplete="off" data-change="ai-text" data-path="key" value="${esc(st.ai.key)}" placeholder="sk-ant-…"></label>
      <label class="field"><span>Model</span><input type="text" data-change="ai-text" data-path="model" value="${esc(st.ai.model)}"></label>
      <div class="row-actions"><button class="btn" data-act="ai-test" ${st.ai.key ? '' : 'disabled'}>${icon('wand-sparkles')} Test the key</button></div>
    </div></section>
    <section class="set-group"><h2>Recipes</h2><div class="panel" style="padding-bottom:12px">
      <p class="small" style="margin-top:12px">${st.imported.length} imported. Add recipes from a saved web page (.html), PDF, Word file (.docx), text, or a recipe pack from Claude (.json).</p>
      <div class="row-actions"><button class="btn primary" data-act="import-open">${icon('upload')} Import recipes</button></div></div></section>
    <section class="set-group"><h2>Your data</h2><div class="panel" style="padding-bottom:12px">
      <p class="small" style="margin-top:12px">Everything is stored on this phone. Back it up before switching phones.</p>
      <div class="row-actions"><button class="btn" data-act="backup">${icon('download')} Back up</button><button class="btn" data-act="restore">${icon('upload')} Restore</button></div>
      <div class="row-actions"><button class="btn" data-act="switch-role">${icon('users')} Switch to viewer mode</button><button class="btn danger" data-act="reset">${icon('trash-2')} Reset app</button></div>
    </div></section>`;
  } else {
    html += `<div class="row-actions"><button class="btn" data-act="switch-role">${icon('users')} Switch to planner mode</button></div>`;
  }
  html += `<p class="hint" style="margin:26px 0 8px">Sunday Table for Andrew and Megan. Nutrition from USDA FoodData Central (SR Legacy) and Whole Foods product labels. Prices and sales from Whole Foods Market South Windsor; Big Y and Costco prices are estimates until you enter them. Icons by Lucide.</p>`;
  return html;
}

function flyerStatus() {
  const d = S.base.deals;
  if (!d || !d.items?.length) return `<p class="hint">No sales flyer loaded yet. The weekly update adds it every Wednesday.</p>`;
  const end = d.items.map((x) => x.t).filter(Boolean).sort().pop();
  const fresh = d.fetched ? timeAgo(d.fetched) : 'unknown';
  const p = S.base.prices;
  return `<p class="hint">Sales flyer: ${d.items.length} deals${end ? ` through ${esc(C.fmtDay(C.parseISO(end)))}` : ''}, checked ${esc(fresh)}.${p?.fetched ? ` Shelf prices checked ${esc(timeAgo(p.fetched))}.` : ''}</p>`;
}

// ---------- generic setters ----------
function setPath(obj, path, v) { const ks = path.split('.'); let o = obj; for (const k of ks.slice(0, -1)) o = o[k]; o[ks.at(-1)] = v; }
function getPath(obj, path) { return path.split('.').reduce((o, k) => o?.[k], obj); }
function changed(reindex = false) {
  commit({ reindex });
  if (S.state.week && S.state.week.status !== 'locked') replanHint();
}
let hintT = null;
function replanHint() { clearTimeout(hintT); hintT = setTimeout(() => toast('Settings saved. Re-plan the week to use them?', { label: 'Re-plan', fn: () => { go('#/week'); setTimeout(() => document.querySelector('[data-act="replan"]')?.click(), 60); } }), 400); }

on('set-bool', (el) => { setPath(S.state.settings, el.dataset.path, el.checked); changed(el.dataset.path === 'prime'); });
on('set-num', (el) => { setPath(S.state.settings, el.dataset.path, Math.max(0, +el.value || 0)); changed(); });
on('set-text', (el) => { setPath(S.state.settings, el.dataset.path, el.value); changed(); });
on('set-plain', (el) => { setPath(S.state.settings, el.dataset.path, el.value.trim()); save(); });
on('set-prep', (el) => {
  const v = el.dataset.num ? +el.value : el.value;
  if (v === '' || v == null) return;
  S.state.settings.prep[el.dataset.path] = v;
  save();
  toast('Saved.');
});
on('set-val', (el) => { setPath(S.state.settings, el.dataset.path, el.dataset.num ? +el.dataset.v : el.dataset.v); changed(); });
on('set-step', (el) => {
  const p = el.dataset.path;
  const v = Math.max(+el.dataset.min, Math.min(+el.dataset.max, (getPath(S.state.settings, p) || 0) + Number(el.dataset.d)));
  setPath(S.state.settings, p, v); changed();
});
on('day', (el) => { const d = S.state.settings.meals[el.dataset.meal].days; d[+el.dataset.i] = !d[+el.dataset.i]; changed(); });
on('season', (el) => {
  const s = S.state.settings;
  s.season = el.dataset.v;
  const preset = C.SEASON_PRESETS[s.season] || {};
  const notes = [];
  for (const [k, v] of Object.entries(preset)) if (s.kitchen[k] !== v) { s.kitchen[k] = v; notes.push(`grill ${v ? 'on' : 'off'}`); }
  changed();
  if (notes.length) toast(`${s.season[0].toUpperCase() + s.season.slice(1)}: ${notes.join(', ')}.`);
});
on('timer-sound', () => trySound());
on('theme', (el) => { S.state.settings.theme = el.dataset.v; applyTheme(el.dataset.v); commit(); });
on('sync-text', (el) => { S.state.sync[el.dataset.path] = el.value.trim(); save(); S.render(); });
on('ai-text', (el) => { S.state.ai[el.dataset.path] = el.value.trim(); save(); S.render(); });
on('publish', () => publishNow());
on('ai-test', async () => {
  toast('Checking the key…');
  try { const m = await testAI(); toast(`Claude is connected (${m}).`); } catch (e) { toast(e.message); }
});
on('backup', () => download(`sunday-table-backup-${C.isoDate(new Date())}.json`, JSON.stringify(S.state)));
on('restore', () => {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = async () => {
    try {
      const st = JSON.parse(await inp.files[0].text());
      if (!st || !st.settings) throw new Error('That file is not a Sunday Table backup.');
      localStorage.setItem('sundaytable.v1', JSON.stringify(st));
      location.reload();
    } catch (e) { toast(e.message); }
  };
  inp.click();
});
on('reset', () => confirmSheet('Reset Sunday Table?', 'This erases your plan, pantry, prices, imported recipes and settings on this phone. Back up first if you might want them.', 'Erase everything', () => { localStorage.removeItem('sundaytable.v1'); location.hash = ''; location.reload(); }, true));
on('switch-role', () => {
  const to = S.state.role === 'viewer' ? 'planner' : 'viewer';
  confirmSheet(`Switch to ${to} mode?`, to === 'viewer' ? 'This phone will show the shared week instead of planning its own. Your planning data stays saved here.' : 'This phone will plan its own weeks.', 'Switch', () => { S.state.role = to; save(true); go('#/week'); S.render(); });
});
