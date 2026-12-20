// Receipts and spending: read a receipt photo with Claude, update store prices, track what the week cost
import * as C from './core.js';
import { S, esc, icon, on, toast, sheet, closeSheet, save, commit, plural } from './ui.js';
import { hasAI, readReceipt } from './ai.js';
import { go } from './app.js';

const STORE_NAME = { wfm: 'Whole Foods', bigy: 'Big Y', costco: 'Costco', other: 'Other' };
let draft = null; // receipt being reviewed

function weekKey() { return S.state.week?.start || C.isoDate(C.weekStartFor(new Date(), S.state.settings.weekStart)); }

// Spending panel on the shopping list
export function spendingHtml(listTotal) {
  const w = weekKey();
  const entries = (S.state.spend || []).filter((e) => e.week === w);
  const spent = C.spentFor(S.state, w);
  const planned = S.state.week?.plannedCost ?? listTotal;
  let html = `<section class="spend" aria-label="Spending this week"><div class="spend-head"><h2>${icon('wallet')} Spending</h2>`;
  html += spent ? `<span class="num"><b>${C.money(spent)}</b> spent${planned ? ` of ${C.money(planned)} planned` : ''}</span>` : `<span class="muted small">Nothing logged this week</span>`;
  html += `</div>`;
  if (entries.length) {
    html += `<ul class="spend-list">${entries.map((e) => `<li><span>${esc(STORE_NAME[e.store] || 'Store')}<small>${esc(C.fmtDay(C.parseISO(e.date)))}${e.src === 'receipt' ? `, ${plural(e.n || 0, 'item', 'items')} read` : ''}</small></span><b class="num">${C.money(e.total)}</b><button class="icon-btn" data-act="spend-del" data-id="${esc(e.id)}" aria-label="Remove this ${esc(STORE_NAME[e.store] || '')} entry">${icon('trash-2')}</button></li>`).join('')}</ul>`;
  }
  html += `<div class="row-actions" style="margin-top:10px"><button class="btn small primary" data-act="receipt-scan">${icon('receipt')} Scan a receipt</button><button class="btn small" data-act="spend-log">${icon('pencil')} Log a total</button><button class="btn small" data-act="spend-history">${icon('history')} History</button></div></section>`;
  return html;
}

// ---------- scan ----------
on('receipt-scan', () => {
  if (!hasAI()) {
    sheet('Scan a receipt', `<p class="sheet-text">Reading receipts uses Claude with your own API key (Settings, Claude). It reads each line, matches it to your items and updates Big Y and Costco prices.</p>
      <p class="sheet-text">Without a key you can still log what you spent.</p>
      <div class="row-actions"><button class="btn" data-act="go-ai">Add a key</button><button class="btn primary" data-act="spend-log">${icon('pencil')} Log a total</button></div>`);
    return;
  }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
  inp.onchange = async () => {
    const files = [...inp.files];
    if (!files.length) return;
    sheet('Reading the receipt', `<div class="center"><span class="spinner"></span> Reading ${files.length > 1 ? `${files.length} photos` : 'the photo'}…</div><p class="hint" style="text-align:center">This takes about 20 seconds.</p>`, { focus: false });
    try {
      const r = await readReceipt(files);
      draft = { ...r, store: r.store === 'other' ? 'bigy' : r.store, date: r.date || C.isoDate(new Date()) };
      review();
    } catch (e) { closeSheet(); toast(e.message); }
  };
  inp.click();
});
on('go-ai', () => { closeSheet(); go('#/settings'); setTimeout(() => document.getElementById('set-ai')?.scrollIntoView({ behavior: 'smooth' }), 80); });

function itemOptions(sel) {
  const its = [...S.ctx.items.values()].filter((it) => !it.free).sort((a, b) => a.name.localeCompare(b.name));
  return `<option value="">Not on my list</option>` + its.map((it) => `<option value="${esc(it.key)}" ${it.key === sel ? 'selected' : ''}>${esc(it.name)}</option>`).join('');
}

function lineInfo(l) {
  const it = l.key ? S.ctx.items.get(l.key) : null;
  if (!it) return { it: null, price: null, was: null, can: false, why: '' };
  const store = draft.store;
  const price = C.receiptPrice(l, it, store);
  const was = C.currentStorePrice(it, store, S.ctx, S.state);
  let can = price != null && store !== 'other', why = '';
  if (store === 'costco' && !it.costco) { can = false; why = 'No Costco size for this item'; }
  const unit = it.sold === 'lb' && store !== 'costco' ? 'lb' : store === 'costco' && it.costco ? it.costco.label : it.pack?.label || 'each';
  return { it, price, was, can, why, unit };
}

function willSave(l, x) {
  const changed = x.can && (x.was == null || Math.abs(x.price - x.was) > 0.01 * Math.max(1, x.was));
  return l.upd ?? (x.can && changed && draft.store !== 'wfm');
}
function rowHtml(l, i) {
  const x = lineInfo(l);
  return `<li class="rc-line"><div class="rc-text"><span>${esc(l.text)}</span><b class="num">${l.line_total != null ? C.money(l.line_total) : ''}</b></div>
    <select data-change="rc-key" data-i="${i}" aria-label="Item for ${esc(l.text)}">${itemOptions(l.key)}</select>
    ${x.it ? `<label class="rc-upd ${x.can ? '' : 'muted'}"><input type="checkbox" data-change="rc-upd" data-i="${i}" ${x.can ? '' : 'disabled'} ${x.can && willSave(l, x) ? 'checked' : ''}> ${x.can ? `Save price ${C.money(x.price)} per ${esc(x.unit)}${x.was != null ? ` <span class="muted">(was ${C.money(x.was)})</span>` : ''}` : esc(x.why || 'No price on this line')}</label>` : ''}</li>`;
}

function review() {
  const d = draft;
  const matched = d.lines.filter((l) => l.key).length;
  const rows = d.lines.map(rowHtml).join('');
  sheet('Check the receipt', `
    <div class="field"><span class="small"><b>Store</b></span><div class="seg" role="group" aria-label="Store">${['wfm', 'bigy', 'costco', 'other'].map((s) => `<button type="button" data-act="rc-store" data-s="${s}" aria-pressed="${d.store === s}">${STORE_NAME[s]}</button>`).join('')}</div></div>
    <div class="rc-top"><label class="field"><span>Date</span><input type="date" id="rcDate" value="${esc(d.date)}"></label><label class="field"><span>Total paid</span><input type="number" step="0.01" inputmode="decimal" id="rcTotal" value="${d.total ?? ''}"></label></div>
    <p class="hint">${plural(d.lines.length, 'line', 'lines')} read, ${matched} matched to your items. Fix any wrong match below; checked prices replace the ones the app uses for ${esc(STORE_NAME[d.store])}.${d.store === 'wfm' ? ' Whole Foods prices also update on their own twice a week, so those start unchecked.' : ''}</p>
    <ul class="rc-lines">${rows}</ul>
    <div class="row-actions"><button class="btn" data-act="sheet-close">Cancel</button><button class="btn primary" data-act="rc-save">Save receipt</button></div>`, { tall: true, focus: false });
}
on('rc-store', (el) => {
  const body = document.querySelector('#sheet .sheet-body');
  const top = body?.scrollTop || 0;
  draft.store = el.dataset.s; draft.lines.forEach((l) => delete l.upd); keepFields(); review();
  const nb = document.querySelector('#sheet .sheet-body'); if (nb) nb.scrollTop = top;
});
on('rc-key', (el) => {
  const i = +el.dataset.i, l = draft.lines[i];
  l.key = el.value || null; delete l.upd;
  el.closest('li').outerHTML = rowHtml(l, i);
});
on('rc-upd', (el) => { draft.lines[+el.dataset.i].upd = el.checked; });
function keepFields() {
  const dt = document.getElementById('rcDate'), tt = document.getElementById('rcTotal');
  if (dt) draft.date = dt.value || draft.date;
  if (tt) draft.total = tt.value === '' ? null : +tt.value;
}
on('rc-save', () => {
  keepFields();
  const d = draft;
  if (!(d.total > 0)) { toast('Enter the total you paid.'); return; }
  let n = 0;
  for (const l of d.lines) {
    const x = lineInfo(l);
    if (!x.it || !x.can || !willSave(l, x)) continue;
    const p = (S.state.prices[l.key] = { ...(S.state.prices[l.key] || {}) });
    p[d.store] = x.price;
    p[`${d.store}At`] = d.date;
    n++;
  }
  S.state.spend.push({ id: Math.random().toString(36).slice(2, 9), week: weekKey(), date: d.date, store: d.store, total: C.round2(d.total), n: d.lines.length, src: 'receipt' });
  trimSpend();
  draft = null;
  closeSheet();
  commit();
  toast(`Saved ${C.money(d.total)} at ${STORE_NAME[d.store]}${n ? `, ${plural(n, 'price', 'prices')} updated` : ''}.`);
});

// ---------- manual total ----------
on('spend-log', () => {
  sheet('Log what you spent', `
    <div class="field"><span class="small"><b>Store</b></span><div class="seg" role="group" aria-label="Store">${['wfm', 'bigy', 'costco', 'other'].map((s, i) => `<button type="button" data-act="log-store" data-s="${s}" aria-pressed="${i === 0}">${STORE_NAME[s]}</button>`).join('')}</div></div>
    <div class="rc-top"><label class="field"><span>Date</span><input type="date" id="logDate" value="${C.isoDate(new Date())}"></label><label class="field"><span>Total paid</span><input type="number" step="0.01" inputmode="decimal" id="logTotal" placeholder="0.00"></label></div>
    <div class="row-actions"><button class="btn primary" data-act="log-save">Save</button></div>`);
});
on('log-store', (el) => { el.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === el))); });
on('log-save', () => {
  const total = +document.getElementById('logTotal').value;
  if (!(total > 0)) { toast('Enter the total you paid.'); return; }
  const store = document.querySelector('[data-act="log-store"][aria-pressed="true"]')?.dataset.s || 'other';
  S.state.spend.push({ id: Math.random().toString(36).slice(2, 9), week: weekKey(), date: document.getElementById('logDate').value || C.isoDate(new Date()), store, total: C.round2(total), src: 'manual' });
  trimSpend();
  closeSheet(); commit();
  toast(`Logged ${C.money(total)} at ${STORE_NAME[store]}.`);
});
on('spend-del', (el) => { S.state.spend = S.state.spend.filter((e) => e.id !== el.dataset.id); commit(); });
function trimSpend() { if (S.state.spend.length > 200) S.state.spend = S.state.spend.slice(-200); }

// ---------- history ----------
on('spend-history', () => {
  const st = S.state;
  const weeks = (st.history || []).map((h) => ({ start: h.start, planned: h.planned ?? null }));
  if (st.week) weeks.push({ start: st.week.start, planned: st.week.plannedCost ?? null, current: true });
  const known = new Set(weeks.map((w) => w.start));
  for (const e of st.spend || []) if (!known.has(e.week)) { known.add(e.week); weeks.push({ start: e.week, planned: null }); }
  weeks.sort((a, b) => b.start.localeCompare(a.start));
  const rows = weeks.slice(0, 10).map((w) => {
    const spent = C.spentFor(st, w.start);
    const diff = w.planned != null && spent ? spent - w.planned : null;
    return `<tr><th scope="row">${esc(C.fmtDay(C.parseISO(w.start)))}${w.current ? ' <span class="muted small">(this week)</span>' : ''}</th><td class="num">${w.planned != null ? C.money(w.planned) : '—'}</td><td class="num">${spent ? C.money(spent) : '—'}</td><td class="num ${diff > 0.5 ? 'up' : diff < -0.5 ? 'down' : ''}">${diff == null ? '' : `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${C.money(Math.abs(diff))}`}</td></tr>`;
  }).join('');
  sheet('Planned and spent', weeks.length ? `<table class="hist"><thead><tr><th scope="col">Week of</th><th scope="col">Planned</th><th scope="col">Spent</th><th scope="col">Difference</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="hint">Planned is the shopping list total when you locked the week. Spent is every receipt or total you logged for that week.</p>` : `<p class="sheet-text">No weeks yet. Lock a week and log a receipt to start the history.</p>`, { focus: false });
});
