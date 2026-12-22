// Sunday Table — main app: boot, routing, week and shopping list
import * as C from './core.js';
import { S, loadState, save, reindex, commit, esc, icon, on, $, toast, sheet, closeSheet, confirmSheet, costChip, timeAgo, plural } from './ui.js';
import { renderRecipes, renderRecipe, recipeCost } from './recipes-view.js';
import { renderPantry } from './pantry-view.js';
import { renderSettings, applyTheme } from './settings-view.js';
import * as Sync from './sync.js';
import { hasAI, freshIdea } from './ai.js';
import { fromAIRecipe, finalizeRecipe } from './importer.js';
import { renderPrep, prepCardHtml } from './prep-view.js';
import { spendingHtml } from './receipts.js';
import { run as runTimers } from './timers.js';

const TABS = {
  planner: [['week', 'Week', 'calendar-days'], ['recipes', 'Recipes', 'book-open'], ['list', 'List', 'list-checks'], ['pantry', 'Pantry', 'refrigerator'], ['settings', 'Settings', 'settings']],
  viewer: [['week', 'Week', 'calendar-days'], ['list', 'List', 'list-checks'], ['recipes', 'Recipes', 'book-open'], ['settings', 'Settings', 'settings']],
};

// ---------------- boot ----------------
async function boot() {
  S.state = loadState();
  applyTheme(S.state.settings.theme);
  try {
    S.base = await loadBase();
  } catch (e) {
    $('#view').innerHTML = `<div class="empty"><h2>Couldn't load the recipe data</h2><p>${esc(e.message)}. Check your connection and reload.</p><button class="btn primary" onclick="location.reload()">Reload</button></div>`;
    return;
  }
  reindex();
  S.render = render;
  window.addEventListener('hashchange', () => { parseRoute(); render(); window.scrollTo(0, 0); });
  parseRoute();
  if (S.state.role === 'viewer') {
    S.family = Sync.loadCachedFamily();
    render();
    refreshFamily(false);
  } else {
    rolloverWeek();
    startTracking();
    render();
    maybeAutoPublishDeals();
  }
  registerSW();
  runTimers();
  // A home-screen app can stay open for days: catch a new day or a finished week when it comes back
  let day = C.isoDate(new Date());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || S.state.role !== 'planner') return;
    const now = C.isoDate(new Date());
    if (now === day) return;
    day = now;
    rolloverWeek();
    render();
  });
}

async function loadBase() {
  const get = (u) => fetch(u, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(`${u} returned ${r.status}`); return r.json(); });
  const opt = (u) => get(u).catch(() => null);
  const [catalog, recipes, deals, prices] = await Promise.all([get('data/catalog.json'), get('data/recipes.json'), opt('data/deals.json'), opt('data/prices.json')]);
  return { catalog, recipes, deals, prices };
}

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  const hadWorker = !!navigator.serviceWorker.controller;
  let told = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker || told) return; // first install: nothing to reload
    told = true;
    toast('Sunday Table was updated.', { label: 'Reload', fn: () => location.reload() });
  });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// archive a finished week so it informs variety next time, and settle what its meals used
function rolloverWeek() {
  const wk = S.state.week;
  if (!wk) return;
  const end = C.addDays(C.parseISO(wk.start), 7);
  if (new Date() >= end) {
    S.state.review = C.closeWeek(S.state, S.ctx);
    S.state.history = [...(S.state.history || []), { start: wk.start, rids: wk.slots.map((x) => x.rid).filter(Boolean), planned: wk.plannedCost ?? null }].slice(-12);
    S.state.week = null;
    S.state.list.extra = [];
    S.state.list.checked = {};
    S.state.list.cart = {};
    save();
  }
}

// The planned total stays put as food moves from the list to the pantry to the table: count what leaves the list.
function track(change) {
  const before = currentList();
  change();
  const wk = S.state.week;
  if (!wk) return;
  const after = currentList(), p = (wk.paid ||= { meals: 0, extra: 0, all: 0 });
  p.meals = C.round2(p.meals + before.mealCost - after.mealCost);
  p.extra = C.round2(p.extra + before.extraCost - after.extraCost);
  p.all = C.round2(p.all + before.checkout - after.checkout);
}
// Weeks locked before this was tracked: work out what has already left the list
function startTracking() {
  const st = S.state, wk = st.week;
  if (!wk || wk.paid || wk.status !== 'locked') return;
  C.applyLeftovers(wk.slots, S.ctx, st);
  for (const sl of wk.slots) if (sl.rating && sl.rid && !sl.leftoverOf) C.cookMeal(st, S.ctx, sl); // rated means eaten
  const now = currentList();
  const whole = C.buildList(wk.slots.map((x) => ({ ...x, cooked: false })), S.ctx, { ...st, pantry: { ...st.pantry, items: {} }, list: { extra: [] } });
  const planned = Math.min(whole.mealCost, wk.plannedCost ?? whole.mealCost);
  wk.paid = { meals: C.round2(Math.max(0, planned - now.mealCost)), extra: 0, all: C.round2(Math.max(0, (wk.plannedCost ?? planned) - now.checkout)) };
  save();
}

// ---------------- routing ----------------
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, query] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(query || ''));
  S.route = { tab: parts[0] || 'week', id: parts[1] ? decodeURIComponent(parts[1]) : null, params };
}
export function go(hash) { if (location.hash === hash) { parseRoute(); render(); } else location.hash = hash; }

function render() {
  const st = S.state;
  if (!st.role) { renderTabs(null); $('#view').innerHTML = onboardingHtml(); return; }
  renderTabs(st.role);
  renderSyncPill();
  const r = S.route, v = $('#view');
  let html = '';
  try {
    if (r.tab === 'recipe' && r.id) html = renderRecipe(r.id, r.params);
    else if (r.tab === 'prep') html = renderPrep();
    else if (r.tab === 'recipes') html = renderRecipes(r.params);
    else if (r.tab === 'list') html = st.role === 'viewer' ? viewerListHtml() : listHtml();
    else if (r.tab === 'pantry' && st.role === 'planner') html = renderPantry();
    else if (r.tab === 'settings') html = renderSettings();
    else html = st.role === 'viewer' ? viewerWeekHtml() : weekHtml();
  } catch (e) {
    console.error(e);
    html = `<div class="empty"><h2>Something went wrong on this screen</h2><p>${esc(e.message)}</p></div>`;
  }
  v.innerHTML = html;
}

function renderTabs(role) {
  const t = $('#tabs');
  if (!role) { t.innerHTML = ''; document.querySelector('.tabs').hidden = true; return; }
  document.querySelector('.tabs').hidden = false;
  const cur = S.route.tab === 'recipe' ? 'recipes' : S.route.tab === 'prep' ? 'week' : S.route.tab;
  const listCount = role === 'planner' && S.state.week ? openLineCount() : 0;
  t.innerHTML = TABS[role].map(([k, label, ic]) => `<button class="tab" data-act="tab" data-tab="${k}" ${cur === k ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span>${k === 'list' && listCount ? `<span class="badge">${listCount}</span>` : ''}</button>`).join('');
}
on('tab', (el) => go(`#/${el.dataset.tab}`));

function openLineCount() {
  try {
    const L = currentList();
    return L.lines.filter((l) => !l.covered && !S.state.list.checked[C.lineId(l)]).length;
  } catch (e) { return 0; }
}

function renderSyncPill() {
  const p = $('#syncPill');
  const st = S.state;
  if (st.role === 'viewer') {
    p.hidden = false;
    p.innerHTML = `${icon('refresh-cw')} ${S.family ? 'Updated ' + timeAgo(S.family.publishedAt) : 'Not loaded'}`;
  } else if (st.sync.token && st.sync.passcode) {
    p.hidden = false;
    p.innerHTML = `${icon('users')} ${st.sync.lastPublished ? 'Shared ' + timeAgo(st.sync.lastPublished) : 'Not shared yet'}`;
  } else p.hidden = true;
}
on('sync-pill', () => {
  if (S.state.role === 'viewer') refreshFamily(true);
  else publishNow();
});

// ---------------- onboarding ----------------
function onboardingHtml() {
  return `<div class="onboard">
    <h1>Sunday Table</h1>
    <p class="muted">Quick weeknight meals planned around this week's Whole Foods sales, with the recipes, the shopping list and your pantry in one place.</p>
    <button class="choice" data-act="role" data-role="planner"><b>I plan our meals</b><span>Set the budget, build the week and make the shopping list.</span></button>
    <button class="choice" data-act="role" data-role="viewer"><b>I'm following the plan</b><span>See this week's meals, recipes and shopping list from the planner's phone.</span></button>
  </div>`;
}
on('role', (el) => {
  const role = el.dataset.role;
  if (role === 'viewer') {
    S.state.role = 'viewer';
    save(true);
    go('#/week');
    askPasscode();
    return;
  }
  S.state.role = 'planner';
  save(true);
  const s = S.state.settings;
  sheet('Set up your week', `
    <label class="field"><span>Weekly grocery budget</span><input type="number" inputmode="decimal" id="obBudget" value="${s.budget}" min="20" step="5"></label>
    <div class="switch"><div class="lbl">Dinners<small>Servings each night</small></div>${stepperHtml('obDin', s.meals.dinner.servings)}</div>
    <div class="switch"><div class="lbl">Lunches<small>Servings each day (0 to skip lunches)</small></div>${stepperHtml('obLun', s.meals.lunch.servings)}</div>
    <p class="hint">You can change kitchen equipment, the season, stores, the theme and more in Settings.</p>
    <div class="row-actions"><button class="btn primary" data-act="ob-done">Plan my first week</button></div>`);
});
function stepperHtml(id, v) { return `<span class="stepper"><button type="button" data-act="step" data-for="${id}" data-d="-1" aria-label="Fewer">−</button><span id="${id}">${v}</span><button type="button" data-act="step" data-for="${id}" data-d="1" aria-label="More">+</button></span>`; }
on('step', (el) => { const t = document.getElementById(el.dataset.for); t.textContent = Math.max(0, Math.min(12, (+t.textContent || 0) + Number(el.dataset.d))); });
on('ob-done', () => {
  const s = S.state.settings;
  s.budget = Math.max(20, +$('#obBudget').value || s.budget);
  s.meals.dinner.servings = Math.max(1, +$('#obDin').textContent);
  const l = +$('#obLun').textContent;
  s.meals.lunch.on = l > 0;
  if (l > 0) s.meals.lunch.servings = l;
  closeSheet();
  reindex();
  planWeek();
});

// ---------------- week (planner) ----------------
function weekSlots() { const wk = S.state.week; if (!wk) return []; C.applyLeftovers(wk.slots, S.ctx, S.state); return wk.slots; }
export function currentList() { return C.buildList(weekSlots(), S.ctx, S.state); }

function weekHtml() {
  const st = S.state, s = st.settings, wk = st.week;
  const thisStart = C.isoDate(C.weekStartFor(new Date(), s.weekStart));
  if (!wk) {
    const nd = s.meals.dinner.on ? s.meals.dinner.days.filter(Boolean).length : 0;
    const nl = s.meals.lunch.on ? s.meals.lunch.days.filter(Boolean).length : 0;
    return `<div class="page-head"><h1>Week of ${esc(C.fmtDay(C.parseISO(thisStart)))}</h1></div>${reviewHtml()}
      <div class="empty"><h2>No plan yet</h2>
      <p>${nd} dinners${nl ? ` and ${nl} lunches` : ''} for ${s.meals.dinner.servings}, quick meals under ${s.maxTime} minutes, about ${C.money(s.budget)} for the week.</p>
      <button class="btn primary" data-act="plan">${icon('sparkles')} Plan my week</button>
      ${dealsLine()}</div>`;
  }
  const slots = weekSlots();
  const L = C.buildList(slots, S.ctx, st);
  const cost = C.planCost(L, st);
  const locked = wk.status === 'locked';
  const saleMeals = slots.filter((x) => x.rid && !x.leftoverOf && recipeHasDeal(S.ctx.recipes.get(x.rid))).length;
  const todayIdx = Math.floor((Date.now() - C.parseISO(wk.start).getTime()) / 864e5);
  let html = `<div class="page-head"><h1>Week of ${esc(C.fmtDay(C.parseISO(wk.start)))}</h1>
    <div class="kicker">${esc(C.weekLabel(wk.start))}${saleMeals ? `, ${plural(saleMeals, 'meal uses', 'meals use')} sale items` : ''}</div></div>
    ${ruler(cost, s.budget, C.spentFor(st, wk.start))}${reviewHtml()}`;
  if (cost > s.budget + 0.5 && !locked) {
    html += `<div class="banner warn">${icon('circle-alert')}<div>This plan is ${C.money(cost - s.budget)} over budget. Swap a meal, turn on leftover lunches, or <button class="btn ghost small" data-act="cheapest">see the lowest possible cost</button>.</div></div>`;
  }
  if (locked) {
    html += `<div class="banner">${icon('lock')}<div><b>Week locked.</b> The shopping list is ready${st.sync.lastPublished ? ' and shared with the family' : ''}. Rate a meal after you eat it, and what it used comes out of your pantry.</div></div>
      <div class="week-actions"><button class="btn primary" data-act="tab" data-tab="list">${icon('list-checks')} Open shopping list</button><button class="btn" data-act="unlock">${icon('lock-open')} Unlock to edit</button></div>
      ${prepCardHtml()}`;
  } else {
    html += `<div class="week-actions"><button class="btn primary" data-act="lock">${icon('lock')} Lock week and make list</button><button class="btn" data-act="replan">${icon('refresh-cw')} Re-plan</button></div>
      <p class="hint">Swap anything you're not in the mood for. Pinned meals stay put when you re-plan.</p>`;
  }
  for (let i = 0; i < 7; i++) {
    const daySlots = slots.filter((x) => x.day === i);
    if (!daySlots.length) continue;
    const d = C.addDays(C.parseISO(wk.start), i);
    html += `<section class="day ${i === todayIdx ? 'today' : ''}"><div class="day-date"><b>${C.DAYS[d.getDay()]}</b><span>${d.getDate()}</span></div><div class="meals">`;
    for (const sl of daySlots) html += mealCard(sl, slots, locked, i <= todayIdx);
    html += `</div></section>`;
  }
  return html;
}

function ruler(cost, budget, spent = 0) {
  const max = Math.max(budget * 1.2, cost * 1.05, spent * 1.05, 1);
  const over = cost > budget + 0.5;
  return `<div class="ruler ${over ? 'over' : ''}" role="img" aria-label="Planned ${C.money(cost)} of ${C.money(budget)} budget${spent ? `, ${C.money(spent)} spent` : ''}">
    <div class="ruler-track"><div class="ruler-fill" style="width:${Math.min(100, cost / max * 100).toFixed(1)}%"></div>${spent ? `<div class="ruler-spent-bar" style="width:${Math.min(100, spent / max * 100).toFixed(1)}%"></div>` : ''}<div class="ruler-ticks"></div><div class="ruler-mark" style="left:${(budget / max * 100).toFixed(1)}%"></div></div>
    <div class="ruler-labels"><span>Planned <strong class="num">${C.money(cost)}</strong></span>${spent ? `<span>Spent <strong class="num">${C.money(spent)}</strong></span>` : ''}<span class="muted">Budget ${C.money(budget)}</span></div></div>`;
}

function dealsLine() {
  const d = S.base.deals;
  if (!d || !d.items) return '';
  const matched = [...S.ctx.deals.values()].filter((x) => x.confirmed).length;
  const end = d.items[0]?.t;
  return `<p class="hint" style="margin-top:16px">${d.items.length} Whole Foods ${esc(d.storeName || '')} deals this week${end ? `, through ${esc(C.fmtDay(C.parseISO(end)))}` : ''}; ${matched} match recipe ingredients.</p>`;
}

export function recipeHasDeal(r) {
  if (!r) return false;
  return r.ing.some((ing) => { const it = S.ctx.items.get(ing.k); if (!it || it.staple) return false; const d = C.dealFor(it, S.ctx, S.state); return d && d.confirmed && (d.factor < 0.99 || d.multi); });
}

function mealCard(sl, slots, locked, past = false) {
  const label = sl.meal === 'lunch' ? 'Lunch' : 'Dinner';
  if (sl.leftoverOf) {
    const r = S.ctx.recipes.get(C.effRid(sl, slots));
    return `<div class="meal leftover"><button class="meal-main" data-act="open-slot" data-id="${sl.id}">
      <div class="meal-kind">${label}</div><div class="meal-name">Leftovers: ${esc(r?.name || '')}</div>
      <div class="meta"><span>${icon('utensils')} Cooked extra the night before</span></div></button>
      <div class="meal-tools"><button class="icon-btn" data-act="slot-menu" data-id="${sl.id}" aria-label="Options for ${label}">${icon('sliders-horizontal')}</button></div></div>`;
  }
  if (!sl.rid) {
    return `<div class="meal leftover"><div class="meal-main"><div class="meal-kind">${label}</div><div class="meal-name skip">No cooking</div></div>
      <div class="meal-tools">${locked ? '' : `<button class="icon-btn" data-act="swap" data-id="${sl.id}" aria-label="Choose a recipe">${icon('plus')}</button>`}</div></div>`;
  }
  const r = S.ctx.recipes.get(sl.rid);
  if (!r) return '';
  const per = recipeCost(r);
  const deal = recipeHasDeal(r);
  const kids = S.state.settings.toddler && (r.kid ?? 2) >= 3;
  const extra = sl.extra ? `, +${sl.extra} for lunch` : '';
  return `<div class="meal ${sl.cooked ? 'cooked' : ''}">
    <button class="meal-main" data-act="open-slot" data-id="${sl.id}">
      <div class="meal-kind">${label}${sl.pinned ? ` ${icon('lock')}` : ''}${sl.cooked ? ` ${icon('circle-check')} Cooked` : ''}</div>
      <div class="meal-name">${esc(r.name)}</div>
      <div class="meta"><span>${icon('clock')} ${r.time} min</span><span>${icon('users')} ${sl.servings}${extra}</span>${per != null ? `<span>${C.money(per)}/serving</span>` : ''}${deal ? `<span class="tag deal">${icon('tag')} Sale</span>` : ''}${kids ? `<span title="Toddler favorite">${icon('baby')}</span>` : ''}</div>
    </button>
    <div class="meal-tools">
      ${locked ? '' : `<button class="icon-btn" data-act="swap" data-id="${sl.id}" aria-label="Swap ${label.toLowerCase()}">${icon('shuffle')}</button>`}
      <button class="icon-btn" data-act="slot-menu" data-id="${sl.id}" aria-label="Options for ${label.toLowerCase()}">${icon('sliders-horizontal')}</button>
    </div>${locked && past ? rateRow(sl, r) : ''}</div>`;
}

// ---------------- ratings ----------------
const rateEditing = new Set();
function kidName() { return S.state.settings.kidName?.trim() || 'the toddler'; }
function rateRow(sl, r) {
  const st = S.state, rt = sl.rating;
  const kid = kidName();
  if (rt && !rateEditing.has(sl.id)) {
    const kidDone = rt.k === true || rt.k === false || rt.ks || !st.settings.toddler;
    if (kidDone) {
      const kidTxt = rt.k === true ? `, ${kid} ate it` : rt.k === false ? `, ${kid} passed` : '';
      return `<div class="rate done">${icon(rt.s === 2 ? 'heart' : rt.s === -1 ? 'thumbs-down' : 'check')}<span>${esc(C.RATING_LABEL[rt.s] + kidTxt)}</span><button class="btn ghost small" data-act="rate-edit" data-id="${sl.id}" aria-label="Change rating for ${esc(r.name)}">Change</button></div>`;
    }
    return `<div class="rate"><span class="rate-q">${esc(C.RATING_LABEL[rt.s])}. Did ${esc(kid)} eat it?</span><div class="rate-btns">
      <button data-act="rate-kid" data-id="${sl.id}" data-k="1">Yes</button><button data-act="rate-kid" data-id="${sl.id}" data-k="0">Not really</button><button data-act="rate-kid" data-id="${sl.id}" data-k="">Skip</button></div></div>`;
  }
  return `<div class="rate"><span class="rate-q">How was it?</span><div class="rate-btns" role="group" aria-label="Rate ${esc(r.name)}">
    <button data-act="rate" data-id="${sl.id}" data-s="2">${icon('heart')} Loved it</button><button data-act="rate" data-id="${sl.id}" data-s="1">Fine</button><button data-act="rate" data-id="${sl.id}" data-s="-1">${icon('thumbs-down')} Not again</button></div></div>`;
}
on('rate', (el) => {
  const st = S.state, wk = st.week;
  const sl = wk?.slots.find((x) => x.id === el.dataset.id);
  if (!sl || !sl.rid) return;
  const s = +el.dataset.s;
  const prev = sl.rating ? { ...sl.rating } : null;
  const prevNever = !!st.never[sl.rid], wasCooked = !!sl.cooked;
  const rt = { s, k: prev?.k ?? null, ks: prev?.ks, d: C.isoDate(new Date()), setNever: prev?.setNever };
  if (s === -1 && !prevNever) { st.never[sl.rid] = true; rt.setNever = true; }
  if (s !== -1 && prev?.setNever) { delete st.never[sl.rid]; rt.setNever = false; }
  sl.rating = rt;
  rateEditing.delete(sl.id);
  C.rateMeal(st, sl.rid, { w: wk.start, slot: sl.id, d: rt.d, s, k: rt.k });
  setCooked(sl, true); // you ate it, so it was cooked
  commit();
  const name = S.ctx.recipes.get(sl.rid)?.name || 'that one';
  if (s === -1) {
    toast(`Won't suggest ${name} again.`, { label: 'Undo', fn: () => {
      if (prev) { sl.rating = prev; C.rateMeal(st, sl.rid, { w: wk.start, slot: sl.id, d: prev.d, s: prev.s, k: prev.k ?? null }); } else { delete sl.rating; C.unrateMeal(st, sl.rid, wk.start, sl.id); }
      if (prevNever) st.never[sl.rid] = true; else delete st.never[sl.rid];
      setCooked(sl, wasCooked);
      commit();
    } });
  } else if (s === 2 && prev?.s !== 2) toast(`Noted. ${name} will come up more often.`);
});
on('rate-kid', (el) => {
  const wk = S.state.week;
  const sl = wk?.slots.find((x) => x.id === el.dataset.id);
  if (!sl?.rating) return;
  if (el.dataset.k === '') { sl.rating.k = null; sl.rating.ks = 1; } else { sl.rating.k = el.dataset.k === '1'; delete sl.rating.ks; }
  C.rateMeal(S.state, sl.rid, { w: wk.start, slot: sl.id, k: sl.rating.k });
  commit();
});
on('rate-edit', (el) => { rateEditing.add(el.dataset.id); render(); });

// ---------------- cooked meals and the pantry ----------------
function setCooked(sl, yes) {
  if (!!sl.cooked === yes) return;
  C.applyLeftovers(S.state.week.slots, S.ctx, S.state);
  track(() => { if (yes) C.cookMeal(S.state, S.ctx, sl); else C.uncookMeal(S.state, sl); });
}
// After a week ends, meals nobody marked are taken as made. This says so, and puts food back for any that weren't.
function reviewHtml() {
  const rv = S.state.review;
  if (!rv?.meals?.length) return '';
  const n = rv.meals.length;
  return `<div class="banner review">${icon('refrigerator')}<div><b>Last week's food came out of your pantry.</b> ${n === 1 ? "1 meal wasn't" : `${n} meals weren't`} marked cooked, so ${n === 1 ? 'it was' : 'they were'} counted as made.
    <div class="row-actions"><button class="btn small" data-act="review-open">Didn't make one?</button><button class="btn small" data-act="review-ok">All made</button></div></div></div>`;
}
on('review-ok', () => { S.state.review = null; commit(); });
on('review-open', () => {
  const rv = S.state.review;
  if (!rv) return;
  sheet('What did you make last week?', `<p class="sheet-text">Turn off anything you didn't make, and its food goes back in the pantry.</p>
    <ul class="opt-list">${rv.meals.map((m, i) => `<li><label class="switch"><span class="lbl">${esc(S.ctx.recipes.get(m.rid)?.name || 'Recipe removed')}<small>${C.DAYS_LONG[C.addDays(C.parseISO(rv.start), m.day).getDay()]} ${m.meal}</small></span><input type="checkbox" class="toggle" data-i="${i}" checked></label></li>`).join('')}</ul>
    <div class="row-actions"><button class="btn primary" data-act="review-save">Save</button></div>`, { tall: true, focus: false });
});
on('review-save', () => {
  const skipped = [...document.querySelectorAll('#sheet input[data-i]')].filter((x) => !x.checked).map((x) => S.state.review.meals[+x.dataset.i]);
  for (const m of skipped) C.putBack(S.state, m.used);
  S.state.review = null;
  closeSheet(); commit();
  if (skipped.length) toast(`Put back the food for ${plural(skipped.length, 'meal', 'meals')}.`);
});

function planWeek(keepPinned = false) {
  const v = $('#view');
  v.insertAdjacentHTML('afterbegin', `<div class="center" id="planning"><span class="spinner"></span> Planning your week…</div>`);
  setTimeout(() => {
    const st = S.state;
    const start = st.week?.start || C.isoDate(C.weekStartFor(new Date(), st.settings.weekStart));
    let keep = null;
    if (keepPinned && st.week) {
      keep = C.makeSlots(st, start).map((sl) => {
        const old = st.week.slots.find((x) => x.id === sl.id);
        if (!old || !(old.pinned || old.cooked)) return sl;
        return { ...sl, rid: old.rid, pinned: true, servings: old.servings, ...(old.cooked ? { cooked: true, used: old.used, rating: old.rating } : {}) };
      });
    }
    const wk = C.generatePlan(st, S.ctx, { start, keep });
    if (st.week?.start !== wk.start) st.list.cart = {};
    else if (st.week.paid) wk.paid = st.week.paid;
    st.week = wk;
    st.list.checked = {};
    commit();
    if (wk.cost > st.settings.budget + 0.5) toast(`Best plan found is ${C.money(wk.cost - st.settings.budget)} over budget.`);
  }, 30);
}
on('plan', () => planWeek(false));
on('replan', () => planWeek(true));
on('cheapest', () => {
  const c = C.cheapestWeek(S.state, S.ctx);
  sheet('Lowest-cost week', `<p>With your current meals and servings, the cheapest week Sunday Table can build is about <b>${C.money(c)}</b>.</p>
    <p class="sheet-text">To get closer to your budget: turn on leftover lunches, plan fewer lunches, or lower servings. Items already in your pantry also bring the cost down.</p>
    <div class="row-actions"><button class="btn primary" data-act="sheet-close">OK</button></div>`);
});

on('lock', () => {
  const wk = S.state.week;
  if (!wk) return;
  if (wk.slots.some((x) => !x.rid && !x.leftoverOf && !x.skip)) { /* empty slots are fine */ }
  wk.status = 'locked';
  wk.lockedAt = new Date().toISOString();
  wk.plannedCost = C.round2((wk.paid?.all || 0) + currentList().checkout);
  commit();
  toast('Week locked. Your shopping list is ready.', { label: 'Open list', fn: () => go('#/list') });
  if (S.state.sync.token && S.state.sync.passcode) publishNow(true);
});
on('unlock', () => { S.state.week.status = 'draft'; delete S.state.week.plannedCost; commit(); });

on('open-slot', (el) => {
  const wk = S.state.week; if (!wk) return;
  const sl = wk.slots.find((x) => x.id === el.dataset.id);
  const rid = C.effRid(sl, wk.slots);
  if (!rid) return;
  const d = wk.slots.find((x) => x.id === sl.leftoverOf);
  const n = sl.leftoverOf ? sl.servings : sl.servings + (sl.extra || 0);
  go(`#/recipe/${encodeURIComponent(rid)}?s=${encodeURIComponent(sl.leftoverOf ? d.id : sl.id)}&n=${n}`);
});

// Put another meal in a slot. If the old one was marked cooked, its food goes back first.
export function setMeal(sl, rid) { setCooked(sl, false); C.setMeal(S.state, sl, rid); }

// swap sheet
on('swap', (el) => openSwap(el.dataset.id));
function openSwap(slotId, showAll = false) {
  const wk = S.state.week;
  const sl = wk.slots.find((x) => x.id === slotId);
  const d = C.addDays(C.parseISO(wk.start), sl.day);
  const title = `Swap ${C.DAYS_LONG[d.getDay()]} ${sl.meal}`;
  const opts = C.swapOptions(wk, slotId, S.ctx, S.state, showAll ? 60 : 6);
  const row = (o) => {
    const r = S.ctx.recipes.get(o.rid);
    const dl = o.costDelta;
    return `<li><button class="opt" data-act="swap-pick" data-id="${slotId}" data-rid="${esc(o.rid)}"><div class="grow">
      <div class="meal-name">${esc(r.name)}</div>
      <div class="meta"><span>${icon('clock')} ${r.time} min</span>${recipeHasDeal(r) ? `<span class="tag deal">${icon('tag')} Sale</span>` : ''}${(r.kid ?? 2) >= 3 && S.state.settings.toddler ? `<span>${icon('baby')}</span>` : ''}<span>${esc(r.cuisine)}</span></div></div>
      <span class="delta ${dl < -0.005 ? 'down' : dl > 0.005 ? 'up' : ''}">${dl < -0.005 ? '−' : dl > 0.005 ? '+' : ''}${C.money(Math.abs(dl)).replace('$', '$')}</span></button></li>`;
  };
  sheet(title, `<p class="sheet-text">Best fits for your budget and week, with the change to the week's total.</p>
    <ul class="opt-list">${opts.map(row).join('') || '<li class="muted" style="padding:12px 0">Nothing else fits your settings. Try loosening the time limit or kitchen settings.</li>'}</ul>
    <div class="row-actions">${showAll ? '' : `<button class="btn" data-act="swap-all" data-id="${slotId}">Show more</button>`}<button class="btn" data-act="swap-skip" data-id="${slotId}">No cooking this ${sl.meal}</button></div>
    ${hasAI() ? `<div class="row-actions"><button class="btn block" data-act="swap-ai" data-id="${slotId}">${icon('wand-sparkles')} Ask Claude for something new</button></div>` : ''}`, { tall: true, focus: false });
}
on('swap-all', (el) => openSwap(el.dataset.id, true));
on('swap-ai', async (el) => {
  const st = S.state, s = st.settings;
  const sl = st.week.slots.find((x) => x.id === el.dataset.id);
  const sale = [...S.ctx.deals.entries()].filter(([, d]) => d.confirmed).map(([k]) => S.ctx.items.get(k)?.name).filter(Boolean);
  const pantry = Object.keys(st.pantry.items).map((k) => S.ctx.items.get(k)?.name).filter(Boolean);
  const kitchenOff = C.KITCHEN.filter(([k]) => s.kitchen[k] === false).map(([, l]) => l);
  const used = st.week.slots.filter((x) => x.rid).map((x) => S.ctx.recipes.get(x.rid)?.name).filter(Boolean);
  const constraints = [`ready in ${s.maxTime} minutes or less`, `season: ${s.season}`, kitchenOff.length ? `don't use: ${kitchenOff.join(', ')}` : '', s.avoid ? `avoid: ${s.avoid}` : '', s.toddler ? 'mild enough for a toddler, with a toddler note' : '', sale.length ? `on sale this week: ${sale.join(', ')}` : '', pantry.length ? `already in the pantry: ${pantry.join(', ')}` : '', `different from: ${used.join('; ')}`, `serves ${sl.servings}`].filter(Boolean).join('; ');
  sheet('Asking Claude', `<div class="center"><span class="spinner"></span> Writing a new ${sl.meal} recipe…</div>`, { focus: false });
  try {
    const [raw] = await freshIdea(sl.meal, constraints);
    const rec = finalizeRecipe({ ...fromAIRecipe(raw, 'Claude idea'), meal: raw.meal === 'both' ? 'both' : sl.meal });
    st.imported.push(rec);
    reindex();
    setMeal(sl, rec.id); sl.pinned = true; sl.useLeftover = false;
    closeSheet(); commit({ reindex: true });
    toast(`Added ${rec.name}. It's saved with your recipes.`);
  } catch (e) { closeSheet(); toast(e.message); }
});
on('swap-pick', (el) => {
  const sl = S.state.week.slots.find((x) => x.id === el.dataset.id);
  setMeal(sl, el.dataset.rid); sl.pinned = true; sl.skip = false;
  if (sl.meal === 'lunch') { sl.useLeftover = false; sl.leftoverOf = null; }
  closeSheet();
  commit();
});
on('swap-skip', (el) => {
  const sl = S.state.week.slots.find((x) => x.id === el.dataset.id);
  setMeal(sl, null); sl.pinned = true; sl.skip = true; sl.useLeftover = false;
  closeSheet();
  commit();
});

// slot options
on('slot-menu', (el) => {
  const wk = S.state.week;
  const sl = wk.slots.find((x) => x.id === el.dataset.id);
  const locked = wk.status === 'locked';
  const d = C.addDays(C.parseISO(wk.start), sl.day);
  const canLeft = sl.meal === 'lunch' && sl.day > 0;
  sheet(`${C.DAYS_LONG[d.getDay()]} ${sl.meal}`, `
    ${sl.leftoverOf ? '' : `<div class="switch"><div class="lbl">Servings</div>${stepperHtml('slotServ', sl.servings)}</div>`}
    ${canLeft && !locked ? `<div class="switch"><div class="lbl">Leftovers from last night<small>Cook extra at dinner instead of a separate lunch</small></div><input type="checkbox" class="toggle" id="slotLeft" ${sl.useLeftover ? 'checked' : ''}></div>` : ''}
    ${!locked && !sl.leftoverOf ? `<div class="switch"><div class="lbl">Pin this meal<small>Keep it when you re-plan</small></div><input type="checkbox" class="toggle" id="slotPin" ${sl.pinned ? 'checked' : ''}></div>` : ''}
    ${sl.rid && !sl.leftoverOf ? `<div class="switch"><div class="lbl">Cooked<small>Takes what it used out of the pantry</small></div><input type="checkbox" class="toggle" id="slotCooked" ${sl.cooked ? 'checked' : ''}></div>` : ''}
    <div class="row-actions"><button class="btn primary" data-act="slot-save" data-id="${sl.id}">Save</button></div>`);
});
on('slot-save', (el) => {
  const wk = S.state.week;
  const sl = wk.slots.find((x) => x.id === el.dataset.id);
  const serv = document.getElementById('slotServ'), n = serv ? Math.max(1, +serv.textContent) : sl.servings;
  const was = !!sl.cooked;
  if (n !== sl.servings) { setCooked(sl, false); sl.servings = n; setCooked(sl, was); } // a cooked meal used a different amount
  const left = document.getElementById('slotLeft'); if (left) sl.useLeftover = left.checked;
  const pin = document.getElementById('slotPin'); if (pin) sl.pinned = pin.checked;
  const ck = document.getElementById('slotCooked');
  if (ck && ck.checked !== was) {
    setCooked(sl, ck.checked);
    toast(ck.checked ? 'Marked cooked. Pantry updated.' : "Not cooked after all. What it used is back in your pantry.");
  }
  closeSheet();
  commit();
});

// ---------------- shopping list (planner) ----------------
function listHtml() {
  const st = S.state;
  const L = currentList();
  const wk = st.week;
  let html = `<div class="page-head"><h1>Shopping list</h1><div class="kicker">${wk ? esc(C.weekLabel(wk.start)) + (wk.status === 'locked' ? '' : ', draft plan') : 'No meal plan yet'}</div></div>
    <form class="quick" data-quick onsubmit="return false"><input type="text" id="quickIn" placeholder="Add by item # or name, like 105, 316x2" autocomplete="off" enterkeyhint="done" aria-label="Add items by item number or name"><button class="btn primary" data-act="quick-add">${icon('plus')} Add</button></form>
    <div class="row-actions" style="margin-top:8px"><button class="btn small" data-act="usuals">${icon('star')} Usuals${st.usuals.length ? ` (${st.usuals.length})` : ''}</button><button class="btn small" data-act="numbers">${icon('hash')} Item numbers</button></div>
    <div class="totals"><div><b class="num">${C.money(L.totals.wfm)}</b><span>Whole Foods</span></div><div><b class="num">${C.money(L.totals.bigy)}</b><span>Big Y</span></div><div><b class="num">${C.money(L.totals.costco)}</b><span>Costco</span></div></div>`;
  const buy = L.lines.filter((l) => !l.covered);
  if (!buy.length) html += `<div class="empty"><h2>Nothing to buy</h2><p>${wk ? 'You have everything the rest of this week needs.' : 'Plan a week, or add items above by number or name.'}</p></div>`;
  for (const store of ['wfm', 'bigy', 'costco']) {
    const ls = buy.filter((l) => l.store === store);
    if (!ls.length) continue;
    html += ticketHtml(store, ls, L.totals[store]);
  }
  const covered = L.lines.filter((l) => l.covered);
  if (covered.length) html += `<details class="fold"><summary>Already in your pantry (${covered.length})</summary><ul class="lines">${covered.map((l) => `<li class="line"><span class="no">#${l.it.no}</span><span></span><span class="what"><b>${esc(l.it.name)}</b><small>Need ${esc(C.gramsText(l.it, l.need))}, have ${esc(C.gramsText(l.it, l.have))}</small></span><span></span></li>`).join('')}</ul></details>`;
  if (L.staplesUsed.length) html += `<details class="fold"><summary>Staples you're assumed to have (${L.staplesUsed.length})</summary><p class="hint">Tap one you're out of and it moves onto the list.</p><div class="chips">${L.staplesUsed.map((s) => { const it = S.ctx.items.get(s.key); return `<button class="chip-btn" data-act="staple-out" data-key="${s.key}">#${it.no} ${esc(it.name)}</button>`; }).join('')}</div></details>`;
  if (buy.some((l) => st.list.checked[C.lineId(l)])) html += `<div class="row-actions"><button class="btn primary block" data-act="bought">${icon('circle-check')} Put checked items in the pantry</button></div>`;
  html += spendingHtml((wk?.paid?.all || 0) + L.checkout);
  return html;
}

function ticketHtml(store, ls, total) {
  const st = S.state;
  const name = store === 'wfm' ? `Whole Foods ${st.settings.stores.wfm}` : store === 'bigy' ? `Big Y ${st.settings.stores.bigy}` : 'Costco';
  let html = `<section class="ticket" aria-label="${esc(name)}"><div class="ticket-head"><h2>${esc(name)}</h2><span class="sum num">${C.money(total)}</span></div>`;
  html += `<div class="ticket-actions">${store === 'wfm' ? `<button class="btn small primary" data-act="cart">${icon('shopping-cart')} ${cartLabel()}</button>` : ''}<button class="btn small" data-act="copy-list" data-store="${store}">${icon('copy')} Copy</button></div>`;
  let cat = null;
  html += `<ul class="lines">`;
  for (const l of ls) {
    if (l.it.cat !== cat) { cat = l.it.cat; html += `<li class="cat-label">${esc(S.ctx.cats[cat] || cat)}</li>`; }
    const lid = C.lineId(l);
    const checked = !!st.list.checked[lid];
    const qty = C.buyText(l);
    const uses = l.uses?.length ? `for ${plural(new Set(l.uses.map((u) => u.rid)).size, 'meal', 'meals')}` : l.extra ? 'added by you' : '';
    const dealTag = l.deal && l.deal.confirmed && (l.deal.factor < 0.99 || l.deal.multi) ? `<span class="tag deal">${esc(l.deal.label)}</span>` : l.deal && l.deal.possible ? `<span class="tag">Similar on sale</span>` : '';
    html += `<li class="line ${checked ? 'checked' : ''}"><span class="no">#${l.it.no}</span>
      <input type="checkbox" data-change="check" data-lid="${esc(lid)}" ${checked ? 'checked' : ''} aria-label="Got ${esc(l.it.name)}">
      <button class="what" data-act="line" data-key="${l.key}" data-store="${store}" data-ex="${l.exId || ''}"><b>${esc(l.it.name)}</b><small>${esc(qty)}${uses ? `, ${esc(uses)}` : ''}</small>${l.old ? `<small>The one in your pantry is ${plural(l.old, 'day', 'days')} old</small>` : ''}${dealTag ? `<small>${dealTag}</small>` : ''}</button>
      <span class="price">${costChip(l.cost, l.est || l.proxy)}</span></li>`;
  }
  html += `</ul>`;
  if (ls.some((l) => l.est || l.proxy)) html += `<p class="hint">* Estimated price${store === 'bigy' ? '. Tap an item to enter what Big Y charges' : ''}.</p>`;
  return html + `</section>`;
}

on('check', (el) => {
  const lid = el.dataset.lid;
  if (el.checked) S.state.list.checked[lid] = true; else delete S.state.list.checked[lid];
  el.closest('.line')?.classList.toggle('checked', el.checked);
  save();
  renderTabs(S.state.role);
  if (!document.querySelector('[data-act="bought"]') && el.checked) render();
});
on('bought', () => {
  const st = S.state, L = currentList();
  track(() => {
    C.stockFromList(st, L);
    const bought = new Set(Object.keys(st.list.checked));
    st.list.extra = (st.list.extra || []).filter((ex) => { const at = `${ex.store || C.storeFor(S.ctx.items.get(ex.key), st)}:${ex.key}`; return !bought.has(`${at}:x${ex.id}`) && !bought.has(at); });
  });
  st.list.checked = {};
  st.list.cart = {};
  st.list.purchasedAt = new Date().toISOString();
  commit();
  toast('Pantry updated with what you bought.');
});
on('staple-out', (el) => {
  S.state.pantry.staples[el.dataset.key] = false;
  commit();
  toast(`${S.ctx.items.get(el.dataset.key).name} added to the list.`);
});

on('quick-add', () => quickAdd());
document.addEventListener('submit', (e) => { if (e.target.matches('[data-quick]')) { e.preventDefault(); quickAdd(); } });
function quickAdd() {
  const inp = $('#quickIn');
  const { adds, unknown } = C.parseQuickAdd(inp.value, S.ctx);
  if (!adds.length && !unknown.length) return;
  for (const a of adds) addExtra(a.key, a.qty);
  const created = [], badNums = [];
  for (const u of unknown) {
    if (/^#?\d+(\s*[x×*]\s*\d+)?$/i.test(u)) { badNums.push(u); continue; }
    const m = u.match(/^(\d+(?:\.\d+)?)\s*[x×*]?\s+(.+)$/);
    const it = newItem(m ? m[2] : u);
    addExtra(it.key, m ? +m[1] : 1);
    created.push(it);
  }
  inp.value = '';
  commit({ reindex: created.length > 0 });
  if (badNums.length) toast(`No item numbered ${badNums.join(', ')}. Check the list under Item numbers.`);
  else if (created.length) toast(`Added ${created.map((it) => `${it.name} as new item #${it.no}`).join(', ')}. Tap it to set a price or product.`);
  else toast(`Added ${plural(adds.length, 'item', 'items')}.`);
}
export function newItem(name) {
  const clean = name.trim().replace(/\s+/g, ' ');
  const key = 'x_' + clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40);
  const have = S.ctx.items.get(key);
  if (have) return have;
  const used = new Set([...S.ctx.items.values()].map((i) => Number(i.no)));
  let no = 1001; while (used.has(no)) no++;
  const it = { key, no, name: clean.charAt(0).toUpperCase() + clean.slice(1), cat: 'pantry', units: {}, pack: { amt: 1, unit: 'each', label: 'each', g: 100 }, sold: 'pack', staple: false, store: 'wfm', shelf: 30, free: false, kw: [], kwx: [], n100: null, wfm: { price: null, est: true, asin: null }, costco: null, q: clean };
  S.state.catalogExtra.push(it);
  S.ctx.items.set(key, it);
  S.ctx.byNo.set(no, it);
  return it;
}
export function addExtra(key, qty, store) {
  const it = S.ctx.items.get(key);
  const ex = S.state.list.extra.find((x) => x.key === key && (x.store || null) === (store || null));
  if (ex) ex.qty += qty;
  else S.state.list.extra.push({ id: Math.random().toString(36).slice(2, 7), key, qty: it?.sold === 'lb' ? Math.max(0.5, qty) : qty, store: store || undefined });
}

on('usuals', () => {
  const st = S.state;
  const list = st.usuals.map((u) => { const it = S.ctx.items.get(u.key); return it ? `<li><div class="pantry-row"><span class="no">#${it.no}</span><span>${esc(it.name)}<br><small class="muted">${u.qty} × ${esc(it.pack?.label || 'each')}</small></span><button class="icon-btn" data-act="usual-del" data-key="${u.key}" aria-label="Remove ${esc(it.name)} from usuals">${icon('trash-2')}</button></div></li>` : ''; }).join('');
  sheet('Usuals', `<p class="sheet-text">Things you buy most weeks, like milk or coffee. Add them all to the list in one tap.</p>
    <ul class="opt-list">${list || '<li class="muted" style="padding:10px 0">No usuals yet. Open any item on the list and choose "Add to usuals", or add one by number below.</li>'}</ul>
    <form class="quick" data-usual onsubmit="return false" style="margin-top:12px"><input type="text" id="usualIn" placeholder="Item # or name, like 314" aria-label="Add a usual"><button class="btn" data-act="usual-add">Add</button></form>
    <div class="row-actions"><button class="btn primary" data-act="usuals-to-list" ${st.usuals.length ? '' : 'disabled'}>Add usuals to this week's list</button></div>`);
});
on('usual-add', () => {
  const { adds } = C.parseQuickAdd($('#usualIn').value, S.ctx);
  for (const a of adds) if (!S.state.usuals.some((u) => u.key === a.key)) S.state.usuals.push({ key: a.key, qty: a.qty });
  save();
  acts_rerun('usuals');
});
on('usual-del', (el) => { S.state.usuals = S.state.usuals.filter((u) => u.key !== el.dataset.key); save(); acts_rerun('usuals'); });
on('usuals-to-list', () => { for (const u of S.state.usuals) addExtra(u.key, u.qty); closeSheet(); commit(); toast('Usuals added to the list.'); });
function acts_rerun(name) {
  const btn = document.querySelector(`.app [data-act="${name}"]`);
  if (btn) btn.click(); else { closeSheet(); render(); }
}

on('numbers', () => {
  const groups = {};
  for (const it of S.ctx.items.values()) { if (it.free || !it.no) continue; (groups[it.cat] ||= []).push(it); }
  let body = `<p class="sheet-text">Every item has a number. Type numbers into the list box to add them fast, like 105, 316x2.</p><div class="search">${icon('search')}<input type="search" id="numFilter" placeholder="Filter" aria-label="Filter items"></div>`;
  for (const [cat, label] of Object.entries(S.ctx.cats)) {
    const its = (groups[cat] || []).sort((a, b) => a.no - b.no);
    if (!its.length) continue;
    body += `<div class="cat-label">${esc(label)}</div><ul class="lines numlist">${its.map((it) => `<li class="pantry-row" data-name="${esc(it.name.toLowerCase())} ${it.no}"><span class="no">#${it.no}</span><span>${esc(it.name)}</span><button class="icon-btn" data-act="num-add" data-key="${it.key}" aria-label="Add ${esc(it.name)}">${icon('plus')}</button></li>`).join('')}</ul>`;
  }
  sheet('Item numbers', body, { tall: true, focus: false });
  $('#numFilter').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase().trim();
    document.querySelectorAll('.numlist li').forEach((li) => { li.hidden = q && !li.dataset.name.includes(q); });
  });
});
on('num-add', (el) => { addExtra(el.dataset.key, 1); save(); toast(`Added ${S.ctx.items.get(el.dataset.key).name}.`); });

// Filling the Whole Foods cart: one product page at a time, remembering what's already in
let cartLast = null; // the item just opened, for "Didn't add it"
const cartNow = () => C.cartSteps(currentList().lines.filter((l) => !S.state.list.checked[C.lineId(l)]), S.ctx, S.state);
const setCart = (x, s) => { const c = (S.state.list.cart ||= {}); if (s) c[x.id] = { s, amt: x.amt, n: x.n }; else delete c[x.id]; save(); };
function cartLabel() {
  const steps = cartNow(), n = steps.filter((x) => x.state === 'in').length;
  return n ? `Fill my cart (${n} of ${steps.length})` : 'Fill my cart';
}
on('cart', () => { cartLast = null; drawCart(); });
function drawCart() {
  const steps = cartNow();
  if (!steps.length) { toast('Nothing from Whole Foods left to add.'); return; }
  const at = S.state.settings.cartAt === 'amazon' ? 'amazon' : 'wfm';
  const inCart = steps.filter((x) => x.state === 'in'), skipped = steps.filter((x) => x.state === 'skip');
  const next = steps.find((x) => !x.state), last = cartLast && inCart.find((x) => x.id === cartLast);
  const go = (x, cls, label) => `<a class="btn ${cls}" data-cart="${esc(x.id)}" href="${esc(x.url)}" target="_blank" rel="noopener">${icon('external-link')} ${label}</a>`;
  const html = `<div class="cart-sheet">
    <div class="field"><span class="small"><b>Order on</b></span><div class="seg" role="group" aria-label="Order on">${[['wfm', 'Whole Foods site'], ['amazon', 'Amazon']].map(([k, l]) => `<button type="button" data-act="cart-at" data-at="${k}" aria-pressed="${at === k}">${l}</button>`).join('')}</div></div>
    <p class="cart-count" aria-live="polite"><b>${inCart.length} of ${steps.length}</b> in your cart${skipped.length ? `, ${skipped.length} skipped` : ''}</p>
    <div class="ruler-track"><div class="ruler-fill" style="width:${(inCart.length / steps.length * 100).toFixed(1)}%"></div></div>
    ${last ? `<p class="cart-undo"><span>Marked as added: ${esc(last.name)}</span><button class="btn small" data-act="cart-undo">Didn't add it</button></p>` : ''}
    ${next ? `<div class="cart-next"><b>${esc(next.name)}</b><p>Add <strong>${esc(next.amt)}</strong></p>
      ${next.was ? `<p class="hint">Your list changed. You added ${esc(next.was)} earlier.</p>` : ''}
      ${next.unsure ? `<p class="hint">No South Windsor price this week, so it may be out. <a href="${esc(next.search)}" target="_blank" rel="noopener">Look for a similar one</a></p>` : ''}
      <div class="row-actions">${go(next, 'primary', at === 'amazon' ? 'Open on Amazon' : 'Open at Whole Foods')}<button class="btn" data-act="cart-skip" data-id="${esc(next.id)}">Skip</button></div></div>`
    : `<div class="cart-next"><b>That's the whole list</b><p>${plural(inCart.length, 'item', 'items')} added${skipped.length ? `. Skipped: ${skipped.map((x) => esc(x.name)).join('; ')}` : ''}.</p>
      <div class="row-actions"><a class="btn primary" href="${C.CART_URL[at]}" target="_blank" rel="noopener">${icon('shopping-cart')} Open my cart</a></div></div>`}
    <details class="fold cart-all"><summary>All ${steps.length} items</summary><ul class="lines">${steps.map((x) => `<li class="line cart-line ${x.state === 'in' ? 'checked' : ''}"><input type="checkbox" data-change="cart-mark" data-id="${esc(x.id)}" ${x.state === 'in' ? 'checked' : ''} aria-label="${esc(x.name)} is in my cart"><span class="what"><b>${esc(x.name)}</b><small>Add ${esc(x.amt)}${x.state === 'skip' ? ', skipped' : ''}</small></span>${go(x, 'small', 'Open')}</li>`).join('')}</ul></details>
    <div class="row-actions"><button class="btn" data-act="cart-alexa">${icon('copy')} Copy for Alexa</button><button class="btn" data-act="cart-reset">${icon('rotate-ccw')} Start over</button></div>
    <p class="hint">${at === 'amazon' ? 'Choose delivery or South Windsor pickup in Amazon first.' : 'The first time, sign in there with your Amazon account and choose delivery or South Windsor pickup.'} Use the same site for the whole order. To let Alexa do the adding, paste the copied list into the Alexa app; it picks the products, so check the cart.</p>
  </div>`;
  const open = document.querySelector('#sheet.open .cart-sheet');
  if (!open) { sheet('Fill your Whole Foods cart', html, { tall: true, focus: false, onClose: () => S.render() }); return; }
  const wasOpen = open.querySelector('.cart-all')?.open;
  open.outerHTML = html;
  const now = document.querySelector('#sheet .cart-sheet');
  if (wasOpen) now.querySelector('.cart-all').open = true;
}
// The link opens the product by itself; then move on to the next item behind it.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-cart]');
  if (!a) return;
  const id = a.dataset.cart;
  setTimeout(() => { const x = cartNow().find((y) => y.id === id); if (x) { setCart(x, 'in'); cartLast = id; drawCart(); } }, 400);
});
on('cart-undo', () => { const x = cartNow().find((y) => y.id === cartLast); if (x) setCart(x, 'skip'); cartLast = null; drawCart(); });
on('cart-skip', (el) => { const x = cartNow().find((y) => y.id === el.dataset.id); if (x) setCart(x, 'skip'); cartLast = null; drawCart(); });
on('cart-mark', (el) => { const x = cartNow().find((y) => y.id === el.dataset.id); if (x) setCart(x, el.checked ? 'in' : ''); cartLast = null; drawCart(); });
on('cart-at', (el) => { S.state.settings.cartAt = el.dataset.at; save(); drawCart(); });
on('cart-reset', () => { S.state.list.cart = {}; cartLast = null; save(); drawCart(); });
on('cart-alexa', async () => {
  const left = cartNow().filter((x) => x.state !== 'in');
  if (!left.length) { toast('Everything is already in your cart.'); return; }
  const txt = C.alexaText(left);
  try { await navigator.clipboard.writeText(txt); toast(`Copied ${plural(left.length, 'item', 'items')}. Paste into the Alexa app.`); }
  catch (e) { sheet('Copy for Alexa', `<textarea readonly rows="12">${esc(txt)}</textarea>`); }
});

on('copy-list', async (el) => {
  const store = el.dataset.store;
  const L = currentList();
  const ls = L.lines.filter((l) => !l.covered && l.store === store);
  const txt = ls.map((l) => `#${l.it.no} ${l.it.name}, ${C.buyText(l)}`).join('\n');
  try { await navigator.clipboard.writeText(txt); toast('List copied.'); }
  catch (e) { sheet('Copy list', `<textarea readonly>${esc(txt)}</textarea>`); }
});

// line details
on('line', (el) => openLine(el.dataset.key, el.dataset.store, el.dataset.ex));
function openLine(key, store, exId) {
  const st = S.state;
  const it = S.ctx.items.get(key);
  const L = currentList();
  const l = L.lines.find((x) => x.key === key && x.store === store && (exId ? x.exId === exId : true)) || L.lines.find((x) => x.key === key);
  const asin = st.asinPref[key] || it.wfm?.asin;
  const base = C.wfmBase(it, S.ctx, st);
  const p = st.prices[key] || {};
  const uses = l?.uses || [];
  const byR = {};
  for (const u of uses) byR[u.rid] = (byR[u.rid] || 0) + u.g;
  const deal = C.dealFor(it, S.ctx, st);
  const curStore = C.storeFor(it, st);
  sheet(`#${it.no} ${it.name}`, `
    ${deal && (deal.confirmed || deal.possible) ? `<div class="banner">${icon('tag')}<div><b>${esc(deal.label)}</b>${deal.promo ? ` on ${esc((deal.promo.b ? deal.promo.b + ' ' : '') + deal.promo.n)}` : ''}${deal.possible ? '. A similar product is on sale; it may not be the one on your list.' : ''}</div></div>` : ''}
    ${Object.keys(byR).length ? `<p class="small"><b>Used in:</b> ${Object.entries(byR).map(([rid, g]) => `${esc(S.ctx.recipes.get(rid)?.name || rid)} (${esc(C.gramsText(it, g))})`).join('; ')}</p>` : ''}
    <div class="field"><span class="small"><b>Buy it at</b></span><div class="seg" role="group" aria-label="Store">${['wfm', 'bigy', 'costco'].filter((s) => s !== 'costco' || it.costco).map((s) => `<button type="button" data-act="line-store" data-key="${key}" data-s="${s}" aria-pressed="${curStore === s}">${C.STORES[s]}</button>`).join('')}</div>
      <p class="hint">${it.costco ? `Costco size: ${esc(it.costco.label)}, about ${C.money(p.costco ?? it.costco.price)}. ` : ''}Applies every week.</p></div>
    <div class="field"><span class="small"><b>Prices</b> per ${it.sold === 'lb' ? 'lb' : esc(it.pack?.label || 'item')}</span>
      <div class="chips" style="align-items:center">
        <label class="small">Whole Foods <input type="number" step="0.01" inputmode="decimal" style="width:110px;min-height:38px" data-change="price" data-key="${key}" data-s="wfm" value="${p.wfm ?? ''}" placeholder="${base.regular != null ? base.regular.toFixed(2) : ''}"></label>
        <label class="small">Big Y <input type="number" step="0.01" inputmode="decimal" style="width:110px;min-height:38px" data-change="price" data-key="${key}" data-s="bigy" value="${p.bigy ?? ''}" placeholder="—"></label>
        ${it.costco ? `<label class="small">Costco <input type="number" step="0.01" inputmode="decimal" style="width:110px;min-height:38px" data-change="price" data-key="${key}" data-s="costco" value="${p.costco ?? ''}" placeholder="${it.costco.price.toFixed(2)}"></label>` : ''}
      </div><p class="hint">Whole Foods shelf price is from ${base.src === 'live' ? 'this week\'s price check' : base.src === 'you' ? 'you' : 'the South Windsor store (Dec 2026)'}.</p></div>
    <div class="field"><span class="small"><b>Whole Foods product</b></span>
      <p class="small">${esc(it.wfm?.title || 'Not linked yet')}${asin ? ` <span class="muted">(${asin})</span>` : ''}</p>
      <div class="row-actions" style="margin-top:6px">${asin ? `<a class="btn small" href="${esc(C.productUrl(asin))}" target="_blank" rel="noopener">${icon('external-link')} Open on Amazon</a>` : ''}<a class="btn small" href="${esc(C.wfmSearchUrl(it.q || it.name))}" target="_blank" rel="noopener">${icon('search')} Search Whole Foods</a></div>
      <label class="field"><span class="small">Use a different product: paste its Amazon or Whole Foods link</span><input type="url" id="asinIn" placeholder="https://www.amazon.com/dp/B0…"></label>
      <button class="btn small" data-act="set-asin" data-key="${key}">Use this product</button></div>
    ${l?.extra ? `<div class="switch"><div class="lbl">Quantity</div>${stepperHtml('exQty', l.buy.qty)}</div>` : ''}
    <div class="row-actions">
      <button class="btn" data-act="toggle-usual" data-key="${key}">${icon('star')} ${st.usuals.some((u) => u.key === key) ? 'Remove from usuals' : 'Add to usuals'}</button>
      ${l?.extra ? `<button class="btn danger" data-act="extra-del" data-ex="${l.exId}">Remove</button><button class="btn primary" data-act="extra-save" data-ex="${l.exId}">Save</button>` : `<button class="btn" data-act="have-it" data-key="${key}">${icon('check')} I already have this</button>`}
    </div>`, { tall: true, focus: false });
}
on('line-store', (el) => {
  const { key, s } = el.dataset;
  const it = S.ctx.items.get(key);
  if (s === (it.store || 'wfm')) delete S.state.storePref[key]; else S.state.storePref[key] = s;
  closeSheet(); commit();
  toast(`${it.name} will go on your ${C.STORES[s]} list.`);
});
on('price', (el) => {
  const { key, s } = el.dataset;
  const v = el.value === '' ? null : Math.max(0, +el.value);
  S.state.prices[key] = { ...(S.state.prices[key] || {}) };
  if (v == null) delete S.state.prices[key][s]; else S.state.prices[key][s] = v;
  save();
  S.render();
});
on('set-asin', (el) => {
  const a = C.asinFromText($('#asinIn').value);
  if (!a) { toast("That link doesn't include an Amazon product number (it starts with B0)."); return; }
  S.state.asinPref[el.dataset.key] = a;
  closeSheet(); commit({ reindex: true });
  toast(`Linked ${a}.`);
});
on('toggle-usual', (el) => {
  const k = el.dataset.key;
  const i = S.state.usuals.findIndex((u) => u.key === k);
  if (i >= 0) S.state.usuals.splice(i, 1); else S.state.usuals.push({ key: k, qty: 1 });
  save(); closeSheet();
  toast(i >= 0 ? 'Removed from usuals.' : 'Added to usuals.');
});
on('have-it', (el) => {
  const k = el.dataset.key;
  const it = S.ctx.items.get(k);
  if (it.staple) S.state.pantry.staples[k] = true;
  else {
    const L = currentList();
    const l = L.lines.find((x) => x.key === k);
    S.state.pantry.items[k] = { g: Math.max(l?.need || 0, it.pack?.g || 0), at: Date.now() };
  }
  closeSheet(); commit();
  toast(`${it.name} is in your pantry now.`);
});
on('extra-del', (el) => { S.state.list.extra = S.state.list.extra.filter((x) => x.id !== el.dataset.ex); closeSheet(); commit(); });
on('extra-save', (el) => { const ex = S.state.list.extra.find((x) => x.id === el.dataset.ex); const q = $('#exQty'); if (ex && q) ex.qty = Math.max(1, +q.textContent); closeSheet(); commit(); });

// ---------------- viewer ----------------
function viewerWeekHtml() {
  const f = S.family;
  if (!f) return `<div class="empty"><h2>Waiting for the plan</h2><p>Enter the family passcode to see this week's meals from the planner's phone.</p><button class="btn primary" data-act="passcode">${icon('key')} Enter passcode</button></div>`;
  let html = `<div class="page-head"><h1>Week of ${esc(C.fmtDay(C.parseISO(f.week.start)))}</h1><div class="kicker">${esc(C.weekLabel(f.week.start))}, updated ${esc(timeAgo(f.publishedAt))}</div></div>${prepCardHtml()}`;
  const todayIdx = Math.floor((Date.now() - C.parseISO(f.week.start).getTime()) / 864e5);
  for (let i = 0; i < 7; i++) {
    const ds = f.week.slots.filter((x) => x.day === i);
    if (!ds.length) continue;
    const d = C.addDays(C.parseISO(f.week.start), i);
    html += `<section class="day ${i === todayIdx ? 'today' : ''}"><div class="day-date"><b>${C.DAYS[d.getDay()]}</b><span>${d.getDate()}</span></div><div class="meals">`;
    for (const sl of ds) {
      const label = sl.meal === 'lunch' ? 'Lunch' : 'Dinner';
      if (!sl.rid) { html += `<div class="meal leftover"><div class="meal-main"><div class="meal-kind">${label}</div><div class="meal-name skip">No cooking</div></div></div>`; continue; }
      const r = f.recipes[sl.rid] || S.ctx.recipes.get(sl.rid);
      html += `<div class="meal ${sl.leftover ? 'leftover' : ''}"><button class="meal-main" data-act="tab-recipe" data-rid="${esc(sl.rid)}" data-n="${sl.servings}"><div class="meal-kind">${label}</div><div class="meal-name">${sl.leftover ? 'Leftovers: ' : ''}${esc(r?.name || sl.name)}</div>${r && !sl.leftover ? `<div class="meta"><span>${icon('clock')} ${r.time} min</span><span>${icon('users')} ${sl.servings}</span></div>` : ''}</button></div>`;
    }
    html += `</div></section>`;
  }
  return html;
}
on('tab-recipe', (el) => go(`#/recipe/${encodeURIComponent(el.dataset.rid)}?n=${el.dataset.n}&f=1`));

function viewerListHtml() {
  const f = S.family;
  if (!f) return viewerWeekHtml();
  const checked = Sync.viewerChecks();
  let html = `<div class="page-head"><h1>Shopping list</h1><div class="kicker">${esc(C.weekLabel(f.week.start))}</div></div>`;
  for (const store of ['wfm', 'bigy', 'costco']) {
    const ls = f.list.filter((l) => l.store === store);
    if (!ls.length) continue;
    const total = ls.reduce((a, l) => a + (l.cost || 0), 0);
    const nm = store === 'wfm' ? 'Whole Foods' : store === 'bigy' ? 'Big Y' : 'Costco';
    html += `<section class="ticket"><div class="ticket-head"><h2>${nm}</h2><span class="sum num">${C.money(total)}</span></div><ul class="lines">`;
    for (const l of ls) {
      const id = `${f.week.start}:${store}:${l.no}`;
      html += `<li class="line ${checked[id] ? 'checked' : ''}"><span class="no">#${l.no}</span><input type="checkbox" data-change="vcheck" data-id="${esc(id)}" ${checked[id] ? 'checked' : ''} aria-label="Got ${esc(l.name)}"><span class="what"><b>${esc(l.name)}</b><small>${esc(l.qty)}</small></span><span class="price">${costChip(l.cost, l.est)}</span></li>`;
    }
    html += `</ul></section>`;
  }
  return html;
}
on('vcheck', (el) => { Sync.setViewerCheck(el.dataset.id, el.checked); el.closest('.line')?.classList.toggle('checked', el.checked); });

function askPasscode() {
  sheet('Family passcode', `<p class="sheet-text">Enter the passcode the planner set in Sunday Table. It unlocks the shared week on this phone.</p>
    <label class="field"><span>Passcode</span><input type="password" id="pcIn" autocomplete="current-password"></label>
    <div class="row-actions"><button class="btn primary" data-act="pc-save">Unlock</button></div>`);
}
on('passcode', askPasscode);
on('pc-save', async () => {
  S.state.sync.passcode = $('#pcIn').value.trim();
  save(true);
  closeSheet();
  await refreshFamily(true);
});

async function refreshFamily(loud) {
  if (!S.state.sync.passcode) { render(); return; }
  try {
    const f = await Sync.fetchFamily(S.state.sync);
    if (f) { S.family = f; S.state.sync.lastFetched = new Date().toISOString(); save(); }
    render();
    if (loud) toast(f ? 'Up to date.' : 'Nothing shared yet.');
  } catch (e) {
    render();
    if (loud || !S.family) toast(e.message);
  }
}

// ---------------- publishing ----------------
export async function publishNow(quiet = false) {
  const st = S.state;
  if (!st.week) { if (!quiet) toast('Plan a week first.'); return; }
  if (!st.sync.token || !st.sync.passcode) { go('#/settings'); toast('Add a family passcode and GitHub key in Settings to share.'); return; }
  try {
    const payload = Sync.buildFamilyPayload(st, S.ctx, currentList());
    await Sync.publishFamily(st.sync, payload);
    st.sync.lastPublished = new Date().toISOString();
    save(); renderSyncPill();
    if (!quiet) toast('Shared with the family.');
    else toast('Week locked and shared with the family.', { label: 'Open list', fn: () => go('#/list') });
  } catch (e) {
    toast(`Couldn't share: ${e.message}`);
  }
}
function maybeAutoPublishDeals() { /* reserved for future: nothing to do on boot */ }

boot();
