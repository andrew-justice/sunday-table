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
      cartAt: 'wfm',
      theme: 'herb',
      kidName: '',
      prep: { day: 0, time: '14:00', remind: '20:00', dinner: '17:30', dinners: false },
    },
    week: null,
    history: [],
    ratings: {},
    spend: [],
    prepDone: {},
    review: null,
    pantry: { items: {}, staples: {} },
    list: { extra: [], checked: {}, cart: {}, purchasedAt: null },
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
const PROPER = /^(Italian|Greek|Dijon|Parmesan|Swiss|Mexican|Kalamata|English|Brussels|Worcestershire|Hawaiian|Hass)\b/;
export function baseName(item) {
  let n = (item.name || item.key).split(',')[0].trim();
  return PROPER.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1);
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

// ---------------- serving size ----------------
// One serving's cooked weight, estimated from the ingredients with standard cooking yields: meat and fish lose
// water, dry pasta and grains absorb it, roasted and sautéed vegetables shrink, simmered liquids cook down a little,
// and water measured out in the steps counts. Spoonable dishes also get cups, handhelds a count.
// A recipe's `sv` text (the `serving:` line in its recipe file) replaces the automatic description.
const COOK_YIELD = { chicken_breast: 0.75, chicken_tender: 0.75, chicken_thigh: 0.72, ground_turkey: 0.78, ground_beef: 0.72, ground_pork: 0.72, ground_lamb: 0.72, flank_steak: 0.75, sirloin_steak: 0.75, pork_tenderloin: 0.75, pork_chop: 0.75, italian_sausage: 0.75, chorizo: 0.7, bacon: 0.3, kielbasa: 0.95, chicken_sausage: 0.95, meatballs_frozen: 0.95, salmon_fillet: 0.82, cod_fillet: 0.8, shrimp: 0.85, egg: 0.95, spinach_frozen: 0.6 };
// dry starches: [weight gain when cooked in their own water, grams per cooked cup, name when served on the side]
const STARCH = { rice_white: [2.6, 158, 'rice'], rice_frozen: [1, 160, 'rice'], couscous: [2.6, 157, 'couscous'], quinoa: [3, 185, 'quinoa'], orzo: [2.3, 160], pasta_short: [2.3, 140], penne: [2.3, 140], spaghetti: [2.3, 140], egg_noodles: [2.3, 160], lo_mein: [2.3, 160], rice_noodles: [2.2, 175], tortellini: [1.15, 0], green_lentils: [2.5, 198] };
const STARCH_WORD = { rice_white: /\brice\b/i, rice_frozen: /\brice\b/i, couscous: /couscous/i, quinoa: /quinoa/i, orzo: /orzo/i, pasta_short: /pasta|shells|rotini|ditalini|penne|macaroni|elbows/i, penne: /penne|pasta/i, spaghetti: /spaghetti|pasta|noodles/i, egg_noodles: /noodles/i, lo_mein: /noodles/i, rice_noodles: /noodles/i, tortellini: /tortellini/i, green_lentils: /lentils/i };
const LIQUID = new Set(['water', 'chicken_broth', 'vegetable_broth', 'beef_broth', 'coconut_milk', 'milk', 'heavy_cream', 'tomato_sauce', 'diced_tomato', 'crushed_tomato', 'marinara']);
const COOKED_VEG = new Set(['asparagus', 'baby_bok_choy', 'baby_potato', 'bell_pepper', 'broccoli', 'brussels_sprouts', 'butternut_squash', 'carrot', 'celery', 'eggplant', 'green_beans', 'kale', 'leek', 'shallot', 'snap_peas', 'sweet_potato', 'yellow_onion', 'zucchini']);
const FATS = new Set(['olive_oil', 'vegetable_oil', 'sesame_oil', 'butter']);
const LEAFY = new Set(['romaine', 'mixed_greens', 'lettuce_butter']);
const READY_MEAT = new Set(['bacon', 'chicken_rotisserie', 'deli_ham', 'deli_turkey', 'salami', 'pepperoni', 'prosciutto', 'smoked_salmon']);
const BREAD = new Set(['sandwich_bread', 'baguette', 'ciabatta', 'naan', 'pita', 'tortilla_flour', 'tortilla_corn', 'burger_bun', 'english_muffin', 'bagel', 'hawaiian_roll']);
const PLURAL = { taco: 'tacos', tostada: 'tostadas', fajita: 'fajitas', quesadilla: 'quesadillas', wrap: 'wraps', burger: 'burgers', slider: 'sliders', sandwich: 'sandwiches', bagel: 'bagels', pita: 'pitas', toast: 'toasts', flatbread: 'flatbreads', pizza: 'pizzas', patty: 'patties', meatball: 'meatballs', cake: 'cakes', kofta: 'kofta', naan: 'naan', tortilla: 'tortillas', 'grilled cheese': 'grilled cheeses' };
const NB = '\u00a0'; // keep amounts and their units on one line
const countText = (c, noun) => { const v = c >= 1 ? Math.round(c * 2) / 2 : Math.round(c * 4) / 4; return `${fmtQty(v).replace(' ', NB)}${NB}${v > 1 ? PLURAL[noun] || noun + 's' : noun}`; };
const SIDE_DESC = /\bslaw\b|coleslaw|side salad|green salad|chopped salad|simple salad|big salad|crunchy salad|cucumber salad|on the side|with grapes\b/i;
const WATER_RE = /(\d+(?:\s+\d+\/\d+)?|\d+\/\d+)(?:\s*[–-]\s*(\d+))?\s*(cups?|tablespoons?|teaspoons?)\s+(?:of\s+)?(?:(?:warm|cold|hot|tap|very hot)\s+)?water\b/gi;
const num = (t) => t.trim().split(/\s+/).reduce((a, p) => a + (p.includes('/') ? +p.split('/')[0] / +p.split('/')[1] : +p), 0);

// Is this pasta or grain cooked on its own (boiled, soaked or simmered in water) rather than in the dish's liquid?
function starchOnItsOwn(r, k) {
  const re = STARCH_WORD[k];
  if (!re) return false;
  const step = r.steps.find((s) => re.test(s) && /simmer|boil|cook|soak|stir in|bring|heat|toast|add/i.test(s));
  if (!step) return true;
  if (/broth|stock|coconut milk|\bmilk\b|\bcream\b|tomato sauce|tomatoes|marinara/i.test(step)) return false;
  return /water|boiling|according to the package|soak/i.test(step);
}

function handheldCount(r) {
  const name = r.name, steps = r.steps.join(' '), s = r.serves || 4;
  const q = (...ks) => r.ing.filter((i) => ks.includes(i.k) && !i.opt && (i.u === 'each' || i.u === 'slice')).reduce((a, i) => a + i.q, 0);
  let c = 0, noun = '';
  if (/lettuce (wraps|cups)/i.test(name)) return null;
  if (/\btacos?\b/i.test(name) && !/salad|soup|bowl/i.test(name)) { c = q('tortilla_corn', 'tortilla_flour'); noun = 'taco'; }
  else if (/tostada/i.test(name)) { c = q('tortilla_corn'); noun = 'tostada'; }
  else if (/fajita/i.test(name)) { c = q('tortilla_corn', 'tortilla_flour'); noun = 'fajita'; }
  else if (/bagel/i.test(name)) { c = q('bagel'); noun = 'bagel'; }
  else if (/quesadilla/i.test(name)) { c = q('tortilla_flour') / (/\bfold/i.test(steps) ? 1 : 2); noun = 'quesadilla'; }
  else if (/\bwraps?\b/i.test(name)) { c = q('tortilla_flour'); noun = 'wrap'; }
  else if (/slider/i.test(name)) { c = q('hawaiian_roll'); noun = 'slider'; }
  else if (/burger/i.test(name)) { c = q('burger_bun'); noun = 'burger'; }
  else if (/pitas\b|pita pockets/i.test(name)) { c = q('pita'); noun = 'pita'; }
  else if (/sandwich|panini|\bmelts?\b|croque|sloppy joe|\bblt\b(?! pasta)/i.test(name)) { c = q('ciabatta', 'burger_bun', 'english_muffin', 'bagel') + q('sandwich_bread') / 2; noun = 'sandwich'; }
  else if (/\btoasts?\b/i.test(name)) { c = q('sandwich_bread') + q('ciabatta') * 2; noun = 'toast'; }
  else if (/flatbread/i.test(name)) { c = q('naan'); noun = 'flatbread'; }
  else if (/pizza/i.test(name)) { c = q('naan') + q('english_muffin') * 2; noun = 'pizza'; }
  else if (/patt|meatball|cake|kofta|falafel/i.test(name) && !/soup|pancake|bowl/i.test(name)) {
    const m = steps.match(/into (\d+) (?:small |flat |long |thin |even )*(?:patties|meatballs|cakes|logs|balls|ovals|kofta)/i);
    if (m) { c = +m[1]; noun = /kofta/i.test(name) ? 'kofta' : /meatball/i.test(name) ? 'meatball' : /cake/i.test(name) ? 'cake' : 'patty'; }
  }
  c /= s;
  if (!noun || !(c >= 0.75)) return null;
  const sides = !['taco', 'tostada', 'fajita'].includes(noun) && (/ with (?:a |an )?(?:[\w-]+ )*?(?:salad|slaw|coleslaw)\b/i.test(name) || SIDE_DESC.test(r.desc || ''));
  return `${countText(c, noun)}${sides ? ' plus sides' : ''}`;
}

const cupsText = (c) => { const v = Math.max(0.25, Math.round(c * 4) / 4); return `${fmtQty(v).replace(' ', NB)}${NB}${v > 1 ? 'cups' : 'cup'}`; };
export function weightText(g) { return `${Math.round(g / 5) * 5}${NB}g, ${Math.round(g / 28.35 * 2) / 2}${NB}oz`; }

export function servingInfo(r, items, n) {
  n = n || r.serves || 4;
  const m = r.method || [], has = (x) => m.includes(x);
  const simmered = has('soup') || has('one-pot');
  const roasted = has('sheet-pan') || has('grill') || has('bake');
  const sauteed = has('skillet') || has('stir-fry') || has('pasta');
  const vegF = simmered ? 1 : roasted ? 0.78 : sauteed ? 0.85 : 1;
  const liqF = simmered ? 0.9 : roasted || sauteed ? 0.85 : 1;
  let total = 0, lines = 0, known = 0, side = null, breadG = 0, leafyG = 0;
  const ownWater = [], breads = {};
  const grilledCheese = /grilled cheese/i.test(r.name);
  for (const ing of r.ing) {
    if (ing.opt) continue;
    lines++;
    const it = items.get(ing.k), k = ing.k;
    const g = it ? (ing.g ?? ing.q * (unitGrams(it, ing.u) || 0)) : 0;
    if (!(g > 0)) { if (it?.free) known++; continue; }
    known++;
    let f = 1;
    if (STARCH[k]) {
      const own = starchOnItsOwn(r, k);
      if (own) ownWater.push(STARCH_WORD[k]);
      f = own ? STARCH[k][0] : 1;
      if (STARCH[k][2] && (own || k === 'rice_frozen' || !simmered) && !has('salad') && !/fried rice|jambalaya|paella|risotto|pilaf/i.test(r.name)) side = { g: g * STARCH[k][0], name: STARCH[k][2], cup: STARCH[k][1] };
    } else if (BREAD.has(k) && !/torn|tear|strips|cubes|crumb|bite-size/i.test(ing.note || '')) { breadG += g; breads[k] = (breads[k] || 0) + (ing.u === 'each' || ing.u === 'slice' ? ing.q : 0); }
    else if (grilledCheese && ing.u === 'slice') breadG += g;
    else if (LEAFY.has(k)) leafyG += g;
    else if (COOK_YIELD[k]) f = COOK_YIELD[k];
    else if (k === 'mushroom') f = vegF < 1 ? 0.6 : 1;
    else if (COOKED_VEG.has(k)) f = vegF;
    else if (LIQUID.has(k)) f = liqF;
    else if (FATS.has(k)) f = g >= 50 && sauteed ? 0.45 : 0.85;
    total += g * f;
  }
  if (!lines || known / lines < 0.85) return null;
  // water measured out in the steps, except water for pasta or grains cooked on their own, or anything drained
  if (!r.ing.some((i) => i.k === 'water')) {
    let w = 0;
    for (const st of r.steps) {
      if (ownWater.some((re) => re && re.test(st))) continue;
      for (const sent of st.split(/(?<=[.;])\s+/)) {
        if (/microwave|drain|ice water|soak|boiling|pasta water|noodle water|cooking water|rinse/i.test(sent)) continue;
        for (const mm of sent.matchAll(WATER_RE)) {
          const a = num(mm[1]), b = mm[2] ? +mm[2] : a;
          w += (a + b) / 2 * (/^cup/i.test(mm[3]) ? 237 : /^tab/i.test(mm[3]) ? 15 : 5);
        }
      }
    }
    total += w * liqF;
  }
  const per = total / (r.serves || 4);
  const sideG = side ? side.g / (r.serves || 4) : 0;
  const sideText = side ? ` with ${cupsText(sideG / side.cup)} ${side.name}` : '';
  let desc = r.sv || handheldCount(r);
  if (!desc) {
    const meat = r.ing.filter((i) => !i.opt && items.get(i.k)?.cat === 'meat' && !READY_MEAT.has(i.k));
    const whole = meat.some((i) => !/^ground_|chorizo|shrimp|meatballs/.test(i.k) && (i.u === 'each' || !/cut|slice|cube|chop|piece|strip|shred|dice|bite|chunk|casing/i.test(i.note || '')));
    const eggy = !meat.length && /\beggs?\b(?! noodles)|omelet|frittata|shakshuka|huevos|chilaquiles/i.test(r.name);
    const plated = whole || eggy || /fritter|pancake|quesadilla|okonomiyaki|cakes/i.test(r.name);
    const grainSalad = r.ing.some((i) => !i.opt && STARCH[i.k]);
    const beanSalad = r.ing.some((i) => !i.opt && /beans|chickpeas|lentils|corn_/.test(i.k));
    const pasta = has('pasta') || r.ing.some((i) => ['pasta_short', 'penne', 'spaghetti', 'egg_noodles', 'lo_mein', 'rice_noodles', 'gnocchi', 'tortellini', 'orzo'].includes(i.k));
    let perCup = 0;
    if (has('soup')) perCup = 245;
    else if (/fried rice/i.test(r.name)) perCup = 165;
    else if (has('salad')) perCup = grainSalad ? 150 : beanSalad && !leafyG ? 160 : 0;
    else if (has('one-pot')) perCup = pasta || !side && /rice|jambalaya/i.test(r.name) ? 200 : 240;
    else if (!plated && (has('pasta') || has('stir-fry') || has('skillet') || has('bowl'))) perCup = has('stir-fry') ? 180 : pasta ? 200 : 210;
    if (perCup) {
      // bread and leafy salads served alongside aren't measured in cups; name them instead
      const s = r.serves || 4, extras = [];
      let mainG = per - sideG - breadG / s;
      if (grilledCheese) extras.push(countText((breads.sandwich_bread || 0) / 2 / s, 'grilled cheese'));
      else for (const [k, nb] of Object.entries(breads)) {
        const c = nb / s, nm = { naan: 'naan', pita: 'pita', tortilla_flour: 'tortilla', tortilla_corn: 'tortilla' }[k];
        extras.push(nm && c >= 0.75 ? countText(c, nm) : 'bread');
      }
      if (leafyG && !['salad', 'soup', 'one-pot', 'bowl'].some(has)) { mainG -= leafyG / s; extras.push(/lettuce (wraps|cups)/i.test(r.name) || r.ing.some((i) => LEAFY.has(i.k) && /leaves/i.test(i.note || '')) ? 'lettuce leaves' : 'salad'); }
      const ex = [...new Set(extras)];
      desc = `about ${cupsText(mainG / perCup)}${sideText}${ex.length ? ' plus ' + ex.join(' and ') : ''}`;
    } else desc = `1/${n} of the recipe${sideText}`;
  }
  return { g: per, desc, text: `${desc} (${weightText(per)})` };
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
// Everything one planned meal takes at the week's servings. The list buys these amounts and cooking uses them up.
function eachUse(sl, ctx, state, fn) {
  const r = sl.rid && !sl.leftoverOf ? ctx.recipes.get(sl.rid) : null;
  if (!r) return;
  const f = (sl.servings + (sl.extra || 0)) / (r.serves || 4);
  for (const ing of r.ing) {
    if (ing.opt && !state.settings.includeOptional && !(sl.opts && sl.opts[ing.k])) continue;
    const it = ctx.items.get(ing.k);
    if (!it || it.free) continue;
    fn(it, (ing.g ?? ing.q * (unitGrams(it, ing.u) || 0)) * f);
  }
}
export function computeNeeds(slots, ctx, state) {
  const needs = new Map();
  for (const sl of slots) {
    if (sl.cooked) continue; // already made: its food is used up, so there's nothing left to buy
    eachUse(sl, ctx, state, (it, g) => {
      const n = needs.get(it.key) || { g: 0, uses: [] };
      n.g += g; n.uses.push({ slot: sl.id, rid: sl.rid, g });
      needs.set(it.key, n);
    });
  }
  return needs;
}

// Fresh food from an earlier week stops counting once it has under two good days left when the week starts.
// Meat that freezes well is assumed to be in the freezer.
export function pastBest(it, stock, startISO) {
  if (!stock?.at || !(it.shelf <= 30) || (it.cat === 'meat' && !NO_FREEZE.has(it.key))) return false;
  const ref = startISO ? parseISO(startISO).getTime() : Date.now();
  return (ref - stock.at) / 864e5 + 2 > it.shelf;
}
// A shortfall this small isn't worth another pack. Buying rounds down by it, so the list has to forgive the same amount.
function slackG(it, store) {
  if (store === 'costco' && it.costco) return it.costco.g * 0.02;
  if (it.sold === 'lb') return G.lb * 0.02;
  return Math.max(1, (it.pack?.g || 1) * 0.06);
}

export function packsFor(item, store, gramsNeeded) {
  const g = gramsNeeded - slackG(item, store);
  if (store === 'costco' && item.costco) {
    return { qty: Math.max(1, Math.ceil(g / item.costco.g)), unit: 'pack', label: item.costco.label, g: item.costco.g };
  }
  if (item.sold === 'lb') {
    const lb = Math.max(0.5, Math.ceil(g / G.lb / 0.25) * 0.25);
    return { qty: lb, unit: 'lb', label: `${fmtQty(lb)} lb`, g: lb * G.lb };
  }
  const pg = item.pack?.g || 1;
  const qty = Math.max(1, Math.ceil(g / pg));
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
    const stock = pantry.items?.[key];
    const old = stock && pastBest(it, stock, state.week?.start) ? Math.max(1, Math.round((Date.now() - stock.at) / 864e5)) : 0;
    const have = stock && !old ? stock.g : 0;
    const rem = n.g - have;
    const store = storeFor(it, state);
    if (rem <= 1 || (have > 0 && rem <= slackG(it, store))) {
      lines.push({ key, it, store, need: n.g, have, covered: true, uses: n.uses, cost: 0, budgetCost: 0 });
      continue;
    }
    const buy = packsFor(it, store, rem);
    const c = buyCost(it, store, buy.qty, ctx, state);
    let budgetCost = c.cost;
    if (store === 'costco' && c.cost != null) budgetCost = c.cost * (rem / buy.g); // amortize bulk buys
    mealCost += budgetCost || 0;
    lines.push({ key, it, store, need: n.g, have, old, rem, buy, cost: c.cost, budgetCost, est: c.est, proxy: c.proxy, deal: c.deal, uses: n.uses });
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
  const rs = ratingStats(state, r.id);
  if (rs) {
    sc += rs.avg * 0.3;
    if (s.toddler && rs.kidAvg != null) sc += rs.kidAvg > 0 ? 0.1 * rs.kidAvg : 0.3 * rs.kidAvg;
  }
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
    const stock = state.pantry?.items?.[ing.k];
    if (!stock || stock.g <= 20) continue;
    const it = ctx.items.get(ing.k);
    if (it && !pastBest(it, stock, state.week?.start)) sc += it.shelf <= 10 ? 0.12 : 0.04;
  }
  if (rnd) sc += (rnd() - 0.5) * 0.35;
  return sc;
}

// What the week costs in all: what's still on the list plus what already went from the list to the pantry or the table
export function planCost(list, state) {
  const all = state.settings.budgetScope === 'all', paid = state.week?.paid;
  return list.mealCost + (all ? list.extraCost : 0) + (paid ? paid.meals + (all ? paid.extra : 0) : 0);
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
  const cost = planCost(list, state);
  const over = cost - s.budget;
  score -= 0.15 * (cost / Math.max(1, s.budget));
  if (over > 0) score -= 2 + 0.5 * over;
  return { score, cost, list };
}

export function generatePlan(state, ctx, opts = {}) {
  const seed = opts.seed ?? (Date.now() & 0xffffffff);
  const rnd = mulberry32(seed);
  const start = opts.start || isoDate(weekStartFor(new Date(), state.settings.weekStart));
  state = { ...state, week: state.week?.start === start ? state.week : { start } };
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
  // Local search tries the most appealing recipes plus the cheapest ones (so tight budgets stay reachable),
  // not the whole pool: keeps planning fast as the library grows.
  const cap = opts.cap ?? 72;
  const perServing = (r) => { let c = 0; for (const ing of r.ing) { if (ing.opt) continue; const it = ctx.items.get(ing.k); if (!it || it.free || it.staple) continue; const base = wfmBase(it, ctx, state).regular; if (base == null) continue; const g = ing.g ?? ing.q * (unitGrams(it, ing.u) || 0); c += g * (it.sold === 'lb' ? base / 453.592 : base / (it.pack?.g || 1)); } return c / (r.serves || 4); };
  const cands = {};
  for (const m of ['lunch', 'dinner']) {
    const p = pools[m];
    if (p.length <= cap) { cands[m] = p; continue; }
    const byAppeal = [...p].sort((a, b) => appeal.get(b.id) - appeal.get(a.id)).slice(0, Math.round(cap * (opts.share ?? 0.5)));
    const pick = new Set(byAppeal);
    const inSeason = p.filter((r) => (r.season || ['all']).some((x) => x === state.settings.season || x === 'all'));
    const cost = new Map(inSeason.map((r) => [r.id, perServing(r)]));
    for (const r of inSeason.sort((a, b) => cost.get(a.id) - cost.get(b.id))) { if (pick.size >= cap) break; pick.add(r); }
    cands[m] = [...pick];
  }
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
        for (const r of cands[sl.meal]) {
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
      const pool = cands[sl.meal];
      if (pool.length) sl.rid = pool[Math.floor(rnd() * pool.length)].id;
    }
    const o = descend(4);
    if (o.score > bestScore + 1e-6) { bestScore = o.score; bestSnap = slots.map((x) => x.rid); }
    else slots.forEach((x, i) => { x.rid = bestSnap[i]; });
  }
  slots.forEach((x, i) => { x.rid = bestSnap[i]; });
  cur = evalPlan();
  // The budget is the hard limit: if the shortlist couldn't fit it, search every eligible recipe
  if (cur.cost > state.settings.budget + 0.5 && Number.isFinite(cap)) {
    const full = generatePlan(state, ctx, { ...opts, seed, cap: Infinity });
    if (full.cost < cur.cost) return full;
  }
  return { start, slots, status: 'draft', seed, cost: cur.cost, created: new Date().toISOString() };
}

// Cheapest week possible with current settings (used to explain an unreachable budget)
export function cheapestWeek(state, ctx) {
  const s2 = { ...state, settings: { ...state.settings, budget: 1 } };
  const wk = generatePlan(s2, ctx, { seed: 7, kicks: 1, start: state.week?.start, cap: Infinity });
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
  const items = state.pantry.items, usual = new Set((state.usuals || []).map((u) => u.key)), added = new Set();
  for (const l of list.lines) {
    if (l.covered || !l.buy) continue;
    if (!state.list.checked?.[lineId(l)]) continue;
    if (l.it.staple) { state.pantry.staples[l.key] = true; continue; }
    const per = l.buy.unit === 'lb' ? G.lb : l.store === 'costco' && l.it.costco ? l.it.costco.g : l.it.pack?.g || 0;
    const cur = items[l.key];
    // Usuals get used up every week and old fresh food is past its best, so a new one replaces those instead of piling up
    const keep = cur && (added.has(l.key) || (!usual.has(l.key) && !pastBest(l.it, cur, state.week?.start))) ? cur.g : 0;
    items[l.key] = { g: keep + (l.buy.qty + (l.extraQty || 0)) * per, at: Date.now() };
    added.add(l.key);
  }
}
// Cooking a meal takes what it used out of the pantry and remembers it, so it can be put back
export function cookMeal(state, ctx, sl) {
  if (sl.cooked) return;
  const used = {};
  eachUse(sl, ctx, state, (it, g) => {
    const cur = it.staple ? null : state.pantry.items[it.key];
    if (!cur) return;
    const take = Math.min(cur.g, g);
    used[it.key] = { g: (used[it.key]?.g || 0) + take, at: cur.at };
    cur.g -= take;
    if (cur.g < 1) delete state.pantry.items[it.key];
  });
  sl.cooked = true;
  sl.used = used;
}
export function putBack(state, used) {
  for (const [key, u] of Object.entries(used || {})) {
    const cur = state.pantry.items[key];
    if (cur) cur.g += u.g; else if (u.g >= 1) state.pantry.items[key] = { g: u.g, at: u.at };
  }
}
export function uncookMeal(state, sl) {
  if (!sl.cooked) return;
  putBack(state, sl.used);
  sl.cooked = false;
  delete sl.used;
}
// A different meal in the slot: the old one's rating and cooked mark don't carry over
export function setMeal(state, sl, rid) {
  uncookMeal(state, sl);
  delete sl.rating;
  sl.rid = rid;
}
// The week is over. Meals nobody marked are taken as made; the ones that took food are returned so it can be put back.
export function closeWeek(state, ctx) {
  const wk = state.week, assumed = [];
  if (wk.status !== 'locked' && !wk.paid) return null; // never shopped for
  applyLeftovers(wk.slots, ctx, state);
  for (const sl of wk.slots) {
    if (!sl.rid || sl.leftoverOf || sl.cooked) continue;
    cookMeal(state, ctx, sl);
    if (Object.keys(sl.used).length) assumed.push({ day: sl.day, meal: sl.meal, rid: sl.rid, used: sl.used });
  }
  return assumed.length ? { start: wk.start, meals: assumed } : null;
}
export function effRid(slot, slots) {
  if (!slot.leftoverOf) return slot.rid;
  const d = slots.find((x) => x.id === slot.leftoverOf);
  return d ? d.rid : slot.rid;
}
export function buyText(l) {
  if (!l.buy) return '';
  if (l.buy.unit === 'lb') return `${fmtQty(l.buy.qty + (l.extraQty || 0))} lb`;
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

// ---------------- Whole Foods cart ----------------
// Amazon's multi-item cart link (/gp/aws/cart/add.html) no longer takes Whole Foods groceries: it opens and adds nothing.
// So the app walks through the list one product page at a time, with the amount to add.
export const AMAZON_WFM = 'VUZHIFdob2xlIEZvb2Rz';
export const CART_URL = { wfm: 'https://www.wholefoodsmarket.com/cart', amazon: `https://www.amazon.com/cart/localmarket?almBrandId=${AMAZON_WFM}` };
// The Whole Foods part of the list as steps. A step counts as done only while the amount added still covers the list.
export function cartSteps(lines, ctx, state) {
  const amazon = state.settings.cartAt === 'amazon';
  const fresh = ctx.prices?.p && ctx.prices.fetched && Date.now() - Date.parse(ctx.prices.fetched) < 10 * 864e5;
  return lines.filter((l) => !l.covered && l.buy && l.store === 'wfm').map((l) => {
    const own = state.asinPref?.[l.key], asin = own || l.it.wfm?.asin || null;
    const n = l.buy.qty + (l.extraQty || 0);
    const amt = l.buy.unit === 'lb' ? `${fmtQty(n)} lb` : String(Math.max(1, Math.round(n)));
    const id = lineId(l), saved = state.list.cart?.[id];
    const enough = saved && (saved.amt === amt || (saved.s === 'in' && saved.n >= n)); // the list can shrink as meals get cooked
    const search = wfmSearchUrl(l.it.name);
    return {
      id, key: l.key, asin, amt, n, search, name: (!own && l.it.wfm?.title) || l.it.name,
      url: !asin ? search : amazon ? productUrl(asin) : wfmProductUrl(asin),
      unsure: !!(asin && !own && fresh && !ctx.prices.p[asin]), // no South Windsor price in this week's check
      state: enough ? saved.s : '',
      was: saved && saved.s === 'in' && !enough ? saved.amt : '',
    };
  });
}
export function alexaText(steps) {
  return `Add these to my Whole Foods cart:\n${steps.map((s) => `${/lb$/.test(s.amt) ? s.amt : `${s.amt} x`} ${s.name}`).join('\n')}`;
}
export function wfmProductUrl(asin) { return `https://www.wholefoodsmarket.com/grocery/product/${String(asin).toLowerCase()}`; }
export function productUrl(asin) { return `https://www.amazon.com/dp/${asin}?almBrandId=${AMAZON_WFM}&fpw=alm`; }
export function wfmSearchUrl(q) { return `https://www.wholefoodsmarket.com/grocery/search?k=${encodeURIComponent(q)}`; }
export function asinFromText(t) {
  const m = String(t).match(/(?:\/dp\/|\/product\/(?:[^/?#]*-)?|asin=)?\b(B0[0-9A-Z]{8})\b/i) || String(t).match(/-(b0[0-9a-z]{8})(?:[?#/]|$)/i);
  return m ? m[1].toUpperCase() : null;
}

// ---------------- ratings ----------------
// s: 2 loved it, 1 fine, -1 not again; k: true/false whether the toddler ate it (null = not asked)
export function ratingStats(state, rid) {
  const hist = state.ratings?.[rid];
  if (!hist || !hist.length) return null;
  const recent = hist.slice(-3);
  const avg = recent.reduce((a, h) => a + (h.s === 2 ? 1 : h.s === -1 ? -1 : 0), 0) / recent.length;
  const kids = hist.filter((h) => h.k === true || h.k === false).slice(-3);
  const kidAvg = kids.length ? kids.reduce((a, h) => a + (h.k ? 1 : -1), 0) / kids.length : null;
  return { n: hist.length, last: hist[hist.length - 1], avg, kidAvg, loved: hist.some((h) => h.s === 2) };
}
export function rateMeal(state, rid, entry) {
  state.ratings ||= {};
  const list = (state.ratings[rid] ||= []);
  const i = list.findIndex((h) => h.w === entry.w && h.slot === entry.slot);
  if (i >= 0) list[i] = { ...list[i], ...entry }; else list.push(entry);
  if (list.length > 12) list.splice(0, list.length - 12);
}
export function unrateMeal(state, rid, w, slot) {
  const list = state.ratings?.[rid];
  if (!list) return;
  const i = list.findIndex((h) => h.w === w && h.slot === slot);
  if (i >= 0) list.splice(i, 1);
  if (!list.length) delete state.ratings[rid];
}
export const RATING_LABEL = { 2: 'Loved it', 1: 'Fine', '-1': 'Not again' };

// ---------------- Sunday prep ----------------
// Days cut produce (and grated cheese) keeps in the fridge, and rough minutes of knife work per piece.
const CUT_KEEP = { yellow_onion: 4, red_onion: 4, shallot: 3, bell_pepper: 4, carrot: 5, celery: 5, broccoli: 4, green_beans: 4, kale: 4, garlic: 3, ginger: 5, green_onion: 3, jalapeno: 4, mushroom: 2, zucchini: 2, cucumber: 2, snap_peas: 3, asparagus: 2, brussels_sprouts: 3, cheddar: 7 };
const CUT_MIN = { yellow_onion: 2, red_onion: 2, shallot: 1.5, bell_pepper: 2, carrot: 1, celery: 0.7, broccoli: 3, green_beans: 3, kale: 3, garlic: 0.4, ginger: 1, green_onion: 1, jalapeno: 1, mushroom: 3, zucchini: 2, cucumber: 2, snap_peas: 2, asparagus: 2, brussels_sprouts: 3, cheddar: 2 };
const CUT_RE = /(dic|chop|minc|slic|grat|shred|julienn|matchstick|floret|trim|cube|cubed|halv|quarter|wedge|strip|sliver|ribbon|\bcut\b)/i;
const NO_FREEZE = new Set(['chicken_rotisserie', 'bacon', 'pepperoni', 'salami', 'deli_ham', 'deli_turkey', 'smoked_salmon', 'kielbasa']);
const COUNT_UNITS = new Set(['each', 'clove', 'head', 'bunch', 'stalk', 'ear', 'heart', 'piece']);

// Normalized week for prep: [{id, day, meal, rid, n, leftover}]
export function prepSlotsFor(week, ctx, state) {
  applyLeftovers(week.slots, ctx, state);
  return week.slots.map((sl) => ({ id: sl.id, day: sl.day, meal: sl.meal, rid: effRid(sl, week.slots), n: sl.leftoverOf ? sl.servings : sl.servings + (sl.extra || 0), leftover: !!sl.leftoverOf }));
}

// The date to prep: the latest date on or before the week's first day that falls on the chosen weekday.
export function prepDateFor(startISO, dow) {
  const s = parseISO(startISO);
  return addDays(s, -((s.getDay() - dow + 7) % 7));
}

export function buildPrep(wk, look, prefs, todayISO) {
  let prepDate = prepDateFor(wk.start, prefs?.day ?? 0);
  if (todayISO && isoDate(prepDate) < todayISO) prepDate = parseISO(todayISO); // prep day already passed: plan from today
  const start = parseISO(wk.start);
  const shift = Math.round((start - prepDate) / 864e5);
  const dayName = (i) => DAYS[addDays(start, i).getDay()];
  const tasks = [], chop = new Map(), reminders = new Map();
  let rice = null, quinoa = null, shred = null;
  const remind = (off, text, detail) => {
    const d = addDays(prepDate, off - 1);
    const k = isoDate(d);
    if (!reminders.has(k)) reminders.set(k, { date: k, items: [] });
    reminders.get(k).items.push({ text, detail });
  };
  const slots = wk.slots.filter((s) => s.rid && !s.leftover).sort((a, b) => a.day - b.day || (a.meal === 'lunch' ? -1 : 1));
  for (const sl of slots) {
    const r = look.recipe(sl.rid);
    if (!r) continue;
    const off = sl.day + shift; // days after prep day
    if (off < 0 || (off === 0 && sl.meal === 'lunch')) continue; // past meals, and lunch is usually before the prep session
    const f = (sl.n || r.serves) / (r.serves || 4);
    const when = `${dayName(sl.day)} ${sl.meal}`;
    const use = { day: sl.day, when, recipe: r.name, rid: r.id };
    for (const ing of r.ing) {
      if (ing.opt) continue;
      const it = look.item(ing.k);
      if (!it) continue;
      const note = ing.note || '';
      if (CUT_KEEP[ing.k] && CUT_RE.test(note)) {
        if (off <= CUT_KEEP[ing.k]) {
          const g = chop.get(ing.k) || { key: ing.k, name: it.name, parts: [], minutes: 0, keep: CUT_KEEP[ing.k] };
          const count = COUNT_UNITS.has(ing.u) ? ing.q * f : Math.max(1, (ing.g ?? 0) * f / (it.units?.each || 150));
          g.minutes += Math.max(0.5, (CUT_MIN[ing.k] || 2) * count);
          g.parts.push({ ...use, text: `${ingText(ing, it, f)}, ${note.split(/[;(]/)[0].trim()}` });
          chop.set(ing.k, g);
        }
        continue;
      }
      if ((ing.k === 'rice_white' || ing.k === 'quinoa') && !/uncooked|in the pan|in the pot/i.test(note)) {
        const keep = ing.k === 'rice_white' ? 4 : 5;
        if (off <= keep) {
          const cell = ing.k === 'rice_white' ? (rice ||= { cups: 0, uses: [] }) : (quinoa ||= { cups: 0, uses: [] });
          cell.cups += (ing.u === 'cup' ? ing.q : (ing.g ?? 0) / 185) * f;
          cell.uses.push(use);
        }
        continue;
      }
      if (ing.k === 'chicken_rotisserie' && off <= 3 && /shred|chop|dic|slic|pull/i.test(note)) {
        shred ||= { cups: 0, uses: [] };
        shred.cups += (ing.u === 'cup' ? ing.q : (ing.g ?? 0) / 140) * f;
        shred.uses.push(use);
        continue;
      }
      if (it.cat === 'meat' && !NO_FREEZE.has(ing.k)) {
        const nm = baseName(it);
        if (ing.k === 'shrimp') {
          if (off >= 1) remind(off, `Move the shrimp to the fridge to thaw`, `For ${when}: ${r.name}. In a rush, thaw it in cold water for 10 minutes.`);
        } else if (off > (it.shelf ?? 2)) {
          tasks.push({ id: `freeze:${sl.id}:${ing.k}`, kind: 'freeze', title: `Freeze the ${nm} for ${when}`, detail: `${r.name}. Freeze it flat in a zip-top bag so it thaws overnight.`, minutes: 1, day: sl.day });
          remind(off, `Move the ${nm} to the fridge to thaw`, `For ${when}: ${r.name}`);
        }
      }
    }
    for (const a of r.ahead || []) {
      if (off <= (a.d ?? 3)) tasks.push({ id: `ahead:${sl.id}:${a.t.slice(0, 24)}`, kind: 'ahead', title: a.t, detail: `For ${when}: ${r.name}. Keeps ${a.d} ${a.d === 1 ? 'day' : 'days'}.`, minutes: 4, day: sl.day });
      else if (off >= 1) remind(off, a.t, `For ${when}: ${r.name}`);
    }
  }
  const usesText = (uses) => [...new Set(uses.map((u) => u.when))].join(', ');
  if (rice) tasks.unshift({ id: 'cook:rice', kind: 'cook', title: `Cook ${fmtQty(Math.round(rice.cups * 4) / 4)} ${unitLabel('cup', rice.cups)} rice`, detail: `Dry measure, for ${usesText(rice.uses)}. Spread it out to cool, then refrigerate; it keeps 4 days. Reheat with a splash of water.`, minutes: 5, day: rice.uses[0].day });
  if (quinoa) tasks.unshift({ id: 'cook:quinoa', kind: 'cook', title: `Cook ${fmtQty(Math.round(quinoa.cups * 4) / 4)} ${unitLabel('cup', quinoa.cups)} quinoa`, detail: `Dry measure, for ${usesText(quinoa.uses)}. Rinse first. Keeps 5 days in the fridge.`, minutes: 5, day: quinoa.uses[0].day });
  if (shred) tasks.push({ id: 'shred:chicken', kind: 'shred', title: `Pull and shred ${fmtQty(Math.round(shred.cups * 2) / 2)} cups rotisserie chicken`, detail: `For ${usesText(shred.uses)}. One chicken gives about 3 cups. Keeps 3 days.`, minutes: Math.ceil(shred.cups / 3) * 8, day: shred.uses[0].day });
  for (const g of [...chop.values()].sort((a, b) => a.parts[0].day - b.parts[0].day)) {
    tasks.push({ id: `chop:${g.key}`, kind: 'chop', title: g.name, parts: g.parts, detail: `Keeps ${g.keep} days in a covered container.`, minutes: Math.round(g.minutes), day: g.parts[0].day });
  }
  const order = { cook: 0, ahead: 1, shred: 2, chop: 3, freeze: 4 };
  tasks.sort((a, b) => order[a.kind] - order[b.kind] || a.day - b.day);
  const raw = tasks.reduce((a, t) => a + t.minutes, 0);
  const minutes = tasks.length ? Math.max(10, Math.round(raw / 5) * 5) : 0;
  const rem = [...reminders.values()].sort((a, b) => a.date.localeCompare(b.date)).map((r) => {
    const short = r.items.map((x) => x.text.replace(/^Move the (.+) to the fridge to thaw$/, 'thaw the $1').replace(/^./, (c) => c.toLowerCase()));
    const title = r.items.length === 1 ? r.items[0].text : `For tomorrow: ${short.join('; ')}`;
    return { ...r, title: title.length > 90 ? title.slice(0, 87) + '…' : title };
  });
  return { prepDate: isoDate(prepDate), prepDow: prepDate.getDay(), tasks, reminders: rem, minutes };
}

// ---------------- calendar file (.ics) ----------------
const pad2 = (n) => String(n).padStart(2, '0');
function icsEsc(s) { return String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function icsFold(line) {
  const te = new TextEncoder();
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) {
    const b = te.encode(ch).length;
    if (bytes + b > 74) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
function icsLocal(d, hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h || 0, m || 0);
  return `${x.getFullYear()}${pad2(x.getMonth() + 1)}${pad2(x.getDate())}T${pad2(x.getHours())}${pad2(x.getMinutes())}00`;
}
function icsUTC(d) { return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`; }
function minusMinutes(hhmm, mins) {
  const [h, m] = hhmm.split(':').map(Number);
  let t = h * 60 + m - mins;
  return { dayShift: t < 0 ? -1 : 0, hhmm: `${pad2(Math.floor(((t % 1440) + 1440) % 1440 / 60))}:${pad2(((t % 60) + 60) % 60)}` };
}

// events: [{uid, date (Date), time 'HH:MM', minutes, title, desc, url, alarm (minutes before)}]
export function buildICS(events) {
  const now = icsUTC(new Date());
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sunday Table//Meal Planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) {
    L.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${now}`, `DTSTART:${icsLocal(e.date, e.time)}`, `DURATION:PT${Math.max(5, Math.round(e.minutes || 15))}M`, `SUMMARY:${icsEsc(e.title)}`);
    if (e.desc) L.push(`DESCRIPTION:${icsEsc(e.desc)}`);
    if (e.url) L.push(`URL:${e.url}`);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(e.title)}`, `TRIGGER:${e.alarm ? `-PT${e.alarm}M` : 'PT0M'}`, 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

// Calendar events for a week: the prep session, night-before reminders, and (optionally) when to start dinner.
export function weekEvents(wk, prep, look, prefs, opts) {
  const events = [];
  const start = parseISO(wk.start);
  if (opts.prep && prep.tasks.length) {
    const lines = prep.tasks.map((t) => t.kind === 'chop' ? `- ${t.title}: ${t.parts.map((p) => `${p.text} (${p.when})`).join('; ')}` : `- ${t.title}`);
    events.push({ uid: `${wk.start}-prep@sunday-table`, date: parseISO(prep.prepDate), time: prefs.time || '14:00', minutes: Math.max(15, Math.ceil(prep.minutes / 15) * 15), title: `Meal prep for the week (about ${prep.minutes} min)`, desc: lines.join('\n'), url: opts.appUrl ? `${opts.appUrl}#/prep` : '', alarm: 10 });
  }
  if (opts.remind) {
    for (const r of prep.reminders) {
      events.push({ uid: `${wk.start}-remind-${r.date}@sunday-table`, date: parseISO(r.date), time: prefs.remind || '20:00', minutes: 10, title: r.title, desc: r.items.map((x) => `- ${x.text}. ${x.detail}`).join('\n'), alarm: 0 });
    }
  }
  if (opts.dinners) {
    for (const sl of wk.slots) {
      if (sl.meal !== 'dinner' || !sl.rid || sl.leftover) continue;
      const r = look.recipe(sl.rid);
      if (!r) continue;
      const t = minusMinutes(prefs.dinner || '17:30', r.time || 30);
      events.push({ uid: `${wk.start}-dinner-${sl.day}@sunday-table`, date: addDays(start, sl.day + t.dayShift), time: t.hhmm, minutes: r.time || 30, title: `Start dinner: ${r.name}`, desc: `${r.time} minutes, ${sl.n} servings.${opts.appUrl ? `\nRecipe: ${opts.appUrl}#/recipe/${encodeURIComponent(r.id)}?n=${sl.n}` : ''}`, url: opts.appUrl ? `${opts.appUrl}#/recipe/${encodeURIComponent(r.id)}?n=${sl.n}` : '', alarm: 0 });
    }
  }
  return events;
}

// ---------------- receipts & spending ----------------
// Price per catalog unit from a receipt line: per lb for weighed items, else per pack (Costco: per Costco pack).
export function receiptPrice(line, item, store) {
  const qty = +line.qty > 0 ? +line.qty : 1;
  const total = +line.line_total || null, unit = +line.unit_price || null, lb = +line.weight_lb || null;
  if (item.sold === 'lb' && store !== 'costco') {
    if (unit && lb) return round2(unit);
    if (lb && total) return round2(total / lb);
    return unit ? round2(unit) : null;
  }
  if (total) return round2(total / qty);
  return unit ? round2(unit) : null;
}
export function currentStorePrice(item, store, ctx, state) {
  const p = state.prices?.[item.key] || {};
  if (store === 'costco') return p.costco ?? item.costco?.price ?? null;
  if (store === 'bigy') return p.bigy ?? null;
  return wfmBase(item, ctx, state).regular;
}
export function spentFor(state, weekStart) {
  return round2((state.spend || []).filter((e) => e.week === weekStart).reduce((a, e) => a + (+e.total || 0), 0));
}
