// Sunday prep plan, night-before reminders and the calendar file
import * as C from './core.js';
import { S, esc, icon, on, toast, sheet, closeSheet, save, download, plural } from './ui.js';

const KIND_HEAD = { cook: 'Start these first', ahead: 'Make ahead', shred: 'Make ahead', chop: 'Chop and store', freeze: 'Freeze for later in the week' };
const KIND_HINT = { cook: 'They cook while you do the rest.', chop: 'Keep each one in a covered container; the note says which meal it goes to.' };

function lookup() {
  const fam = S.state.role === 'viewer' ? S.family : null;
  return {
    recipe: (id) => (fam?.recipes?.[id]) || S.ctx.recipes.get(id) || null,
    item: (k) => S.ctx.items.get(k) || fam?.items?.[k] || null,
  };
}

// The week in a common shape for planner and viewer: {start, slots:[{id, day, meal, rid, n, leftover}]}
export function prepWeek() {
  if (S.state.role === 'viewer') {
    const f = S.family;
    if (!f) return null;
    return { start: f.week.start, slots: f.week.slots.map((s) => ({ id: s.id, day: s.day, meal: s.meal, rid: s.rid, n: s.servings, leftover: !!s.leftover })) };
  }
  const wk = S.state.week;
  if (!wk) return null;
  return { start: wk.start, slots: C.prepSlotsFor(wk, S.ctx, S.state) };
}

export function currentPrep() {
  const wk = prepWeek();
  if (!wk) return null;
  const look = lookup();
  return { wk, look, prep: C.buildPrep(wk, look, S.state.settings.prep, C.isoDate(new Date())) };
}

export function fmtTime(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, '0')} ${ap}`;
}
function nightLabel(iso) { const d = C.parseISO(iso); return `${C.DAYS_LONG[d.getDay()]} night`; }
function prepName(p) { return `${C.DAYS_LONG[p.prepDow]} prep`; }

// Card on the week screen
export function prepCardHtml() {
  const cp = currentPrep();
  if (!cp) return '';
  const { prep } = cp;
  if (!prep.tasks.length && !prep.reminders.length) return '';
  const done = doneFor(cp.wk.start);
  const left = prep.tasks.filter((t) => !done[t.id]).length;
  const nights = prep.reminders.map((r) => C.DAYS[C.parseISO(r.date).getDay()]);
  const sub = [prep.tasks.length ? (left ? `${plural(left, 'task', 'tasks')} left` : 'All done') : '', nights.length ? `reminders ${nights.join(', ')} night` : ''].filter(Boolean).join('; ');
  return `<button class="prep-card" data-act="go-prep">${icon('chef-hat')}<span class="grow"><b>${esc(prepName(prep))}${prep.minutes ? `: about ${prep.minutes} min` : ''}</b><small>${esc(sub)}</small></span>${icon('chevron-right')}</button>`;
}

function doneFor(start) { return (S.state.prepDone ||= {})[start] || {}; }

export function renderPrep() {
  const cp = currentPrep();
  const back = `<button class="btn ghost back" data-act="back">${icon('chevron-left')} Back</button>`;
  if (!cp) return `${back}<div class="empty"><h2>No week yet</h2><p>Plan and lock a week to get its prep list.</p></div>`;
  const { wk, prep } = cp;
  const done = doneFor(wk.start);
  const prefs = S.state.settings.prep;
  const pd = C.parseISO(prep.prepDate);
  let html = `${back}<div class="page-head"><h1>${esc(prepName(prep))}</h1>
    <div class="kicker">${esc(C.fmtDay(pd))}${prep.prepDate !== wk.start ? `, for the week of ${esc(C.fmtDay(C.parseISO(wk.start)))}` : ''}${prep.minutes ? `. About ${prep.minutes} minutes` : ''}</div></div>`;
  if (!prep.tasks.length && !prep.reminders.length) {
    return html + `<div class="empty"><h2>Nothing to prep ahead</h2><p>This week's meals are quick to make on the night. Nothing needs thawing.</p></div>`;
  }
  html += `<div class="row-actions" style="margin-top:0"><button class="btn primary" data-act="cal-sheet">${icon('calendar-plus')} Add to Calendar</button></div>`;
  let lastHead = null;
  for (const t of prep.tasks) {
    const head = KIND_HEAD[t.kind];
    if (head !== lastHead) {
      if (lastHead) html += `</ul></section>`;
      html += `<section class="section"><h2>${esc(head)}</h2>${KIND_HINT[t.kind] ? `<p class="hint" style="margin:-4px 0 6px">${esc(KIND_HINT[t.kind])}</p>` : ''}<ul class="prep-list">`;
      lastHead = head;
    }
    const ck = !!done[t.id];
    html += `<li class="${ck ? 'done' : ''}"><input type="checkbox" data-change="prep-check" data-id="${esc(t.id)}" data-w="${esc(wk.start)}" ${ck ? 'checked' : ''} aria-label="Done: ${esc(t.title)}">
      <div><b>${esc(t.title)}</b>${t.parts ? `<ul class="prep-parts">${t.parts.map((p) => `<li>${esc(p.text)} <span class="muted">for ${esc(p.when)}</span></li>`).join('')}</ul>` : ''}${t.detail ? `<small>${esc(t.detail)}</small>` : ''}</div></li>`;
  }
  if (lastHead) html += `</ul></section>`;
  if (prep.reminders.length) {
    html += `<section class="section"><h2>Later this week</h2><p class="hint" style="margin:-4px 0 6px">Reminders go to your calendar for ${esc(fmtTime(prefs.remind))} the night before.</p><ul class="prep-later">`;
    for (const r of prep.reminders) {
      html += `<li><span class="when">${esc(nightLabel(r.date))}</span><div>${r.items.map((x) => `<p><b>${esc(x.text)}</b><small>${esc(x.detail)}</small></p>`).join('')}</div></li>`;
    }
    html += `</ul></section>`;
  }
  return html;
}

on('go-prep', () => { location.hash = '#/prep'; });
on('prep-check', (el) => {
  const w = el.dataset.w;
  S.state.prepDone ||= {};
  const d = (S.state.prepDone[w] ||= {});
  if (el.checked) d[el.dataset.id] = true; else delete d[el.dataset.id];
  const keep = Object.keys(S.state.prepDone).sort().slice(-3);
  for (const k of Object.keys(S.state.prepDone)) if (!keep.includes(k)) delete S.state.prepDone[k];
  el.closest('li')?.classList.toggle('done', el.checked);
  save();
});

on('cal-sheet', () => {
  const cp = currentPrep();
  if (!cp) return;
  const { prep } = cp;
  const p = S.state.settings.prep;
  const pd = C.parseISO(prep.prepDate);
  sheet('Add to Calendar', `<p class="sheet-text">Puts this week's prep and reminders on your phone's calendar, each with an alert.</p>
    <label class="switch"><span class="lbl">Prep session<small>${esc(C.DAYS_LONG[pd.getDay()])} ${esc(C.fmtDay(pd))} at ${esc(fmtTime(p.time))}${prep.minutes ? `, about ${prep.minutes} min` : ''}</small></span><input type="checkbox" class="toggle" id="calPrep" ${prep.tasks.length ? 'checked' : 'disabled'}></label>
    <label class="switch"><span class="lbl">Night-before reminders<small>${prep.reminders.length ? `${plural(prep.reminders.length, 'reminder', 'reminders')} at ${esc(fmtTime(p.remind))}` : 'None needed this week'}</small></span><input type="checkbox" class="toggle" id="calRem" ${prep.reminders.length ? 'checked' : 'disabled'}></label>
    <label class="switch"><span class="lbl">Start-dinner alerts<small>Timed so dinner is ready at ${esc(fmtTime(p.dinner))}</small></span><input type="checkbox" class="toggle" id="calDin" ${p.dinners ? 'checked' : ''}></label>
    <p class="hint">Change the times in Settings. On iPhone the file opens in Calendar; tap Add All. If you change the plan later, delete these events before adding the new ones.</p>
    <div class="row-actions"><button class="btn primary" data-act="cal-download">${icon('calendar-plus')} Add to Calendar</button></div>`);
});
on('cal-download', () => {
  const cp = currentPrep();
  if (!cp) return;
  const opts = { prep: !!document.getElementById('calPrep')?.checked, remind: !!document.getElementById('calRem')?.checked, dinners: !!document.getElementById('calDin')?.checked, appUrl: location.origin + location.pathname };
  S.state.settings.prep.dinners = opts.dinners;
  save();
  const events = C.weekEvents(cp.wk, cp.prep, cp.look, S.state.settings.prep, opts);
  if (!events.length) { toast('Nothing selected to add.'); return; }
  download(`sunday-table-${cp.wk.start}.ics`, C.buildICS(events), 'text/calendar');
  closeSheet();
  toast(`Calendar file with ${plural(events.length, 'event', 'events')} is ready.`);
});
