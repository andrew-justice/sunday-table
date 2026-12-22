// Recipe library, recipe detail, cook mode, nutrition label
import * as C from './core.js';
import { S, esc, icon, on, $, toast, sheet, closeSheet, save, commit } from './ui.js';
import { go, recipeHasDeal } from './app.js';
import { openImport } from './importer.js';

const lib = { q: '', f: new Set(), c: '' };

// Cuisine groups for the library filter, matched against each recipe's cuisine text (first match wins)
const REGIONS = [
  ['asian', 'Asian', /thai|vietnam|korea|japan|chinese|asian/i],
  ['french', 'French', /french/i],
  ['greek', 'Greek', /greek/i],
  ['indian', 'Indian', /indian/i],
  ['italian', 'Italian', /italian/i],
  ['med', 'Mediterranean and Middle Eastern', /mediterr|middle east|leban|turk|morocc/i],
  ['latin', 'Mexican, Latin and Caribbean', /mexic|latin|cuba|peru|argentin|caribb/i],
  ['europe', 'Other European', /spanish|british|european|scandinav|polish/i],
  ['american', 'American and Tex-Mex', /./], // everything else; keep last
];
const NEWEST = 'classics-2026'; // the set behind the New filter
export function regionOf(r) { return (REGIONS.find(([, , re]) => re.test(r.cuisine || '')) || REGIONS[REGIONS.length - 1])[0]; }

export function recipeCost(r) {
  let c = 0, known = false;
  for (const ing of r.ing) {
    if (ing.opt) continue;
    const it = S.ctx.items.get(ing.k);
    if (!it || it.free || it.staple || !it.wfm) continue;
    const base = C.wfmBase(it, S.ctx, S.state).regular;
    if (base == null) continue;
    const d = C.dealFor(it, S.ctx, S.state);
    const perG = it.sold === 'lb' ? base / 453.592 : base / (it.pack?.g || 1);
    const g = ing.g ?? ing.q * (C.unitGrams(it, ing.u) || 0);
    c += g * perG * (d && d.confirmed ? d.factor : 1);
    known = true;
  }
  return known ? c / (r.serves || 4) : null;
}

function findRecipe(id) {
  return S.ctx.recipes.get(id) || S.family?.recipes?.[id] || null;
}
function itemFor(key) { return S.ctx.items.get(key) || S.family?.items?.[key] || null; }

// ---------------- library ----------------
const FILTERS = [['dinner', 'Dinner'], ['lunch', 'Lunch'], ['fast', '20 min or less'], ['veg', 'Vegetarian'], ['toddler', 'Toddler favorites'], ['season', 'In season'], ['sale', 'On sale'], ['loved', 'Loved'], ['fav', 'Favorites'], ['new', 'New'], ['imported', 'Imported']];
export function renderRecipes() {
  const st = S.state;
  const all = [...S.ctx.recipes.values()];
  let rs = all;
  const f = lib.f;
  const season = st.settings?.season || C.seasonFor(new Date());
  if (lib.c) rs = rs.filter((r) => regionOf(r) === lib.c);
  if (f.has('season')) rs = rs.filter((r) => (r.season || []).includes(season));
  if (f.has('dinner')) rs = rs.filter((r) => r.meal !== 'lunch');
  if (f.has('lunch')) rs = rs.filter((r) => r.meal !== 'dinner');
  if (f.has('fast')) rs = rs.filter((r) => r.time <= 20);
  if (f.has('veg')) rs = rs.filter((r) => ['vegetarian', 'eggs', 'tofu'].includes(r.protein));
  if (f.has('toddler')) rs = rs.filter((r) => (r.kid ?? 2) >= 3);
  if (f.has('sale')) rs = rs.filter((r) => recipeHasDeal(r));
  if (f.has('fav')) rs = rs.filter((r) => st.favorites?.[r.id]);
  if (f.has('loved')) rs = rs.filter((r) => C.ratingStats(st, r.id)?.loved);
  if (f.has('new')) rs = rs.filter((r) => r.set === NEWEST);
  if (f.has('imported')) rs = rs.filter((r) => r.src === 'import');
  rs.sort((a, b) => a.name.localeCompare(b.name));
  const allowed = (r) => C.allowedRecipe(r, null, st.settings);
  let html = `<div class="page-head"><h1>Recipes</h1><div class="kicker">${S.ctx.recipes.size} recipes, every one 30 minutes or less</div></div>
    <div class="search">${icon('search')}<input type="search" id="libQ" placeholder="Search recipes or ingredients" value="${esc(lib.q)}" aria-label="Search recipes"></div>
    <div class="chips" style="margin-top:10px">${FILTERS.map(([k, l]) => `<button class="chip-btn" data-act="lib-f" data-k="${k}" aria-pressed="${f.has(k)}">${k === 'season' ? `In season (${season})` : l}</button>`).join('')}</div>
    <div class="lib-cuisine"><select data-change="lib-c" aria-label="Cuisine"><option value="">All cuisines (${all.length})</option>${REGIONS.map(([k, l]) => { const n = all.filter((r) => regionOf(r) === k).length; return n ? `<option value="${k}" ${lib.c === k ? 'selected' : ''}>${l} (${n})</option>` : ''; }).join('')}</select></div>
    ${st.role === 'planner' ? `<div class="row-actions"><button class="btn small" data-act="import-open">${icon('upload')} Import recipes</button></div>` : ''}
    <ul class="rlist" id="libList">`;
  for (const r of rs) {
    const per = recipeCost(r);
    const text = (r.name + ' ' + r.cuisine + ' ' + r.ing.map((i) => S.ctx.items.get(i.k)?.name || i.k).join(' ')).toLowerCase();
    html += `<li data-text="${esc(text)}" ${lib.q && !text.includes(lib.q.toLowerCase()) ? 'hidden' : ''}><button data-act="open-recipe" data-id="${esc(r.id)}">
      <div class="meal-name">${esc(r.name)}</div>
      <div class="meta"><span>${icon('clock')} ${r.time} min</span><span>${esc(r.meal === 'both' ? 'Lunch or dinner' : r.meal === 'lunch' ? 'Lunch' : 'Dinner')}</span>${per != null ? `<span>${C.money(per)}/serving</span>` : ''}${recipeHasDeal(r) ? `<span class="tag deal">${icon('tag')} Sale</span>` : ''}${st.favorites?.[r.id] ? `<span>${icon('star')}</span>` : ''}${C.ratingStats(st, r.id)?.loved ? `<span class="tag ok">${icon('heart')} Loved</span>` : ''}${!allowed(r) ? `<span class="tag">Off in your kitchen settings</span>` : ''}${r.src === 'import' ? `<span class="tag">Imported</span>` : ''}</div>
    </button></li>`;
  }
  html += `</ul>`;
  if (!rs.length) html += `<div class="empty"><p>No recipes match those filters.</p></div>`;
  setTimeout(() => {
    const q = $('#libQ');
    if (!q) return;
    q.addEventListener('input', () => {
      lib.q = q.value.trim();
      const t = lib.q.toLowerCase();
      document.querySelectorAll('#libList li').forEach((li) => { li.hidden = t && !li.dataset.text.includes(t); });
    });
  });
  return html;
}
on('lib-f', (el) => { const k = el.dataset.k; if (lib.f.has(k)) lib.f.delete(k); else lib.f.add(k); S.render(); });
on('lib-c', (el) => { lib.c = el.value; S.render(); });
on('open-recipe', (el) => go(`#/recipe/${encodeURIComponent(el.dataset.id)}`));
on('import-open', () => openImport());

// ---------------- detail ----------------
export function renderRecipe(id, params) {
  const r = findRecipe(id);
  if (!r) return `<div class="empty"><h2>Recipe not found</h2><p>It may have been removed.</p><button class="btn" data-act="back">Back</button></div>`;
  const n = Math.max(1, +(params.n || r.serves));
  const f = n / (r.serves || 4);
  const st = S.state;
  const itemMap = new Map([...S.ctx.items, ...Object.entries(S.family?.items || {})]);
  const nut = C.recipeNutrition(r, itemMap);
  const sv = C.servingInfo(r, itemMap, n);
  const per = st.role === 'planner' ? recipeCost(r) : null;
  const spice = ['Mild', 'Gently spiced', 'Spicy'][r.spice || 0];
  let html = `<button class="btn ghost back" data-act="back">${icon('chevron-left')} Back</button>
    <div class="recipe-head"><div class="meal-kind">${esc(r.cuisine || '')}${r.src === 'import' ? ' (imported)' : ''}</div><h1>${esc(r.name)}</h1>${r.desc ? `<p class="desc">${esc(r.desc)}</p>` : ''}</div>
    <div class="facts"><div><b>${r.time} min</b><span>${r.active && r.active < r.time ? `${r.active} hands-on` : 'total'}</span></div><div><b>${Math.round(nut.per.kcal || 0)}</b><span>calories per serving${nut.partial ? '*' : ''}</span></div><div><b>${per != null ? C.money(per) : spice}</b><span>${per != null ? 'per serving' : 'heat'}</span></div></div>
    <div class="row-actions" style="margin-top:0">
      <span class="stepper" aria-label="Servings"><button data-act="serv" data-id="${esc(id)}" data-n="${Math.max(1, n - 1)}" aria-label="Fewer servings">−</button><span>${n}</span><button data-act="serv" data-id="${esc(id)}" data-n="${n + 1}" aria-label="More servings">+</button></span>
      <button class="btn primary" data-act="cook" data-id="${esc(id)}" data-n="${n}">${icon('chef-hat')} Start cooking</button>
    </div>`;
  if (st.role === 'planner') {
    const hist = st.ratings?.[r.id] || [];
    if (hist.length) {
      const kid = st.settings.kidName?.trim() || 'the toddler';
      const last = hist.slice(-3).reverse().map((h) => `${C.RATING_LABEL[h.s] || 'Rated'}${h.k === true ? `, ${kid} ate it` : h.k === false ? `, ${kid} passed` : ''} (${C.fmtDay(C.parseISO(h.d || h.w))})`);
      html += `<p class="rated">${icon(hist.at(-1).s === 2 ? 'heart' : hist.at(-1).s === -1 ? 'thumbs-down' : 'check')}<span><b>Your ratings:</b> ${esc(last.join('; '))}</span></p>`;
    }
  }
  if (r.toddler) html += `<div class="toddler">${icon('baby')}<div><b>For the toddler:</b> ${esc(r.toddler)}</div></div>`;
  html += `<section class="section"><h2>Ingredients <span class="muted small">for ${n}</span></h2><ul class="ing-list">`;
  for (const ing of r.ing) {
    const it = itemFor(ing.k);
    if (!it) continue;
    const text = ing.k === 'water' ? `${C.fmtQty(ing.q * f)} ${C.unitLabel(ing.u, ing.q * f)} water` : C.ingText(ing, it, f);
    html += `<li class="${ing.opt ? 'opt' : ''}"><input type="checkbox" aria-label="Have ${esc(text)}"><div>${esc(text)}${ing.note ? `<div class="note">${esc(ing.note)}</div>` : ''}${ing.opt ? `<div class="note">Optional</div>` : ''}</div><span class="no">${it.no ? '#' + it.no : ''}</span></li>`;
  }
  html += `</ul></section><section class="section"><h2>Steps</h2><ol class="steps">`;
  for (const s of r.steps) html += `<li><div>${timerize(esc(s))}</div></li>`;
  html += `</ol>${r.tip ? `<p class="tip"><b>Tip:</b> ${esc(r.tip)}</p>` : ''}</section>`;
  html += `<section class="section"><h2>Nutrition</h2>${nutritionLabel(nut, sv, n)}</section>`;
  if (st.role === 'planner') {
    html += `<div class="row-actions">
      <button class="btn" data-act="fav" data-id="${esc(id)}">${icon('star')} ${st.favorites?.[id] ? 'Favorited' : 'Favorite'}</button>
      <button class="btn" data-act="never" data-id="${esc(id)}">${icon('thumbs-down')} ${st.never?.[id] ? 'Suggest again' : "Don't suggest"}</button>
      ${st.week && st.week.status !== 'locked' ? `<button class="btn" data-act="add-to-week" data-id="${esc(id)}">${icon('calendar-days')} Put in this week</button>` : ''}
      ${r.src === 'import' ? `<button class="btn danger" data-act="del-import" data-id="${esc(id)}">${icon('trash-2')} Delete</button>` : ''}
    </div>`;
  }
  if (r.source) html += `<p class="hint">Source: ${esc(r.source)}</p>`;
  return html;
}
function timerize(s) {
  return s.replace(/(\d+)(?:\s*(?:–|-|to)\s*(\d+))?\s*(minutes?|min)\b/g, (m, a, b) => `<button class="timer-chip" data-act="timer" data-min="${b || a}">${icon('timer')} ${m}</button>`);
}
on('back', () => { if (history.length > 1) history.back(); else go('#/week'); });
on('serv', (el) => {
  const p = new URLSearchParams(location.hash.split('?')[1] || '');
  p.set('n', el.dataset.n);
  history.replaceState(null, '', `#/recipe/${encodeURIComponent(el.dataset.id)}?${p}`);
  S.route.params = Object.fromEntries(p);
  S.render();
});
on('fav', (el) => { const id = el.dataset.id; S.state.favorites[id] = !S.state.favorites[id]; if (!S.state.favorites[id]) delete S.state.favorites[id]; commit(); });
on('never', (el) => { const id = el.dataset.id; S.state.never[id] = !S.state.never[id]; if (!S.state.never[id]) delete S.state.never[id]; commit(); toast(S.state.never[id] ? "Won't suggest this one." : 'Back in the rotation.'); });
on('del-import', (el) => {
  const id = el.dataset.id;
  S.state.imported = S.state.imported.filter((r) => r.id !== id);
  commit({ reindex: true });
  go('#/recipes');
});
on('add-to-week', (el) => {
  const wk = S.state.week;
  const r = findRecipe(el.dataset.id);
  const slots = wk.slots.filter((x) => (r.meal === 'both' || x.meal === r.meal) && !x.leftoverOf);
  sheet(`Put ${r.name} in`, `<ul class="opt-list">${slots.map((x) => {
    const d = C.addDays(C.parseISO(wk.start), x.day);
    const cur = x.rid ? S.ctx.recipes.get(x.rid)?.name : 'No cooking';
    return `<li><button class="opt" data-act="place" data-slot="${x.id}" data-id="${esc(r.id)}"><div class="grow"><b>${C.DAYS_LONG[d.getDay()]} ${x.meal}</b><div class="small muted">Replaces ${esc(cur || '')}</div></div></button></li>`;
  }).join('')}</ul>`, { tall: true, focus: false });
});
on('place', (el) => {
  const sl = S.state.week.slots.find((x) => x.id === el.dataset.slot);
  sl.rid = el.dataset.id; sl.pinned = true; sl.useLeftover = false; sl.leftoverOf = null;
  closeSheet(); commit();
  go('#/week');
});

// ---------------- nutrition ----------------
const DV = { fat: 78, satfat: 20, chol: 300, sodium: 2300, carbs: 275, fiber: 28, protein: 50, vitd: 20, calcium: 1300, iron: 18, potassium: 4700 };
function pct(k, v) { return DV[k] ? `${Math.round(v / DV[k] * 100)}%` : ''; }
export function nutritionLabel(nut, sv, n) {
  const p = nut.per || {};
  const g = (v, u = 'g') => `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10}${u}`;
  const row = (label, k, u, sub) => `<div class="row ${sub ? 'sub' : ''}"><span>${sub ? label : `<b>${label}</b>`} ${g(p[k] || 0, u)}</span><b>${pct(k, p[k] || 0)}</b></div>`;
  return `<div class="nf" role="table" aria-label="Nutrition facts per serving">
    <h3>Nutrition Facts</h3>${sv ? `<div class="small">${n} servings per recipe</div><div class="sv"><b>Serving size</b><b>${esc(sv.text)}</b></div>` : '<div class="small">Per serving</div>'}<div class="rule-thick"></div>
    <div class="cal"><span>Calories</span><b>${Math.round(p.kcal || 0)}</b></div><div class="rule-mid"></div>
    <div class="row" style="border-top:0"><span></span><b>% Daily Value</b></div>
    ${row('Total Fat', 'fat', 'g')}${row('Saturated Fat', 'satfat', 'g', true)}${row('Cholesterol', 'chol', 'mg')}${row('Sodium', 'sodium', 'mg')}
    ${row('Total Carbohydrate', 'carbs', 'g')}${row('Dietary Fiber', 'fiber', 'g', true)}${row('Total Sugars', 'sugar', 'g', true)}${row('Protein', 'protein', 'g')}
    <div class="rule-thick"></div>
    ${row('Vitamin D', 'vitd', 'mcg')}${row('Calcium', 'calcium', 'mg')}${row('Iron', 'iron', 'mg')}${row('Potassium', 'potassium', 'mg')}
    <div class="foot">Calculated from USDA FoodData Central (SR Legacy) values for each ingredient, with sodium from the Whole Foods product labels where they list it; optional garnishes not included.${sv ? ' Serving size is estimated from the ingredients using standard cooking yields: meat shrinks, while pasta and rice absorb water.' : ''}${nut.partial ? ' * Some imported ingredients have no nutrition data, so totals are low.' : ''}</div></div>`;
}

// ---------------- cook mode ----------------
let cook = null;
on('cook', async (el) => {
  const r = findRecipe(el.dataset.id);
  if (!r) return;
  cook = { r, i: 0, n: +el.dataset.n, timers: [], lock: null };
  try { if ('wakeLock' in navigator) cook.lock = await navigator.wakeLock.request('screen'); } catch (e) { /* screen may still sleep */ }
  drawCook();
});
function drawCook() {
  let el = document.getElementById('cook');
  if (!el) { el = document.createElement('div'); el.id = 'cook'; el.className = 'cook'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Cooking mode'); document.body.appendChild(el); }
  const { r, i } = cook;
  const last = i === r.steps.length - 1;
  el.innerHTML = `<div class="cook-top"><h2>${esc(r.name)}</h2><button class="icon-btn" data-act="cook-close" aria-label="Exit cooking mode">${icon('x')}</button></div>
    <div class="timers">${cook.timers.map((t, k) => `<span class="timer ${t.left <= 0 ? 'done' : ''}">${icon('timer')} ${fmtT(t.left)} <button class="icon-btn" style="width:28px;height:28px" data-act="timer-del" data-k="${k}" aria-label="Clear timer">${icon('x')}</button></span>`).join('')}</div>
    <div class="cook-step"><div class="n">Step ${i + 1} of ${r.steps.length}</div><p>${timerize(esc(r.steps[i]))}</p></div>
    <div class="cook-nav"><button class="btn" data-act="cook-prev" ${i === 0 ? 'disabled' : ''}>${icon('chevron-left')} Back</button><button class="btn primary" data-act="${last ? 'cook-close' : 'cook-next'}">${last ? 'Done' : 'Next'} ${last ? icon('check') : icon('chevron-right')}</button></div>`;
}
function fmtT(s) { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
on('cook-next', () => { cook.i = Math.min(cook.r.steps.length - 1, cook.i + 1); drawCook(); });
on('cook-prev', () => { cook.i = Math.max(0, cook.i - 1); drawCook(); });
on('cook-close', () => {
  document.getElementById('cook')?.remove();
  if (cook?.lock) cook.lock.release().catch(() => {});
  cook?.timers.forEach((t) => clearInterval(t.h));
  cook = null;
});
on('timer', (el) => {
  const min = +el.dataset.min;
  const t = { left: min * 60, h: null };
  t.h = setInterval(() => {
    t.left -= 1;
    if (t.left === 0) { try { navigator.vibrate?.([300, 120, 300]); } catch (e) {} toast(`Timer done (${min} min).`); }
    if (document.getElementById('cook')) drawCook();
    if (t.left < -600) clearInterval(t.h);
  }, 1000);
  if (cook) { cook.timers.push(t); drawCook(); }
  else { cook = { r: findRecipe(S.route.id), i: 0, n: 4, timers: [t], lock: null }; drawCook(); }
  toast(`${min}-minute timer started.`);
});
on('timer-del', (el) => { const t = cook.timers.splice(+el.dataset.k, 1)[0]; if (t) clearInterval(t.h); drawCook(); });
