// Family sharing: the locked week is encrypted with the family passcode and stored in the GitHub repo.
import * as C from './core.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const FAM_KEY = 'sundaytable.family';
const CHECK_KEY = 'sundaytable.vchecks';

function b64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(str) { const s = atob(str); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }

async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 210000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptJSON(obj, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  return { v: 1, alg: 'PBKDF2-SHA256-210000/AES-GCM-256', salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}
export async function decryptJSON(doc, pass) {
  try {
    const key = await deriveKey(pass, unb64(doc.salt));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(doc.iv) }, key, unb64(doc.ct));
    return JSON.parse(dec.decode(pt));
  } catch (e) {
    throw new Error("That passcode doesn't unlock the shared week. Check it with the planner.");
  }
}

export function buildFamilyPayload(state, ctx, list) {
  const wk = state.week;
  const slots = wk.slots.map((sl) => {
    const rid = C.effRid(sl, wk.slots);
    return { id: sl.id, day: sl.day, meal: sl.meal, rid: rid || null, leftover: !!sl.leftoverOf, servings: sl.leftoverOf ? sl.servings : sl.servings + (sl.extra || 0), name: rid ? ctx.recipes.get(rid)?.name : null };
  });
  const recipes = {}, items = {};
  for (const s of slots) {
    if (!s.rid || recipes[s.rid]) continue;
    const r = ctx.recipes.get(s.rid);
    if (!r) continue;
    recipes[s.rid] = r;
    for (const ing of r.ing) { const it = ctx.items.get(ing.k); if (it && String(it.key).startsWith('x_')) items[it.key] = it; }
  }
  const lines = list.lines.filter((l) => !l.covered).map((l) => ({
    no: l.it.no, name: l.it.name, store: l.store, cost: l.cost != null ? Math.round(l.cost * 100) / 100 : null, est: !!(l.est || l.proxy),
    qty: C.buyText(l),
  }));
  return { v: 1, publishedAt: new Date().toISOString(), week: { start: wk.start, status: wk.status, slots }, recipes, items, list: lines };
}

function ghHeaders(token) {
  const h = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}
function ghError(status, what) {
  if (status === 401) return new Error('GitHub rejected the key. Make a new fine-grained token and paste it in Settings.');
  if (status === 403) return new Error(`GitHub refused to ${what}. The key needs Contents read and write on the sunday-table repo, or the hourly limit was hit.`);
  if (status === 404) return new Error('GitHub could not find the sunday-table repo or file.');
  if (status === 409) return new Error('The shared file changed at the same moment. Try again.');
  return new Error(`GitHub returned an error (${status}).`);
}

export async function publishFamily(sync, payload) {
  const doc = await encryptJSON(payload, sync.passcode);
  const url = `https://api.github.com/repos/${sync.repo}/contents/${sync.path}`;
  let sha;
  const g = await fetch(url, { headers: ghHeaders(sync.token), cache: 'no-store' });
  if (g.ok) sha = (await g.json()).sha;
  else if (g.status !== 404) throw ghError(g.status, 'read the shared file');
  const body = { message: `Share week of ${payload.week.start}`, content: b64(enc.encode(JSON.stringify(doc))) };
  if (sha) body.sha = sha;
  const r = await fetch(url, { method: 'PUT', headers: { ...ghHeaders(sync.token), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw ghError(r.status, 'save the shared file');
  return true;
}

export async function fetchFamily(sync) {
  let doc = null;
  const api = `https://api.github.com/repos/${sync.repo}/contents/${sync.path}`;
  try {
    const r = await fetch(api, { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
    if (r.status === 404) return null;
    if (r.ok) doc = await r.json();
  } catch (e) { /* fall back below */ }
  if (!doc) {
    const r = await fetch(`data/family.enc?t=${Date.now()}`, { cache: 'no-store' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error("Couldn't reach the shared week. Check the connection.");
    doc = await r.json();
  }
  const fam = await decryptJSON(doc, sync.passcode);
  try { localStorage.setItem(FAM_KEY, JSON.stringify(fam)); } catch (e) { /* storage full: still show it */ }
  return fam;
}
export function loadCachedFamily() { try { return JSON.parse(localStorage.getItem(FAM_KEY) || 'null'); } catch (e) { return null; } }
export function viewerChecks() { try { return JSON.parse(localStorage.getItem(CHECK_KEY) || '{}'); } catch (e) { return {}; } }
export function setViewerCheck(id, on) {
  const c = viewerChecks();
  if (on) c[id] = true; else delete c[id];
  try { localStorage.setItem(CHECK_KEY, JSON.stringify(c)); } catch (e) { /* ignore */ }
}
