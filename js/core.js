// Sunday Table — core logic (no DOM). Runs in the browser and in Node for tests.

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const SEASONS = ['winter', 'spring', 'summer', 'fall'];
export const STORES = { wfm: 'Whole Foods', bigy: 'Big Y', costco: 'Costco' };
export const KITCHEN = [
  // key, label, kind ('equip' tags or 'method' tags it controls)
  ['oven', 'Oven', 'equip'], ['stovetop', 'Stovetop', 'equip'], ['grill', 'Grill / BBQ', 'both'],
  ['stir-fry', 'Stir-fry', 'method'], ['air-fryer', 'Air fryer', 'both'], ['broiler', 'Broiler', 'equip'],
  ['microwave', 'Microwave', 'equip'], ['blender', 'Blender', 'equip'], ['sheet-pan', 'Sheet-pan meals', 'method'],
  ['soup', 'Soups & stews', 'method'], ['no-cook', 'No-cook meals', 'method'],
];
export const SEASON_PRESETS = { winter: { grill: false }, spring: { grill: true }, summer: { grill: true }, fall: { grill: true } };

const G = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };

export function defaultState() {
  return {
    v: 1,
    role: null, // 'planner' | 'viewer'
    settings: {
      budget: 200,
      budgetScope: 'meals', // 'meals' | 'all'
      weekStart: 0, // 0 = Sunday
      meals: {
        lunch: { on: true, servings: 2, days: [true, true, true, true, true, true, true], mode: 'mix' },
        dinner: { on: true, servings: 3, days: [true, true, true, true, true, true, true] },
      },
      maxTime: 30,
      kitchen: { oven: true, stovetop: true, grill: false, 'stir-fry': true, 'air-fryer': true, broiler: true, microwave: true, blender: true, 'sheet-pan': true, soup: true, 'no-cook': true },
      season: seasonFor(new Date()),
      toddler: true,
      prime: true,
      includeOptional: false,
      avoid: '',
      stores: { wfm: 'South Windsor', bigy: 'Tolland', costco: 'Costco' },
      theme: 'herb',
    },
    week: null,
    history: [],
    pantry: { items: {}, staples: {} },
    list: { extra: [], checked: {}, purchasedAt: null },
    usuals: [],
    storePref: {},
    prices: {},
    asinPref: {},
    favorites: {},
    never: {},
    catalogExtra: [],
    imported: [],
    sync: { repo: 'andrew-justice/sunday-table', path: 'data/family.enc', passcode: '', token: '', lastPublished: null, lastFetched: null },
    ai: { key: '', model: 'claude-sonnet-5-5' },
  };
}

export function seasonFor(d) {
  const m = d.getMonth();
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'fall';
}

// ---------------- small utils ----------------
export const round2 = (x) => Math.round(x * 100) / 100;
export const money = (x) => (x == null || isNaN(x)) ? '—' : '$' + (Math.round(x * 100) / 100).toFixed(2);
export function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function isoDate(d) { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
export function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
export function weekStartFor(today, startDow) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = (startDow - d.getDay() + 7) % 7;
  return addDays(d, diff);
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDay(d) { return `${MONTHS[d.getMonth()]} ${d.getDate()}`; }
export function weekLabel(startISO) {
  const s = parseISO(startISO), e = addDays(s, 6);
  return s.getMonth() === e.getMonth() ? `${MONTHS[s.getMonth()]} ${s.getDate()}–${e.getDate()}` : `${fmtDay(s)} – ${fmtDay(e)}`;
}

// ---------------- quantities ----------------
const FRACS = [[0, ''], [0.125, '1/8'], [0.25, '¼'], [1 / 3, '1/3'], [0.5, '½'], [2 / 3, '2/3'], [0.75, '¾'], [1, '']];
export function fmtQty(q) {
  if (q == null || isNaN(q)) return '';
  if (q >= 10) return String(Math.round(q));
  let whole = Math.floor(q + 1e-9), frac = q - whole, best = FRACS[0], bd = 9;
  for (const f of FRACS) { const d = Math.abs(frac - f[0]); if (d < bd) { bd = d; best = f; } }
  if (bd > 0.07) return String(Math.round(q * 10) / 10);
  if (best[0] === 1) { whole += 1; return String(whole); }
  if (!best[1]) return String(whole || 0);
  return whole ? `${whole} ${best[1]}` : best[1];
}
const UNIT_LABEL = {
  cup: ['cup', 'cups'], tbsp: ['tbsp', 'tbsp'], tsp: ['tsp', 'tsp'], lb: ['lb', 'lb'], oz: ['oz', 'oz'], g: ['g', 'g'],
  ml: ['ml', 'ml'], can: ['can', 'cans'], clove: ['clove', 'cloves'], bunch: ['bunch', 'bunches'], head: ['head', 'heads'],
  slice: ['slice', 'slices'], pinch: ['pinch', 'pinches'], pkg: ['package', 'packages'], stalk: ['stalk', 'stalks'],
  jar: ['jar', 'jars'], ear: ['ear', 'ears'], leaf: ['leaf', 'leaves'], heart: ['heart', 'hearts'], piece: ['piece', 'pieces'],
  sprig: ['sprig', 'sprigs'], fl_oz: ['fl oz', 'fl oz'],
};
export function unitLabel(u, q) { const l = UNIT_LABEL[u]; if (!l) return u; return q > 1.01 ? l[1] : l[0]; }
export function singular(name) {
  const n = name;
  if (/ies$/i.test(n)) return n.replace(/ies$/i, 'y');
  if (/(tomato|potato)es$/i.test(n)) return n.replace(/es$/i, '');
  if (/(ch|sh|x)es$/i.test(n)) return n.replace(/es$/i, '');
  if (/[^s]s$/i.test(n)) return n.replace(/s$/i, '');
  return n;
}
export function baseName(item) {
  let n = (item.name || item.key).split(',')[0].trim();
  return n.charAt(0).toLowerCase() + n.slice(1);
}
export function ingText(ing, item, factor = 1) {
  const q = ing.q * factor;
  const name = baseName(item);
  if (ing.u === 'each') return `${fmtQty(roundCount(q))} ${q > 1.01 ? name : singular(name)}`;
  return `${fmtQty(q)} ${unitLabel(ing.u, q)} ${name}`;
}
function roundCount(q) { return q < 1 ? Math.max(0.25, Math.round(q * 4) / 4) : Math.round(q * 2) / 2; }

export function unitGrams(item, unit) {
  if (G[unit]) return G[unit];
  const u = item.units || {};
  if (u[unit] != null) return u[unit];
  if (unit === 'tbsp' && u.cup) return u.cup / 16;
  if (unit === 'tsp' && (u.tbsp || u.cup)) return (u.tbsp || u.cup / 16) / 3;
  if (unit === 'cup' && u.tbsp) return u.tbsp * 16;
  return null;
}

// Friendly display of an amount in grams for an item (pantry & list)
export function gramsText(item, g) {
  if (!item || g == null) return '';
  const u = item.units || {};
  const pu = item.pack?.unit;
  if (u.each && (pu === 'each' || !item.pack || ['produce', 'bakery'].includes(item.cat) && !['oz', 'lb'].includes(pu))) {
    const n = g / u.each; return `${fmtQty(roundCount(n))} ${n > 1.01 ? baseName(item) : singular(baseName(item))}`;
  }
  for (const pk of ['can', 'jar', 'pkg', 'bunch', 'head', 'heart', 'slice']) {
    if ((pu === pk || (pk === 'can' && u.can)) && u[pk]) { const n = g / u[pk]; return `${fmtQty(Math.max(0.25, Math.round(n * 4) / 4))} ${unitLabel(pk, n)}`; }
  }
  if (u.clove) { const n = g / u.clove; if (n < 12) return `${fmtQty(Math.max(1, Math.round(n)))} ${unitLabel('clove', n)}`; }
  const cupG = u.cup || (u.tbsp ? u.tbsp * 16 : null);
  if (cupG && !['meat'].includes(item.cat)) {
    const c = g / cupG;
    if (c >= 0.24) return `${fmtQty(Math.round(c * 4) / 4)} ${unitLabel('cup', c)}`;
    const t = g / (cupG / 16);
    if (t >= 0.9) return `${fmtQty(Math.round(t * 2) / 2)} tbsp`;
    return `${fmtQty(Math.max(0.25, Math.round(t * 3 * 4) / 4))} tsp`;
  }
  const lb = g / G.lb;
  if (lb >= 1) return `${fmtQty(Math.round(lb * 4) / 4)} lb`;
  const oz = g / G.oz;
  return `${fmtQty(Math.max(0.5, Math.round(oz * 2) / 2))} oz`;
}

// ---------------- data indexing ----------------
export function buildIndex(base, state) {
  const items = new Map();
  for (const it of base.catalog.items) items.set(it.key, it);
  for (const it of state.catalogExtra || []) items.set(it.key, it);
  const byNo = new Map();
  for (const it of items.values()) if (it.no) byNo.set(Number(it.no), it);
  const recipes = new Map();
  for (const r of base.recipes.recipes) recipes.set(r.id, r);
  for (const r of state.imported || []) recipes.set(r.id, r);
  const deals = indexDeals(base.deals, items, state);
  return { items, byNo, recipes, deals, prices: base.prices || null, cats: base.catalog.cats, today: new Date() };
}

// ---------------- deals & prices ----------------
export function parseMoney(s) { const m = String(s || '').match(/\$\s?(\d+(?:\.\d+)?)/); return m ? +m[1] : null; }
function parseRegular(r) {
  const s = String(r || '');
  if (/vary/i.test(s)) return null;
  const perLb = /\/\s*lb/i.test(s);
  const nums = [...s.matchAll(/\$\s?(\d+(?:\.\d+)?)/g)].map((m) => +m[1]);
  if (!nums.length) return null;
  return { price: Math.min(...nums), perLb, range: nums.length > 1 };
}
export function parseDeal(txt) {
  const s = String(txt || '').trim();
  let m;
  if ((m = s.match(/(\d+)\s*%\s*off/i)) && !/buy/i.test(s)) return { kind: 'pct', pct: +m[1] / 100, label: s };
  if ((m = s.match(/buy\s*(\d+),?\s*get\s*(\d+)\s*free/i))) return { kind: 'bxgy', buy: +m[1], get: +m[2], label: s };
  if ((m = s.match(/buy\s*1,?\s*get\s*1\s*(\d+)\s*%\s*off/i))) return { kind: 'bogopct', pct: +m[1] / 100, label: s };
  if ((m = s.match(/(\d+)\s*for\s*\$\s?(\d+(?:\.\d+)?)/i))) return { kind: 'multi', n: +m[1], total: +m[2], label: s };
  if ((m = s.match(/\$\s?(\d+(?:\.\d+)?)\s*\/\s*lb/i))) return { kind: 'perlb', price: +m[1], label: s };
  if ((m = s.match(/\$\s?(\d+(?:\.\d+)?)/))) return { kind: 'each', price: +m[1], label: s };
  return null;
}

function kwHit(text, kw) {
  const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${esc}(s|es)?([^a-z]|$)`).test(text);
}
export function indexDeals(dealsDoc, items, state) {
  const out = new Map(); // key -> {promo, confirmed, deal}
  if (!dealsDoc || !dealsDoc.items) return out;
  const today = isoDate(new Date());
  const prime = state?.settings?.prime !== false;
  const promos = dealsDoc.items.filter((p) => !p.t || p.t >= today);
  for (const it of items.values()) {
    if (!it.wfm) continue;
    const asin = (state?.asinPref?.[it.key]) || it.wfm.asin;
    let hit = null, confirmed = false;
    if (asin) { hit = promos.find((p) => (p.a || []).includes(asin)); confirmed = !!hit; }
    if (!hit && it.kw && it.kw.length) {
      hit = promos.find((p) => {
        const t = `${p.b || ''} ${p.n}`.toLowerCase();
        return it.kw.some((k) => kwHit(t, k)) && !(it.kwx || []).some((k) => t.includes(k));
      }) || null;
    }
    if (!hit) continue;
    const deal = parseDeal(prime && hit.p ? hit.p : (hit.s || hit.p));
    if (!deal) continue;
    out.set(it.key, { promo: hit, confirmed, deal, regular: parseRegular(hit.r) });
  }
  return out;
}

// price for one WFM pack (or per lb for sold-by-lb items), before multi-buy rules
export function wfmBase(item, ctx, state) {
  const over = state.prices?.[item.key]?.wfm;
  if (over != null) return { regular: over, current: over, src: 'you' };
  const asin = state.asinPref?.[item.key] || item.wfm?.asin;
  const p = ctx.prices && asin ? ctx.prices.p?.[asin] : null;
  if (p && ctx.prices.fetched && (Date.now() - Date.parse(ctx.prices.fetched)) < 10 * 864e5) {
    const [price, basis, primeSave] = p;
    const prime = state.settings.prime !== false;
    const cur = Math.max(0, price - (prime && primeSave ? primeSave : 0));
    return { regular: basis || price, current: cur, src: 'live' };
  }
  return { regular: item.wfm?.price ?? null, current: item.wfm?.price ?? null, src: item.wfm?.est ? 'est' : 'catalog' };
}

// Effective deal for an item: {factor, multi, label, confirmed}
export function dealFor(item, ctx, state) {
  const d = ctx.deals.get(item.key);
  const base = wfmBase(item, ctx, state);
  if (base.src === 'live' && base.current < base.regular - 0.005) {
    return { factor: base.current / base.regular, label: d ? d.deal.label : `${Math.round((1 - base.current / base.regular) * 100)}% off`, confirmed: true, live: true, promo: d?.promo };
  }
  if (!d) return null;
  const { deal, regular, confirmed, promo } = d;
  let factor = 1, multi = null;
  const P = base.regular;
  if (deal.kind === 'pct') factor = 1 - deal.pct;
  else if (deal.kind === 'perlb') {
    if (item.sold === 'lb' && P) factor = deal.price / P;
    else if (regular && regular.perLb) factor = deal.price / regular.price;
  } else if (deal.kind === 'each') {
    if (regular && !regular.range && !regular.perLb) factor = deal.price / regular.price;
    else if (confirmed && P) factor = deal.price / P;
  } else if (deal.kind === 'multi') {
    const unit = deal.total / deal.n;
    if (regular && !regular.range && !regular.perLb) factor = unit / regular.price;
    else if (confirmed && P) factor = unit / P;
  } else if (deal.kind === 'bxgy') multi = { every: deal.buy + deal.get, free: deal.get };
  else if (deal.kind === 'bogopct') multi = { every: 2, off: deal.pct };
  factor = Math.min(1, Math.max(0.3, factor || 1));
  if (!confirmed) return { factor: 1, multi: null, label: deal.label, confirmed: false, promo, possible: true };
  return { factor, multi, label: deal.label, confirmed: true, promo };
}

export function storeFor(item, state) {
  let s = state.storePref?.[item.key] || item.store || 'wfm';
  if (s === 'costco' && !item.costco) s = 'wfm';
  return s;
}

// cost of buying `packs` (or lb) at a store
export function buyCost(item, store, qty, ctx, state) {
  if (store === 'costco') {
    const p = state.prices?.[item.key]?.costco ?? item.costco?.price;
    return { cost: p != null ? qty * p : null, est: state.prices?.[item.key]?.costco == null, deal: null };
  }
  const base = wfmBase(item, ctx, state);
  if (store === 'bigy') {
    const p = state.prices?.[item.key]?.bigy;
    if (p != null) return { cost: qty * p, est: false, deal: null };
    return { cost: base.regular != null ? qty * base.regular : null, est: true, proxy: true, deal: null };
  }
  const deal = dealFor(item, ctx, state);
  if (base.regular == null) return { cost: null, est: true, deal };
  if (deal && deal.live) return { cost: qty * base.current, est: false, deal };
  let unit = base.regular * (deal?.factor || 1);
  let cost = qty * unit;
  if (deal?.multi && item.sold !== 'lb') {
    const n = Math.round(qty);
    if (deal.multi.free) cost = unit * (n - Math.floor(n / deal.multi.every) * deal.multi.free);
    else if (deal.multi.off) cost = unit * (n - Math.floor(n / 2) * deal.multi.off);
  }
  return { cost, est: base.src === 'est', deal };
}

// ---------------- recipes ----------------
export function allowedRecipe(r, meal, s) {
  if (meal && !(r.meal === meal || r.meal === 'both')) return false;
  if (r.time > s.maxTime) return false;
  const k = s.kitchen || {};
  for (const e of r.equip || []) if (k[e] === false) return false;
  for (const m of r.method || []) if (k[m] === false) return false;
  return true;
}
export function avoidWords(s) { return String(s.avoid || '').toLowerCase().split(/[,\n]/).map((x) => x.trim()).filter(Boolean); }
export function hitsAvoid(r, words, items) {
  if (!words.length) return false;
  const text = (r.name + ' ' + r.ing.map((i) => (items.get(i.k)?.name || i.k) + ' ' + i.k).join(' ')).toLowerCase();
  return words.some((w) => text.includes(w));
}
export function eligible(ctx, state, meal) {
  const s = state.settings, words = avoidWords(s);
  return [...ctx.recipes.values()].filter((r) => allowedRecipe(r, meal, s) && !state.never?.[r.id] && !hitsAvoid(r, words, ctx.items));
}

export function recipeNutrition(r, items) {
  if (r.nut && r.src !== 'import') return { per: r.nut, partial: false };
  const tot = {}; let partial = false;
  for (const ing of r.ing) {
    if (ing.opt) continue;
    const it = items.get(ing.k);
    if (!it || !it.n100) { if (!it?.free) partial = true; continue; }
    const g = ing.g ?? (ing.q * (unitGrams(it, ing.u) || 0));
    for (const [k, v] of Object.entries(it.n100)) tot[k] = (tot[k] || 0) + v * g / 100;
  }
  const per = {};
  for (const [k, v] of Object.entries(tot)) per[k] = Math.round(v / (r.serves || 1) * 10) / 10;
  return { per, partial };
}

// ---------------- week slots ----------------
export function makeSlots(state, startISO) {
  const s = state.settings, slots = [];
  const start = parseISO(startISO);
  for (let i = 0; i < 7; i++) {
    const dow = addDays(start, i).getDay();
    for (const meal of ['lunch', 'dinner']) {
      const m = s.meals[meal];
      if (!m.on || !m.days[dow]) continue;
      slots.push({ id: `${i}-${meal}`, day: i, dow, meal, servings: m.servings, rid: null, pinned: false, cooked: false });
    }
  }
  return slots;
}

// leftover lunches: lunch after a leftovers-friendly dinner reuses it
export function applyLeftovers(slots, ctx, state) {
  const mode = state.settings.meals.lunch.mode;
  for (const sl of slots) { sl.extra = 0; if (sl.meal === 'lunch') sl.leftoverOf = null; }
  if (mode !== 'leftovers' && mode !== 'mix') return slots;
  const byId = new Map(slots.map((s) => [s.id, s]));
  for (const sl of slots) {
    if (sl.meal !== 'lunch' || sl.day === 0) continue;
    const prev = byId.get(`${sl.day - 1}-dinner`);
    if (!prev || !prev.rid) continue;
    const r = ctx.recipes.get(prev.rid);
    if (!r || !r.leftovers) continue;
    if (mode === 'mix' && !sl.useLeftover) continue;
    sl.leftoverOf = prev.id;
    prev.extra = (prev.extra || 0) + sl.servings;
  }
  return slots;
}

// ---------------- needs & list ----------------
export function computeNeeds(slots, ctx, state) {
  const needs = new Map();
  const incOpt = state.settings.includeOptional;
  for (const sl of slots) {
    if (!sl.rid || sl.leftoverOf) continue;
    const r = ctx.recipes.get(sl.rid);
    if (!r) continue;
    const f = (sl.servings + (sl.extra || 0)) / (r.serves || 4);
    for (const ing of r.ing) {
      if (ing.opt && !incOpt && !(sl.opts && sl.opts[ing.k])) continue;
      const it = ctx.items.get(ing.k);
      if (!it || it.free) continue;
      const g = (ing.g ?? ing.q * (unitGrams(it, ing.u) || 0)) * f;
      const n = needs.get(ing.k) || { g: 0, uses: [] };
      n.g += g; n.uses.push({ slot: sl.id, rid: r.id, g });
      needs.set(ing.k, n);
    }
  }
  return needs;
}

export function packsFor(item, store, gramsNeeded) {
  if (store === 'costco' && item.costco) {
    return { qty: Math.max(1, Math.ceil(gramsNeeded / item.costco.g - 0.02)), unit: 'pack', label: item.costco.label, g: item.costco.g };
  }
  if (item.sold === 'lb') {
    const lb = Math.max(0.5, Math.ceil(gramsNeeded / G.lb / 0.25 - 0.08) * 0.25);
    return { qty: lb, unit: 'lb', label: `${fmtQty(lb)} lb`, g: lb * G.lb };
  }
  const pg = item.pack?.g || 1;
  const qty = Math.max(1, Math.ceil(gramsNeeded / pg - 0.06));
  return { qty, unit: 'pack', label: item.pack?.label || 'each', g: qty * pg };
}

export function buildList(slots, ctx, state) {
  const needs = computeNeeds(slots, ctx, state);
  const lines = [], staplesUsed = [];
  const pantry = state.pantry || { items: {}, staples: {} };
  let mealCost = 0;
  for (const [key, n] of needs) {
    const it = ctx.items.get(key);
    if (!it) continue;
    if (it.staple && pantry.staples?.[key] !== false) { staplesUsed.push({ key, g: n.g }); continue; }
    const have = pantry.items?.[key]?.g || 0;
    const rem = n.g - have;
    const store = storeFor(it, state);
    if (rem <= it.pack?.g * 0.02 || rem <= 1) {
      lines.push({ key, it, store, need: n.g, have, covered: true, uses: n.uses, cost: 0, budgetCost: 0 });
      continue;
    }
    const buy = packsFor(it, store, rem);
    const c = buyCost(it, store, buy.qty, ctx, state);
    let budgetCost = c.cost;
    if (store === 'costco' && c.cost != null) budgetCost = c.cost * (rem / buy.g); // amortize bulk buys
    mealCost += budgetCost || 0;
    lines.push({ key, it, store, need: n.g, have, rem, buy, cost: c.cost, budgetCost, est: c.est, proxy: c.proxy, deal: c.deal, uses: n.uses });
  }
  // extras from quick-add & usuals
  let extraCost = 0;
  for (const ex of state.list?.extra || []) {
    const it = ctx.items.get(ex.key);
    if (!it) continue;
    const store = ex.store || storeFor(it, state);
    const existing = lines.find((l) => l.key === ex.key && l.store === store && !l.covered);
    const unit = it.sold === 'lb' && store !== 'costco' ? 'lb' : 'pack';
    const c = buyCost(it, store, ex.qty, ctx, state);
    extraCost += c.cost || 0;
    if (existing) { existing.extraQty = (existing.extraQty || 0) + ex.qty; existing.cost = (existing.cost || 0) + (c.cost || 0); continue; }
    lines.push({ key: ex.key, it, store, extra: true, exId: ex.id, buy: { qty: ex.qty, unit, label: unit === 'lb' ? `${fmtQty(ex.qty)} lb` : (store === 'costco' ? it.costco?.label : it.pack?.label) || 'each' }, cost: c.cost, est: c.est, proxy: c.proxy, deal: c.deal, uses: [] });
  }
  const totals = { wfm: 0, bigy: 0, costco: 0 };
  for (const l of lines) if (!l.covered && l.cost) totals[l.store] += l.cost;
  const catOrder = Object.keys(ctx.cats || {});
  lines.sort((a, b) => (catOrder.indexOf(a.it.cat) - catOrder.indexOf(b.it.cat)) || ((a.it.no || 9999) - (b.it.no || 9999)));
  return { lines, staplesUsed, totals, mealCost, extraCost, checkout: totals.wfm + totals.bigy + totals.costco };
}

// ---------------- scoring & planning ----------------
export function recipeAppeal(r, ctx, state, rnd) {
  const s = state.settings;
  let sc = 1;
  const seasons = r.season || ['all'];
  if (seasons.includes(s.season)) sc += 0.35; else if (seasons.includes('all')) sc += 0.15; else sc -= 0.45;
  if (s.toddler) { sc += ((r.kid ?? 2) - 2) * 0.12; if ((r.spice || 0) >= 2) sc -= 0.15; }
  if (state.favorites?.[r.id]) sc += 0.35;
  const recent = (state.history || []).slice(-2).some((h) => (h.rids || []).includes(r.id));
  if (recent) sc -= 0.55;
  // sale bonus
  let save = 0;
  for (const ing of r.ing) {
    const it = ctx.items.get(ing.k);
    if (!it || it.staple || it.free) continue;
    const d = dealFor(it, ctx, state);
    if (d && d.confirmed && (d.factor < 0.99 || d.multi)) {
      const base = wfmBase(it, ctx, state).regular || 0;
      const g = ing.g ?? 0;
      const share = it.sold === 'lb' ? g / G.lb : g / (it.pack?.g || g || 1);
      save += Math.min(1, share) * base * (d.multi ? 0.25 : 1 - d.factor);
    } else if (d && d.possible) save += 0.15;
  }
  sc += Math.min(0.6, save / 4);
  // pantry use (perishables first)
  for (const ing of r.ing) {
    const have = state.pantry?.items?.[ing.k]?.g;
    if (have && have > 20) { const it = ctx.items.get(ing.k); sc += it && it.shelf <= 10 ? 0.12 : 0.04; }
  }
  if (rnd) sc += (rnd() - 0.5) * 0.35;
  return sc;
}

export function planObjective(slots, ctx, state, appeal) {
  const s = state.settings;
  let score = 0;
  const seen = new Map(), cuisines = new Map();
  let prevProtein = null, prevDay = -1;
  const dinners = slots.filter((x) => x.meal === 'dinner' && x.rid).sort((a, b) => a.day - b.day);
  for (const sl of slots) {
    if (!sl.rid || sl.leftoverOf) continue;
    const r = ctx.recipes.get(sl.rid);
    if (!r) continue;
    score += appeal.get(r.id) ?? 1;
    if (sl.meal === 'lunch' && r.meal === 'dinner') score -= 0.6;
    if (sl.meal === 'dinner' && r.meal === 'lunch') score -= 0.8;
    seen.set(r.id, (seen.get(r.id) || 0) + 1);
    cuisines.set(r.cuisine, (cuisines.get(r.cuisine) || 0) + 1);
  }
  for (const v of seen.values()) if (v > 1) score -= 2.5 * (v - 1);
  for (const v of cuisines.values()) if (v > 2) score -= 0.2 * (v - 2);
  for (const d of dinners) {
    const r = ctx.recipes.get(d.rid);
    if (prevProtein && r.protein === prevProtein && d.day === prevDay + 1 && r.protein !== 'vegetarian') score -= 0.35;
    prevProtein = r.protein; prevDay = d.day;
  }
  const proteins = new Set(dinners.map((d) => ctx.recipes.get(d.rid)?.protein));
  score += proteins.size * 0.05;
  const list = buildList(slots, ctx, { ...state, list: { extra: s.budgetScope === 'all' ? state.list.extra : [] } });
  const cost = list.mealCost + (s.budgetScope === 'all' ? list.extraCost : 0);
  const over = cost - s.budget;
  score -= 0.15 * (cost / Math.max(1, s.budget));
  if (over > 0) score -= 2 + 0.5 * over;
  return { score, cost, list };
}

export function generatePlan(state, ctx, opts = {}) {
  const seed = opts.seed ?? (Date.now() & 0xffffffff);
  const rnd = mulberry32(seed);
  const start = opts.start || isoDate(weekStartFor(new Date(), state.settings.weekStart));
  let slots = opts.keep ? opts.keep.map((x) => ({ ...x })) : makeSlots(state, start);
  const mode = state.settings.meals.lunch.mode;
  if (mode === 'mix') {
    // alternate: leftover lunch after every other dinner
    for (const sl of slots) if (sl.meal === 'lunch' && !sl.pinned) sl.useLeftover = sl.day % 2 === 1;
  } else if (mode === 'leftovers') for (const sl of slots) if (sl.meal === 'lunch') sl.useLeftover = true;
  const pools = { lunch: eligible(ctx, state, 'lunch'), dinner: eligible(ctx, state, 'dinner') };
  const appeal = new Map();
  for (const r of ctx.recipes.values()) appeal.set(r.id, recipeAppeal(r, ctx, state, rnd));
  const evalPlan = () => { applyLeftovers(slots, ctx, state); return planObjective(slots, ctx, state, appeal); };
  // greedy fill: dinners first, then lunches
  const order = slots.filter((x) => !x.pinned).sort((a, b) => (a.meal === b.meal ? a.day - b.day : a.meal === 'dinner' ? -1 : 1));
  for (const sl of order) {
    const pool = pools[sl.meal];
    if (!pool.length) continue;
    const cands = [...pool].sort((a, b) => appeal.get(b.id) - appeal.get(a.id)).slice(0, 18);
    let best = null, bestScore = -1e9;
    for (const r of cands) {
      sl.rid = r.id;
      const o = evalPlan();
      if (o.score > bestScore) { bestScore = o.score; best = r.id; }
    }
    sl.rid = best;
  }
  // coordinate descent over every candidate for each slot, plus random kicks (iterated local search)
  const free = slots.filter((x) => !x.pinned);
  const descend = (maxPasses) => {
    let o = evalPlan();
    for (let pass = 0; pass < maxPasses; pass++) {
      let changed = false;
      const order2 = [...free].sort(() => rnd() - 0.5);
      for (const sl of order2) {
        if (sl.leftoverOf) continue;
        const old = sl.rid;
        let best = old, bestO = o;
        for (const r of pools[sl.meal]) {
          if (r.id === old) continue;
          sl.rid = r.id;
          const t = evalPlan();
          if (t.score > bestO.score + 1e-6) { bestO = t; best = r.id; }
        }
        sl.rid = best;
        if (best !== old) { changed = true; o = bestO; } else o = evalPlan();
      }
      if (!changed) break;
    }
    return o;
  };
  let cur = descend(6);
  let bestSnap = slots.map((x) => x.rid), bestScore = cur.score;
  const kicks = opts.kicks ?? 3;
  for (let k = 0; k < kicks && free.length > 1; k++) {
    for (let j = 0; j < 3; j++) {
      const sl = free[Math.floor(rnd() * free.length)];
      const pool = pools[sl.meal];
      if (pool.length) sl.rid = pool[Math.floor(rnd() * pool.length)].id;
    }
    const o = descend(4);
    if (o.score > bestScore + 1e-6) { bestScore = o.score; bestSnap = slots.map((x) => x.rid); }
    else slots.forEach((x, i) => { x.rid = bestSnap[i]; });
  }
  slots.forEach((x, i) => { x.rid = bestSnap[i]; });
  cur = evalPlan();
  return { start, slots, status: 'draft', seed, cost: cur.cost, created: new Date().toISOString() };
}

// Cheapest week possible with current settings (used to explain an unreachable budget)
export function cheapestWeek(state, ctx) {
  const s2 = { ...state, settings: { ...state.settings, budget: 1 } };
  const wk = generatePlan(s2, ctx, { seed: 7, kicks: 1, start: state.week?.start });
  return wk.cost;
}

export function swapOptions(week, slotId, ctx, state, n = 6) {
  const slots = week.slots.map((x) => ({ ...x }));
  const sl = slots.find((x) => x.id === slotId);
  if (!sl) return [];
  const appeal = new Map();
  for (const r of ctx.recipes.values()) appeal.set(r.id, recipeAppeal(r, ctx, state, null));
  applyLeftovers(slots, ctx, state);
  const base = planObjective(slots, ctx, state, appeal);
  const pool = eligible(ctx, state, sl.meal).filter((r) => r.id !== sl.rid);
  const used = new Set(slots.filter((x) => x.rid && !x.leftoverOf).map((x) => x.rid));
  const res = [];
  for (const r of pool) {
    if (used.has(r.id)) continue;
    sl.rid = r.id;
    applyLeftovers(slots, ctx, state);
    const o = planObjective(slots, ctx, state, appeal);
    res.push({ rid: r.id, score: o.score, costDelta: o.cost - base.cost, cost: o.cost, over: o.cost > state.settings.budget });
  }
  res.sort((a, b) => b.score - a.score);
  return res.slice(0, n);
}

// ---------------- pantry updates ----------------
export function stockFromList(state, list) {
  const items = state.pantry.items;
  for (const l of list.lines) {
    if (l.covered || !l.buy) continue;
    if (!state.list.checked?.[lineId(l)]) continue;
    if (l.it.staple) { state.pantry.staples[l.key] = true; continue; }
    const g = l.buy.unit === 'lb' ? l.buy.qty * G.lb : l.buy.qty * (l.store === 'costco' && l.it.costco ? l.it.costco.g : l.it.pack.g);
    const add = g + (l.extraQty ? l.extraQty * (l.it.pack?.g || 0) : 0);
    const cur = items[l.key] || { g: 0 };
    items[l.key] = { g: cur.g + add, at: Date.now() };
  }
}
export function consumeRecipe(state, ctx, slot) {
  const r = ctx.recipes.get(slot.rid);
  if (!r) return;
  const f = (slot.servings + (slot.extra || 0)) / (r.serves || 4);
  for (const ing of r.ing) {
    const it = ctx.items.get(ing.k);
    if (!it || it.staple || it.free) continue;
    const cur = state.pantry.items[ing.k];
    if (!cur) continue;
    const g = (ing.g ?? ing.q * (unitGrams(it, ing.u) || 0)) * f;
    cur.g = Math.max(0, cur.g - g);
    if (cur.g < 1) delete state.pantry.items[ing.k];
  }
}
export function effRid(slot, slots) {
  if (!slot.leftoverOf) return slot.rid;
  const d = slots.find((x) => x.id === slot.leftoverOf);
  return d ? d.rid : slot.rid;
}
export function buyText(l) {
  if (!l.buy) return '';
  if (l.buy.unit === 'lb') return `${fmtQty(l.buy.qty)} lb`;
  const n = l.buy.qty + (l.extraQty || 0);
  if (l.buy.label === 'each' && l.store !== 'costco') return `${n} ${n > 1 ? baseName(l.it) : singular(baseName(l.it))}`;
  return `${n} × ${l.buy.label}`;
}
export function lineId(l) { return `${l.store}:${l.key}${l.extra ? ':x' + (l.exId || '') : ''}`; }

// ---------------- quick add by item number ----------------
// "105, 223x2, 301 x 3, milk" -> [{no, qty}] ; returns {adds, unknown}
export function parseQuickAdd(text, ctx) {
  const adds = [], unknown = [];
  for (const raw of String(text).split(/[,;\n]+/)) {
    const t = raw.trim();
    if (!t) continue;
    let m = t.match(/^#?(\d{3,4})\s*(?:[x×*]\s*(\d+(?:\.\d+)?))?$/i);
    if (m) {
      const it = ctx.byNo.get(Number(m[1]));
      if (it) adds.push({ key: it.key, qty: m[2] ? +m[2] : 1 }); else unknown.push(t);
      continue;
    }
    m = t.match(/^(\d+(?:\.\d+)?)\s*[x×*]?\s+(.+)$/);
    const q = m ? +m[1] : 1, name = (m ? m[2] : t).toLowerCase();
    const it = findItemByName(name, ctx);
    if (it) adds.push({ key: it.key, qty: q }); else unknown.push(t);
  }
  return { adds, unknown };
}
export function findItemByName(name, ctx) {
  const n = name.toLowerCase().trim();
  let best = null, bestS = 0;
  for (const it of ctx.items.values()) {
    if (it.free) continue;
    const nm = it.name.toLowerCase();
    let s = 0;
    if (nm === n || it.key === n.replace(/\s+/g, '_')) s = 10;
    else if (nm.startsWith(n)) s = 6;
    else if (nm.includes(n)) s = 4;
    else {
      const w = n.split(/\s+/).filter((x) => x.length > 2);
      const hit = w.filter((x) => nm.includes(singular(x))).length;
      if (hit) s = hit / w.length * 3;
    }
    if (s > bestS) { bestS = s; best = it; }
  }
  return bestS >= 1.5 ? best : null;
}

// ---------------- Amazon cart ----------------
export const AMAZON_WFM = 'VUZHIFdob2xlIEZvb2Rz';
export function amazonCartUrl(lines, state) {
  const params = [];
  let i = 1;
  for (const l of lines) {
    const asin = state.asinPref?.[l.key] || l.it.wfm?.asin;
    if (!asin) continue;
    const qty = l.buy.unit === 'lb' ? Math.max(1, Math.ceil(l.buy.qty)) : Math.round(l.buy.qty + (l.extraQty || 0));
    params.push(`ASIN.${i}=${asin}&Quantity.${i}=${qty}`);
    i++;
  }
  if (!params.length) return null;
  return `https://www.amazon.com/gp/aws/cart/add.html?${params.join('&')}`;
}
export function productUrl(asin) { return `https://www.amazon.com/dp/${asin}?almBrandId=${AMAZON_WFM}&fpw=alm`; }
export function wfmSearchUrl(q) { return `https://www.wholefoodsmarket.com/grocery/search?k=${encodeURIComponent(q)}`; }
export function asinFromText(t) {
  const m = String(t).match(/(?:\/dp\/|\/product\/(?:[^/?#]*-)?|asin=)?\b(B0[0-9A-Z]{8})\b/i) || String(t).match(/-(b0[0-9a-z]{8})(?:[?#/]|$)/i);
  return m ? m[1].toUpperCase() : null;
}
