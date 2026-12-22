// Recipe import: web pages (schema.org JSON-LD), PDF, Word, text and JSON recipe packs.
import * as C from './core.js';
import { S, esc, icon, on, $, toast, sheet, closeSheet, commit } from './ui.js';
import { hasAI, structureRecipes } from './ai.js';

export function openImport() {
  sheet('Import recipes', `<p class="sheet-text">Choose a recipe file. Saved web pages usually import exactly, even offline.
    ${hasAI() ? 'PDF and Word cookbooks are read by Claude, which can pull out many recipes at once.' : 'PDF and Word files are read with a simple parser you can review; adding a Claude key in Settings handles whole cookbooks.'}</p>
    <label class="btn primary block" style="position:relative">${icon('upload')} Choose a file<input type="file" id="impFile" accept=".html,.htm,.pdf,.docx,.txt,.md,.json,text/html,application/pdf,application/json,text/plain" style="position:absolute;inset:0;opacity:0;cursor:pointer"></label>
    <label class="field"><span>Or paste a recipe</span><textarea id="impText" placeholder="Title, ingredients and steps"></textarea></label>
    <div class="row-actions"><button class="btn" data-act="imp-paste">Read pasted text</button></div>
    <p class="hint">Imported recipes stay on this phone and in your backups. They're never published to the public repo except inside the encrypted family week.</p>`);
  $('#impFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importFile(f); });
}
on('imp-paste', () => { const t = $('#impText').value.trim(); if (t) fromText(t, 'Pasted recipe'); });

async function importFile(file) {
  const name = file.name;
  const ext = name.split('.').pop().toLowerCase();
  sheet('Reading', `<div class="center"><span class="spinner"></span> Reading ${esc(name)}…</div>`, { focus: false });
  try {
    if (ext === 'json') return fromPack(JSON.parse(await file.text()), name);
    if (ext === 'html' || ext === 'htm') {
      const html = await file.text();
      const found = fromJsonLd(html, name);
      if (found.length) return review(found, name);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('script,style,nav,footer,header').forEach((n) => n.remove());
      return fromText(doc.body.innerText || doc.body.textContent || '', name);
    }
    if (ext === 'pdf') return fromText(await pdfText(file), name);
    if (ext === 'docx') return fromText(await docxText(file), name);
    return fromText(await file.text(), name);
  } catch (e) {
    console.error(e);
    closeSheet();
    toast(`Couldn't read ${name}: ${e.message}`);
  }
}

async function pdfText(file) {
  const pdfjs = await import('../vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    let lastY = null, line = '', out = [];
    for (const it of tc.items) {
      const y = Math.round(it.transform[5]);
      if (lastY !== null && Math.abs(y - lastY) > 2) { out.push(line); line = ''; }
      line += it.str + (it.hasEOL ? '' : '');
      lastY = y;
    }
    if (line) out.push(line);
    pages.push(out.join('\n'));
  }
  return pages.join('\n\n');
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('library failed to load')); document.head.appendChild(s); });
}
async function docxText(file) {
  if (!window.mammoth) await loadScript('vendor/mammoth.min.js');
  const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return r.value;
}

// ---------- schema.org ----------
function isoMin(d) { const m = String(d || '').match(/P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?/i); return m ? (+(m[1] || 0)) * 60 + (+(m[2] || 0)) : null; }
function textOf(x) { if (!x) return ''; if (typeof x === 'string') return x; if (Array.isArray(x)) return x.map(textOf).join(' '); return x.text || x.name || ''; }
function fromJsonLd(html, source) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = [];
  const visit = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(visit); return; }
    const t = o['@type'];
    if (t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'))) out.push(o);
    if (o['@graph']) visit(o['@graph']);
  };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { visit(JSON.parse(s.textContent)); } catch (e) { /* bad block */ } });
  return out.map((o) => {
    const steps = [];
    const walk = (x) => { if (!x) return; if (typeof x === 'string') steps.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x.itemListElement) walk(x.itemListElement); else if (x.text) steps.push(x.text); };
    walk(o.recipeInstructions);
    const yieldN = parseInt(textOf(o.recipeYield), 10);
    return draft({
      name: textOf(o.name), desc: textOf(o.description).slice(0, 200),
      time: isoMin(o.totalTime) || ((isoMin(o.prepTime) || 0) + (isoMin(o.cookTime) || 0)) || 30,
      serves: yieldN > 0 && yieldN < 25 ? yieldN : 4, cuisine: textOf(o.recipeCuisine),
      lines: (o.recipeIngredient || []).map(textOf), steps: steps.map((s) => s.replace(/<[^>]+>/g, '').trim()).filter(Boolean), source,
    });
  });
}

// ---------- plain text heuristic ----------
const UNIT_MAP = [
  [/^(cups?|c\.)$/i, 'cup'], [/^(tablespoons?|tbsps?|tbs|tbl|T)$/, 'tbsp'], [/^(teaspoons?|tsps?|t)$/, 'tsp'], [/^(pounds?|lbs?)$/i, 'lb'],
  [/^(ounces?|oz)$/i, 'oz'], [/^(grams?|g)$/i, 'g'], [/^(kilograms?|kg)$/i, 'kg'], [/^cloves?$/i, 'clove'], [/^cans?$/i, 'can'],
  [/^bunch(es)?$/i, 'bunch'], [/^heads?$/i, 'head'], [/^slices?$/i, 'slice'], [/^(packages?|pkgs?|packs?)$/i, 'pkg'],
  [/^stalks?$/i, 'stalk'], [/^jars?$/i, 'jar'], [/^pinch(es)?$/i, 'pinch'], [/^(ml|milliliters?)$/i, 'ml'],
];
const VULGAR = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
export function parseIngLine(line) {
  let s = line.replace(/^[\s•*\-–]+/, '').replace(/[½¼¾⅓⅔⅛]/g, (m) => ` ${VULGAR[m]} `).replace(/\s+/g, ' ').trim();
  let q = null, u = 'each';
  const m = s.match(/^(\d+(?:\.\d+)?(?:\s+\d+(?:\.\d+)?)?(?:\s*\/\s*\d+)?|\d+\s*-\s*\d+)\s*(.*)$/);
  if (m) {
    const qs = m[1];
    if (/-/.test(qs)) q = +qs.split('-')[1];
    else if (qs.includes('/')) { const parts = qs.split(/\s+/); q = parts.reduce((a, p) => a + (p.includes('/') ? (+p.split('/')[0]) / (+p.split('/')[1]) : +p), 0); }
    else q = qs.split(/\s+/).reduce((a, p) => a + (+p), 0);
    s = m[2];
  }
  const words = s.split(' ');
  const first = (words[0] || '').replace(/[.,]$/, '');
  for (const [re, unit] of UNIT_MAP) if (re.test(first)) { u = unit; words.shift(); break; }
  if (/^\(.*\)$/.test(words[0] || '')) words.shift();
  if ((words[0] || '').toLowerCase() === 'of') words.shift();
  let name = words.join(' ');
  let note = '';
  const ci = name.indexOf(',');
  if (ci > 0) { note = name.slice(ci + 1).trim(); name = name.slice(0, ci).trim(); }
  name = name.replace(/\([^)]*\)/g, '').replace(/\b(chopped|minced|diced|sliced|fresh|large|medium|small|finely|thinly|divided|optional)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  return { q: q ?? 1, u, name, note, opt: /optional|for serving|garnish/i.test(line) };
}

function fromText(text, source) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const ingIdx = lines.findIndex((l) => /^ingredients\b/i.test(l));
  if (hasAI() && (ingIdx === -1 || text.length > 6000 || (text.match(/^ingredients\b/gim) || []).length > 1)) return viaAI(text, source);
  if (ingIdx === -1) { closeSheet(); toast(hasAI() ? 'No recipe found in that file.' : "Couldn't find an Ingredients section. Paste one recipe, or add a Claude key for whole cookbooks."); return; }
  const stepIdx = lines.findIndex((l, i) => i > ingIdx && /^(instructions|directions|method|steps|preparation)\b/i.test(l));
  const meta = /^(serves|yield|makes|prep|cook|total|ready|time)\b|\d+\s*(min|minutes|servings|hours?)\b/i;
  const cands = lines.slice(0, ingIdx).filter((l) => l && !meta.test(l));
  const title = [...cands].reverse().find((l) => l.length <= 70) || cands[0] || 'Imported recipe';
  const ingLines = lines.slice(ingIdx + 1, stepIdx === -1 ? undefined : stepIdx).filter((l) => l && /[a-z]/i.test(l));
  const stepLines = stepIdx === -1 ? [] : lines.slice(stepIdx + 1).filter(Boolean);
  const steps = [];
  for (const l of stepLines) { const t = l.replace(/^(step\s*)?\d+[.)]\s*/i, ''); if (/^\d+[.)]/.test(l) || !steps.length || /^step/i.test(l)) steps.push(t); else steps[steps.length - 1] += ' ' + t; }
  const head = lines.slice(0, ingIdx).join(' ');
  const tm = head.match(/(\d+)\s*(?:min|minutes)/i);
  const sv = head.match(/serves\s*(\d+)|(\d+)\s*servings/i);
  review([draft({ name: title, time: tm ? +tm[1] : 30, serves: sv ? +(sv[1] || sv[2]) : 4, lines: ingLines, steps, source })], source);
}

async function viaAI(text, source) {
  try {
    const raw = await structureRecipes(text, source, (i, n) => { const b = document.querySelector('#sheet .center'); if (b) b.innerHTML = `<span class="spinner"></span> Claude is reading part ${i} of ${n}…`; });
    if (!raw.length) { closeSheet(); toast('Claude found no complete recipes in that file.'); return; }
    review(raw.map((r) => fromAIRecipe(r, source)), source);
  } catch (e) { closeSheet(); toast(e.message); }
}

export function fromAIRecipe(r, source) {
  const ing = (r.ing || []).map((i) => {
    if (String(i.k).startsWith('new:') || !S.ctx.items.get(i.k)) return { name: String(i.k).replace(/^new:/, ''), q: +i.q || 1, u: i.u || 'each', note: i.note || '', opt: !!i.opt, k: null };
    return { k: i.k, q: +i.q || 1, u: i.u || 'each', note: i.note || '', opt: !!i.opt };
  });
  return {
    name: r.name || 'Imported recipe', desc: r.desc || '', meal: ['dinner', 'lunch', 'both'].includes(r.meal) ? r.meal : 'dinner', time: +r.time || 30, active: +r.active || +r.time || 30,
    serves: +r.serves || 4, equip: r.equip || [], method: r.method || [], season: r.season?.length ? r.season : ['all'], cuisine: r.cuisine || '', protein: r.protein || 'vegetarian',
    spice: +r.spice || 0, kid: +r.kid || 2, leftovers: !!r.leftovers, toddler: r.toddler || '', ing, steps: r.steps || [], source,
  };
}

function guessProtein(text) {
  const t = text.toLowerCase();
  for (const [p, re] of [['shrimp', /shrimp/], ['fish', /salmon|cod|tuna|fish|halibut|tilapia/], ['chicken', /chicken/], ['turkey', /turkey/], ['lamb', /\blamb\b/], ['beef', /beef|steak/], ['pork', /pork|bacon|sausage|ham/], ['tofu', /tofu/], ['eggs', /\beggs?\b/]]) if (re.test(t)) return p;
  return 'vegetarian';
}
function draft({ name, desc = '', time = 30, serves = 4, cuisine = '', lines = [], steps = [], source }) {
  const ing = lines.map((l) => { const p = parseIngLine(l); const it = C.findItemByName(p.name, S.ctx); return { ...p, k: it ? it.key : null, raw: l }; });
  return { name: name.trim() || 'Imported recipe', desc, meal: /salad|sandwich|wrap|soup/i.test(name) ? 'both' : 'dinner', time, active: time, serves, equip: [], method: [], season: ['all'], cuisine, protein: guessProtein(name + ' ' + lines.join(' ')), spice: 0, kid: 2, leftovers: false, toddler: '', ing, steps, source };
}

function fromPack(pack, source) {
  const arr = Array.isArray(pack) ? pack : pack.recipes || [];
  if (!arr.length) { closeSheet(); toast('That file has no recipes.'); return; }
  review(arr.map((r) => (r.ing && r.ing[0] && 'k' in r.ing[0] && !('name' in r.ing[0]) ? fromAIRecipe(r, source) : fromAIRecipe(r, source))), source);
}

// ---------- review & save ----------
let pending = [];
function review(recipes, source) {
  pending = recipes;
  const items = [...S.ctx.items.values()].filter((it) => !it.free).sort((a, b) => a.no - b.no);
  const opts = (sel) => `<option value="">New item (no price or nutrition yet)</option>${items.map((it) => `<option value="${it.key}" ${sel === it.key ? 'selected' : ''}>#${it.no} ${esc(it.name)}</option>`).join('')}`;
  let html = `<p class="sheet-text">${recipes.length === 1 ? 'Check the recipe' : `Found ${recipes.length} recipes`} from ${esc(source)}. Match each ingredient to a list item so prices and nutrition work.</p>`;
  recipes.forEach((r, ri) => {
    html += `<details class="fold" ${recipes.length === 1 ? 'open' : ''}><summary>${esc(r.name)} <span class="muted small">(${r.ing.length} ingredients, ${r.steps.length} steps)</span></summary>
      <label class="switch"><span class="lbl">Include</span><input type="checkbox" class="toggle" data-ri="${ri}" data-f="keep" checked></label>
      <label class="field"><span>Name</span><input type="text" data-ri="${ri}" data-f="name" value="${esc(r.name)}"></label>
      <div class="chips"><label class="small">Minutes <input type="number" style="width:84px;min-height:38px" data-ri="${ri}" data-f="time" value="${r.time}"></label><label class="small">Serves <input type="number" style="width:70px;min-height:38px" data-ri="${ri}" data-f="serves" value="${r.serves}"></label>
      <label class="small">Meal <select style="width:auto;min-height:38px" data-ri="${ri}" data-f="meal">${['dinner', 'lunch', 'both'].map((m) => `<option ${r.meal === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>
      <ul class="ing-list" style="margin-top:8px">${r.ing.map((g, gi) => `<li style="grid-template-columns:1fr"><div class="small"><b>${esc(g.raw || `${C.fmtQty(g.q)} ${g.u === 'each' ? '' : g.u} ${g.name || S.ctx.items.get(g.k)?.name || ''}`)}</b></div><select data-ri="${ri}" data-gi="${gi}" style="min-height:38px">${opts(g.k)}</select></li>`).join('')}</ul>
      ${r.time > S.state.settings.maxTime ? `<p class="hint">Takes ${r.time} minutes, longer than your ${S.state.settings.maxTime}-minute limit, so the planner won't pick it until you raise the limit.</p>` : ''}
    </details>`;
  });
  html += `<div class="row-actions"><button class="btn primary" data-act="imp-save">Save recipes</button></div>`;
  sheet('Review import', html, { tall: true, focus: false });
}

on('imp-save', () => {
  const st = S.state;
  const vals = {};
  document.querySelectorAll('#sheet [data-ri]').forEach((el) => {
    const ri = +el.dataset.ri;
    (vals[ri] ||= { ing: {} });
    if (el.dataset.gi != null) vals[ri].ing[+el.dataset.gi] = el.value;
    else vals[ri][el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value;
  });
  let n = 0;
  pending.forEach((r, ri) => {
    const v = vals[ri] || {};
    if (v.keep === false) return;
    const r2 = { ...r, ing: r.ing.map((g, gi) => ({ ...g, k: v.ing[gi] ?? g.k })), name: v.name || r.name, time: +v.time || r.time, serves: +v.serves || r.serves, meal: v.meal || r.meal };
    st.imported.push(finalizeRecipe(r2));
    n++;
  });
  closeSheet();
  commit({ reindex: true });
  toast(`Saved ${n} recipe${n === 1 ? '' : 's'}.`);
});

export function finalizeRecipe(r) {
  const ing = r.ing.map((g) => {
    let k = g.k;
    if (!k || !S.ctx.items.get(k)) k = customItem(g.name || g.raw || 'ingredient', g.u);
    const it = S.ctx.items.get(k);
    const gpu = it ? C.unitGrams(it, g.u) : null;
    return { k, q: g.q, u: gpu ? g.u : (it?.units?.each ? 'each' : g.u), g: gpu ? Math.round(g.q * gpu * 10) / 10 : null, note: g.note || '', opt: !!g.opt };
  });
  const rec = { ...r, ing, id: `imp-${slug(r.name)}-${Math.random().toString(36).slice(2, 6)}`, active: r.active || r.time, src: 'import' };
  delete rec.lines;
  const nut = C.recipeNutrition(rec, S.ctx.items);
  rec.nut = nut.per; rec.nutPartial = nut.partial;
  return rec;
}
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'recipe'; }
function customItem(name, unit) {
  const st = S.state;
  const key = 'x_' + slug(name).replace(/-/g, '_');
  if (S.ctx.items.get(key)) return key;
  const used = new Set([...S.ctx.items.values()].map((i) => Number(i.no)));
  let no = 1001; while (used.has(no)) no++;
  const it = { key, no, name: name.charAt(0).toUpperCase() + name.slice(1), cat: 'pantry', units: {}, pack: { amt: 1, unit: 'each', label: 'each', g: 100 }, sold: 'pack', staple: false, store: 'wfm', shelf: 30, free: false, kw: [], kwx: [], n100: null, wfm: { price: null, est: true, asin: null }, costco: null, q: name };
  st.catalogExtra.push(it);
  S.ctx.items.set(key, it);
  S.ctx.byNo.set(no, it);
  return key;
}
