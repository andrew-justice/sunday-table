// Optional Claude features, called straight from the phone with the user's own Anthropic API key.
import * as C from './core.js';
import { S } from './ui.js';

export function hasAI() { return !!S.state?.ai?.key; }

async function call(content, { system, maxTokens = 2000 } = {}) {
  const { key, model } = S.state.ai;
  if (!key) throw new Error('Add your Anthropic API key in Settings first.');
  let r;
  try {
    r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json' },
      body: JSON.stringify({ model: model || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages: [{ role: 'user', content }] }),
    });
  } catch (e) { throw new Error("Couldn't reach Claude. Check the connection."); }
  if (!r.ok) {
    let msg = '';
    try { msg = (await r.json()).error?.message || ''; } catch (e) { /* ignore */ }
    if (r.status === 401) throw new Error('Anthropic rejected the API key. Check it in Settings.');
    if (r.status === 404) throw new Error(`The model "${model}" isn't available on your account. Change it in Settings.`);
    if (r.status === 429) throw new Error('Claude is busy or the account hit its limit. Try again in a minute.');
    throw new Error(`Claude returned an error (${r.status})${msg ? ': ' + msg : ''}.`);
  }
  const j = await r.json();
  return { text: (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'), model: j.model };
}

export async function testAI() { const r = await call('Reply with the single word OK.', { maxTokens: 10 }); return r.model; }

function extractJSON(text) {
  const t = text.replace(/```(?:json)?/g, '');
  const a = t.indexOf('['), o = t.indexOf('{');
  const start = a === -1 ? o : o === -1 ? a : Math.min(a, o);
  if (start === -1) throw new Error("Claude's answer didn't include any data.");
  const close = t[start] === '[' ? ']' : '}';
  const end = t.lastIndexOf(close);
  return JSON.parse(t.slice(start, end + 1));
}

function catalogLines() {
  return [...S.ctx.items.values()].filter((it) => !it.free).map((it) => `${it.key}|${it.name}`).join('\n');
}

// ---------- pantry photo ----------
async function shrink(file, max = 1280) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}
export async function pantryFromPhoto(file) {
  const data = await shrink(file);
  const prompt = `This photo shows groceries in a home pantry, fridge or counter. Identify the food items you can see and match each to the closest key from this catalog (format key|name):
${catalogLines()}

Reply with only a JSON array, one object per distinct item: {"key": catalog key, "seen": what you see in a few words, "grams": your estimate of the amount in grams}. Skip anything that doesn't match a catalog key. Never invent keys.`;
  const { text } = await call([{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: prompt }], { maxTokens: 1500 });
  const arr = extractJSON(text);
  const seen = new Set();
  return (Array.isArray(arr) ? arr : []).filter((x) => x && S.ctx.items.get(x.key) && !seen.has(x.key) && seen.add(x.key)).map((x) => ({ key: x.key, seen: String(x.seen || '').slice(0, 60), g: Math.max(0, +x.grams || 0) || null }));
}

// ---------- receipts ----------
export async function readReceipt(files) {
  const imgs = [];
  for (const f of [...files].slice(0, 4)) imgs.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await shrink(f, 1568) } });
  const prompt = `${imgs.length > 1 ? `These ${imgs.length} photos show one grocery receipt, top to bottom` : 'This photo shows a grocery receipt'} from Whole Foods, Big Y or Costco. Receipts abbreviate product names (for example "ORG BABY SPIN 5OZ" or "KS CHKN BROTH").

Match each purchased item to the closest key from this catalog (format key|name), or null when nothing in the catalog fits (household goods, snacks you can't match, and so on):
${catalogLines()}

Reply with only this JSON object:
{"store": "wfm" | "bigy" | "costco" | "other", "date": "YYYY-MM-DD" or null, "subtotal": number or null, "tax": number or null, "total": number (amount charged),
 "lines": [{"text": item text as printed, "key": catalog key or null, "qty": units bought (1 if not shown), "weight_lb": pounds for items sold by weight or null, "unit_price": price per unit or per lb as printed, or null, "line_total": amount charged for this line after any discount printed right under it}]}

Fold discount lines (coupons, Prime deals, member savings) into the item they apply to. Skip bag fees, bottle deposits, tax, totals and payment lines. Never invent keys.`;
  const { text } = await call([...imgs, { type: 'text', text: prompt }], { maxTokens: 6000 });
  const o = extractJSON(text);
  if (!o || Array.isArray(o) || !Array.isArray(o.lines)) throw new Error("Couldn't read that receipt. Try a sharper photo in good light.");
  const num = (v) => (v == null || v === '' || isNaN(+v) ? null : +v);
  return {
    store: ['wfm', 'bigy', 'costco'].includes(o.store) ? o.store : 'other',
    date: /^\d{4}-\d{2}-\d{2}$/.test(o.date || '') ? o.date : null,
    subtotal: num(o.subtotal), tax: num(o.tax), total: num(o.total),
    lines: o.lines.filter((l) => l && l.text).slice(0, 120).map((l) => ({
      text: String(l.text).slice(0, 60), key: S.ctx.items.get(l.key) ? l.key : null,
      qty: num(l.qty) || 1, weight_lb: num(l.weight_lb), unit_price: num(l.unit_price), line_total: num(l.line_total),
    })),
  };
}

// ---------- recipe structuring ----------
const SCHEMA = `Each recipe is a JSON object:
{"name": string, "desc": one sentence, "meal": "dinner"|"lunch"|"both", "time": total minutes (number), "active": hands-on minutes,
 "serves": number, "equip": subset of ["oven","stovetop","grill","air-fryer","broiler","microwave","blender"],
 "method": subset of ["sheet-pan","stir-fry","grill","one-pot","skillet","soup","no-cook","bake","air-fry","pasta","tacos","bowl","salad","sandwich"],
 "season": subset of ["all","winter","spring","summer","fall"], "cuisine": string, "protein": "chicken"|"beef"|"pork"|"turkey"|"fish"|"shrimp"|"vegetarian"|"eggs"|"tofu",
 "spice": 0|1|2, "kid": 1|2|3 (how toddler-friendly), "leftovers": boolean, "toddler": one practical sentence on adapting it for a 2-year-old,
 "ing": [{"k": catalog key or "new:short ingredient name", "q": number, "u": one of ["each","lb","oz","g","cup","tbsp","tsp","clove","can","bunch","head","slice","pkg","stalk","jar","leaf","heart","pinch"], "note": prep note, "opt": boolean}],
 "steps": [string, ...] }`;

export async function structureRecipes(text, sourceName, onProgress) {
  const chunks = [];
  let cur = '';
  for (const para of text.split(/\n{2,}/)) {
    if ((cur + para).length > 12000 && cur) { chunks.push(cur); cur = ''; }
    cur += para + '\n\n';
  }
  if (cur.trim()) chunks.push(cur);
  const out = [];
  for (let i = 0; i < chunks.length; i++) {
    onProgress?.(i + 1, chunks.length);
    const prompt = `Below is text from "${sourceName}", which may contain one or more recipes. Convert every complete recipe into JSON for a meal-planning app. Keep the instructions faithful to the original, as separate steps. Match ingredients to this catalog (format key|name) whenever it's the same ingredient, otherwise use "new:<name>":
${catalogLines()}

${SCHEMA}

Reply with only a JSON array of recipes (an empty array if there are no complete recipes).

TEXT:
${chunks[i]}`;
    const { text: ans } = await call(prompt, { maxTokens: 8000 });
    const arr = extractJSON(ans);
    if (Array.isArray(arr)) out.push(...arr);
  }
  return out;
}

export async function freshIdea(meal, constraints) {
  const prompt = `Invent one new ${meal} recipe for a family of two adults and a reasonable 2-year-old. Constraints: ${constraints}.
Use ingredients from this catalog where possible (format key|name), preferring the ones on sale:
${catalogLines()}

${SCHEMA}

Reply with only a JSON array containing that one recipe. Write clear, detailed steps with temperatures and doneness cues.`;
  const { text } = await call(prompt, { maxTokens: 3000 });
  const arr = extractJSON(text);
  return Array.isArray(arr) ? arr : [arr];
}
