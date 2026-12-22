// Pantry: what's on hand, staples, barcode and photo logging
import * as C from './core.js';
import { S, esc, icon, on, $, toast, sheet, closeSheet, save, commit, timeAgo } from './ui.js';
import { openScanner } from './scanner.js';
import { pantryFromPhoto, hasAI } from './ai.js';

export function renderPantry() {
  const st = S.state, items = st.pantry.items;
  const keys = Object.keys(items).filter((k) => S.ctx.items.get(k));
  const now = Date.now();
  const old = oldKeys();
  const soon = keys.filter((k) => { const it = S.ctx.items.get(k); const age = (now - (items[k].at || now)) / 864e5; return !old.includes(k) && it.shelf <= 10 && age >= it.shelf - 2; });
  let html = `<div class="page-head"><h1>Pantry</h1><div class="kicker">What's on hand comes off the shopping list automatically.</div></div>
    <div class="tool-row">
      <button class="btn" data-act="p-scan">${icon('scan-barcode')} Scan barcode</button>
      <button class="btn" data-act="p-photo">${icon('camera')} Photo</button>
      <button class="btn" data-act="p-add">${icon('plus')} Add item</button>
    </div>`;
  if (soon.length) {
    html += `<div class="banner warn">${icon('circle-alert')}<div><b>Use soon:</b> ${soon.map((k) => esc(S.ctx.items.get(k).name)).join(', ')}. The planner favors recipes that use these.</div></div>`;
  }
  if (old.length) {
    html += `<div class="banner">${icon('info')}<div><b>Probably past ${old.length === 1 ? 'its' : 'their'} best:</b> ${old.map((k) => esc(S.ctx.items.get(k).name)).join(', ')}. Your list doesn't count ${old.length === 1 ? 'it' : 'these'}. If one's still good, tap it and save the amount.
      <div class="row-actions"><button class="btn small" data-act="p-clear-old">${icon('trash-2')} Clear ${old.length === 1 ? 'it' : 'them'} out</button></div></div></div>`;
  }
  if (!keys.length) {
    html += `<div class="empty"><h2>Nothing logged yet</h2><p>Scan or add what you have. Checked-off shopping items land here, and meals you rate or mark cooked take what they used.</p></div>`;
  } else {
    for (const [cat, label] of Object.entries(S.ctx.cats)) {
      const ks = keys.filter((k) => S.ctx.items.get(k).cat === cat).sort((a, b) => S.ctx.items.get(a).no - S.ctx.items.get(b).no);
      if (!ks.length) continue;
      html += `<div class="cat-label">${esc(label)}</div>`;
      for (const k of ks) {
        const it = S.ctx.items.get(k);
        html += `<div class="pantry-row"><span class="no">#${it.no}</span><button class="what" data-act="p-edit" data-key="${k}"><b>${esc(it.name)}</b><br><small class="muted">${esc(C.gramsText(it, items[k].g))}${items[k].at ? `, added ${esc(timeAgo(new Date(items[k].at).toISOString()))}` : ''}</small></button><button class="icon-btn" data-act="p-del" data-key="${k}" aria-label="Remove ${esc(it.name)}">${icon('trash-2')}</button></div>`;
      }
    }
  }
  const staples = [...S.ctx.items.values()].filter((it) => it.staple).sort((a, b) => a.no - b.no);
  html += `<section class="section"><h2>Kitchen staples</h2><p class="hint">Assumed on hand, so they stay off the list. Switch one off when you run out.</p><div class="panel">`;
  for (const it of staples) {
    const have = st.pantry.staples[it.key] !== false;
    html += `<label class="switch"><span class="lbl">#${it.no} ${esc(it.name)}${it.store === 'costco' ? '<small>Restocks at Costco</small>' : ''}</span><input type="checkbox" class="toggle" data-change="staple" data-key="${it.key}" ${have ? 'checked' : ''}></label>`;
  }
  html += `</div></section>`;
  return html;
}

on('staple', (el) => { S.state.pantry.staples[el.dataset.key] = el.checked; save(); });
// Fresh food too old to count on, for the week that's planned (or from today, with no plan)
function oldKeys() {
  const items = S.state.pantry.items;
  return Object.keys(items).filter((k) => S.ctx.items.get(k) && C.pastBest(S.ctx.items.get(k), items[k], S.state.week?.start));
}
on('p-clear-old', () => {
  const ks = oldKeys(), was = Object.fromEntries(ks.map((k) => [k, S.state.pantry.items[k]]));
  for (const k of ks) delete S.state.pantry.items[k];
  commit();
  toast(`Cleared ${ks.length} ${ks.length === 1 ? 'item' : 'items'}.`, { label: 'Undo', fn: () => { Object.assign(S.state.pantry.items, was); commit(); } });
});
on('p-del', (el) => { delete S.state.pantry.items[el.dataset.key]; commit(); });

function amountSheet(it, title, startG, onSave) {
  const step = stepFor(it);
  let v = Math.max(step.size, Math.round((startG ?? step.size) / step.size) * step.size);
  const draw = () => `<span class="stepper"><button type="button" data-act="amt" data-d="-1" aria-label="Less">−</button><span id="amtV" style="min-width:120px">${esc(C.gramsText(it, v))}</span><button type="button" data-act="amt" data-d="1" aria-label="More">+</button></span>`;
  sheet(title, `<p class="sheet-text">#${it.no} ${esc(it.name)}. Sold as ${esc(it.pack?.label || 'each')}.</p>
    <div class="switch"><div class="lbl">How much do you have?</div><div id="amtBox">${draw()}</div></div>
    <div class="row-actions"><button class="btn primary" data-act="amt-save">Save</button></div>`);
  on('amt', (el) => { v = Math.max(step.size, v + Number(el.dataset.d) * step.size); $('#amtBox').innerHTML = draw(); });
  on('amt-save', () => { closeSheet(); onSave(v); });
}
function stepFor(it) {
  if (it.units?.each && it.pack?.unit === 'each') return { size: it.units.each };
  if (it.sold === 'lb') return { size: 453.592 / 4 };
  for (const u of ['can', 'jar', 'pkg', 'bunch', 'head', 'heart']) if (it.pack?.unit === u && it.units?.[u]) return { size: it.units[u] / (u === 'can' || u === 'jar' ? 4 : 1) };
  return { size: (it.pack?.g || 100) / 4 };
}
on('p-edit', (el) => {
  const it = S.ctx.items.get(el.dataset.key);
  amountSheet(it, 'Update amount', S.state.pantry.items[it.key]?.g, (g) => {
    const cur = S.state.pantry.items[it.key];
    // saving the amount of something old says it's still good, so it counts again
    S.state.pantry.items[it.key] = { g, at: cur?.at && !oldKeys().includes(it.key) ? cur.at : Date.now() };
    commit();
  });
});

// add by search
on('p-add', () => {
  const its = [...S.ctx.items.values()].filter((it) => !it.free && !it.staple).sort((a, b) => a.no - b.no);
  sheet('Add to pantry', `<div class="search">${icon('search')}<input type="search" id="paQ" placeholder="Item # or name" aria-label="Find an item"></div>
    <ul class="opt-list" id="paList">${its.map((it) => `<li data-t="${esc(it.name.toLowerCase())} ${it.no}"><button class="opt" data-act="pa-pick" data-key="${it.key}"><span class="no slab muted">#${it.no}</span><span class="grow">${esc(it.name)}</span></button></li>`).join('')}</ul>`, { tall: true });
  $('#paQ').addEventListener('input', (e) => { const q = e.target.value.toLowerCase().trim(); document.querySelectorAll('#paList li').forEach((li) => { li.hidden = q && !li.dataset.t.includes(q); }); });
});
on('pa-pick', (el) => {
  const it = S.ctx.items.get(el.dataset.key);
  amountSheet(it, 'Add to pantry', it.pack?.g, (g) => { const cur = S.state.pantry.items[it.key]?.g || 0; S.state.pantry.items[it.key] = { g: cur + g, at: Date.now() }; commit(); toast(`${it.name} added.`); });
});

// barcode
on('p-scan', () => {
  openScanner(async (code) => {
    sheet('Looking it up', `<div class="center"><span class="spinner"></span> Checking barcode ${esc(code)}…</div>`);
    let product = null;
    try {
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,brands,quantity,categories`);
      const j = await r.json();
      if (j.status === 1) product = j.product;
    } catch (e) { /* offline or not found */ }
    const name = product ? `${product.brands ? product.brands.split(',')[0] + ' ' : ''}${product.product_name || ''}`.trim() : '';
    const guess = name ? C.findItemByName(name, S.ctx) || bestWordMatch(name) : null;
    pickMatch(name || `Barcode ${code}`, guess, product?.quantity);
  });
});
function bestWordMatch(name) {
  const words = name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
  let best = null, bs = 0;
  for (const it of S.ctx.items.values()) {
    if (it.free) continue;
    const nm = it.name.toLowerCase();
    const s = words.filter((w) => nm.includes(C.singular(w))).length;
    if (s > bs) { bs = s; best = it; }
  }
  return bs ? best : null;
}
function pickMatch(found, guess, qty) {
  const its = [...S.ctx.items.values()].filter((it) => !it.free).sort((a, b) => a.no - b.no);
  sheet('Add scanned item', `<p><b>${esc(found)}</b>${qty ? ` <span class="muted">(${esc(qty)})</span>` : ''}</p>
    <label class="field"><span>Which pantry item is this?</span><select id="pmSel">${its.map((it) => `<option value="${it.key}" ${guess && guess.key === it.key ? 'selected' : ''}>#${it.no} ${esc(it.name)}</option>`).join('')}</select></label>
    <div class="row-actions"><button class="btn primary" data-act="pm-ok">Continue</button></div>`);
  on('pm-ok', () => { const it = S.ctx.items.get($('#pmSel').value); closeSheet(); if (it.staple) { S.state.pantry.staples[it.key] = true; commit(); toast(`${it.name} marked as stocked.`); return; } amountSheet(it, 'Add to pantry', it.pack?.g, (g) => { const cur = S.state.pantry.items[it.key]?.g || 0; S.state.pantry.items[it.key] = { g: cur + g, at: Date.now() }; commit(); toast(`${it.name} added.`); }); });
}

// photo via Claude
on('p-photo', () => {
  if (!hasAI()) {
    sheet('Log by photo', `<p>Photo logging uses Claude to recognize what's on a shelf or counter. Add your Anthropic API key under Settings to turn it on; it costs a few cents per photo and the key stays on this phone.</p>
      <p class="sheet-text">Until then, barcode scanning and Add item work without it.</p>
      <div class="row-actions"><button class="btn" data-act="sheet-close">OK</button><button class="btn primary" data-act="go-ai">Open Settings</button></div>`);
    return;
  }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment';
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    sheet('Reading your photo', `<div class="center"><span class="spinner"></span> Looking for groceries…</div>`, { focus: false });
    try {
      const found = await pantryFromPhoto(file, S.ctx);
      if (!found.length) { closeSheet(); toast("Didn't spot any items I could match. Try a closer photo."); return; }
      sheet('Add these to the pantry?', `<p class="sheet-text">Uncheck anything that's wrong. Amounts are estimates; adjust later by tapping an item.</p>
        <ul class="opt-list">${found.map((f, i) => { const it = S.ctx.items.get(f.key); return `<li><label class="switch"><span class="lbl">#${it.no} ${esc(it.name)}<small>${esc(f.seen || '')}${f.g ? `, about ${esc(C.gramsText(it, f.g))}` : ''}</small></span><input type="checkbox" class="toggle" data-i="${i}" checked></label></li>`; }).join('')}</ul>
        <div class="row-actions"><button class="btn primary" data-act="photo-ok">Add checked items</button></div>`, { focus: false });
      on('photo-ok', () => {
        document.querySelectorAll('#sheet input[data-i]').forEach((cb) => {
          if (!cb.checked) return;
          const f = found[+cb.dataset.i];
          const it = S.ctx.items.get(f.key);
          if (it.staple) { S.state.pantry.staples[it.key] = true; return; }
          const cur = S.state.pantry.items[f.key]?.g || 0;
          S.state.pantry.items[f.key] = { g: cur + (f.g || it.pack?.g || 100), at: Date.now() };
        });
        closeSheet(); commit(); toast('Pantry updated from your photo.');
      });
    } catch (e) { closeSheet(); toast(e.message); }
  };
  inp.click();
});
on('go-ai', () => { closeSheet(); location.hash = '#/settings'; setTimeout(() => document.getElementById('set-ai')?.scrollIntoView(), 80); });
