// Cooking timers. They count by the clock, so switching apps, a locked phone or a reload can't slow them down,
// and they ring until stopped. Phones only let a web app make sound while it's on screen, so a running timer
// also keeps the screen awake.
import { esc, icon, on, toast } from './ui.js';

const KEY = 'sundaytable.timers';
const RING_MS = 2 * 60e3; // stops ringing by itself after this long
const FORGET_MS = 3 * 3600e3; // a timer that ended this long ago is dropped
let timers = load(), loop = null;

function load() {
  try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter((t) => t.end > Date.now() - FORGET_MS); } catch (e) { return []; }
}
function store() {
  try { localStorage.setItem(KEY, JSON.stringify(timers)); } catch (e) { /* still runs, it just won't survive a reload */ }
}

export function startTimer(min, step, name) {
  const now = Date.now(), last = timers[timers.length - 1];
  wakeAudio(true);
  if (last && last.min === min && last.step === step && now - last.at < 1200) return; // a double tap
  timers.push({ id: now.toString(36), at: now, min, step, name, end: now + min * 60e3 });
  store(); run();
  toast(`${min}-minute timer started. It rings while Sunday Table is on screen.`);
}
on('timer-stop', (el) => { timers = timers.filter((t) => t.id !== el.dataset.id); store(); run(); });
on('timer-more', (el) => {
  const t = timers.find((x) => x.id === el.dataset.id);
  if (!t) return;
  wakeAudio();
  t.end = Date.now() + 60e3;
  store(); run();
});

// Picks up timers from before a reload and starts ticking
export function run() {
  if (timers.length && !loop) loop = setInterval(tick, 250);
  stayAwake('timer', timers.length > 0);
  tick();
}
function tick() {
  const now = Date.now();
  if (timers.some((t) => t.end <= now && now - t.end < RING_MS)) startRing(); else stopRing();
  paintTimers();
  if (!timers.length && loop) { clearInterval(loop); loop = null; }
}

// ---------- on screen: inside cooking mode, or docked above the tabs everywhere else ----------
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return `${h ? `${h}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}` : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ago = (ms) => (ms < 60e3 ? 'just now' : `${Math.floor(ms / 60e3)} min ago`);
export function paintTimers() {
  const now = Date.now(), cook = document.getElementById('cookTimers');
  let dock = document.getElementById('timerDock');
  if (!dock) { dock = document.createElement('div'); dock.id = 'timerDock'; dock.className = 'timers dock'; document.body.append(dock); }
  const docked = !cook && timers.length > 0;
  dock.hidden = !docked;
  document.body.classList.toggle('has-timers', docked);
  if (!docked) { dock.textContent = ''; dock.dataset.sig = ''; }
  const host = cook || dock;
  const sig = timers.map((t) => t.id + (t.end <= now ? '!' : '')).join();
  if ((host.dataset.sig || '') !== sig) { // rebuild only when a timer starts, ends or goes; in between just the numbers change
    host.dataset.sig = sig;
    host.innerHTML = timers.map((t) => {
      const what = `${t.step ? `Step ${t.step}` : `${t.min} min`}${!cook && t.name ? `, ${t.name}` : ''}`;
      return t.end <= now
        ? `<div class="timer done" role="alert">${icon('bell')}<span class="t-what"><b>Time's up</b><small>${esc(what)}${t.step ? `, ${t.min} min` : ''}, <span data-ago="${t.id}"></span></small></span><button class="btn small" data-act="timer-more" data-id="${t.id}">+1 min</button><button class="btn small primary" data-act="timer-stop" data-id="${t.id}">Stop</button></div>`
        : `<div class="timer" role="timer" aria-live="off">${icon('timer')}<b data-left="${t.id}"></b><small class="t-what">${esc(what)}</small><button class="icon-btn" data-act="timer-stop" data-id="${t.id}" aria-label="Cancel the ${t.min}-minute timer">${icon('x')}</button></div>`;
    }).join('');
  }
  for (const t of timers) {
    const left = host.querySelector(`[data-left="${t.id}"]`), since = host.querySelector(`[data-ago="${t.id}"]`);
    const txt = left ? clock(t.end - now) : ago(now - t.end), el = left || since;
    if (el && el.textContent !== txt) el.textContent = txt;
  }
}

// ---------- sound ----------
let ac = null, stale = false, ringer = null, sound = null, triedAt = 0;
// Browsers only allow sound that starts from a tap, so this runs on taps and leaves the audio ready for later.
function wakeAudio(blip = false) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return Promise.resolve(false);
  if (ac && stale) { ac.close().catch(() => {}); ac = null; ringer = null; } // iPhones can leave audio silent after the app was in the background
  stale = false;
  ac ||= new AC();
  const ready = ac.state === 'running' ? Promise.resolve() : ac.resume();
  return ready.then(() => { if (blip) playSound(beeps(ac, [[0, 1320, 0.05]], 0.06, 0.25)); return true; }).catch(() => false);
}
// Beeps as [starts at, pitch, length] in seconds. The overtones carry on a small speaker over a range hood.
function beeps(ctx, notes, length, volume) {
  const sr = ctx.sampleRate, buf = ctx.createBuffer(1, Math.ceil(sr * length), sr), d = buf.getChannelData(0);
  for (const [at, hz, len] of notes) {
    const n = Math.floor(sr * len), from = Math.floor(sr * at);
    for (let i = 0; i < n && from + i < d.length; i++) {
      const w = 2 * Math.PI * hz * i / sr, edge = Math.min(1, i / (sr * 0.005), (n - i) / (sr * 0.02));
      d[from + i] += volume * edge * (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.3 * Math.sin(3 * w)) / 1.5;
    }
  }
  return buf;
}
export const alarmSound = (ctx) => beeps(ctx, [[0, 988, 0.14], [0.2, 988, 0.14], [0.4, 1319, 0.3]], 1.5, 0.95);
function playSound(buffer, repeat = false) {
  const src = ac.createBufferSource();
  src.buffer = buffer; src.loop = repeat;
  src.connect(ac.destination);
  src.start();
  return src;
}
// "playback" is what iPhones use for media: heard even with the silent switch on, like the Clock app's timer.
function audible(yes) { try { if (navigator.audioSession) navigator.audioSession.type = yes ? 'playback' : 'auto'; } catch (e) { /* older phones follow the switch */ } }
function startRing() {
  if (ringer) return;
  if (!ac || ac.state !== 'running') { // no tap since the app opened or came back: ask now and then, and the next tap will do it
    if (ac && !document.hidden && Date.now() - triedAt > 2000) { triedAt = Date.now(); ac.resume().catch(() => {}); }
    return;
  }
  audible(true);
  sound ||= alarmSound(ac);
  ringer = playSound(sound, true);
  try { navigator.vibrate?.([300, 120, 300, 120, 600]); } catch (e) { /* not on iPhone */ }
}
function stopRing() {
  if (!ringer) return;
  try { ringer.stop(); } catch (e) { /* already stopped */ }
  ringer = null;
  audible(false);
}
export async function trySound() {
  if (!(await wakeAudio())) { toast("This browser won't play sound."); return; }
  if (ringer) return;
  audible(true);
  const src = playSound(alarmSound(ac));
  src.onended = () => { if (!ringer) audible(false); };
}

// ---------- keeping the screen on ----------
const awake = new Set();
let lock = null, asking = false;
export function stayAwake(who, yes) { if (yes) awake.add(who); else awake.delete(who); holdScreen(); }
async function holdScreen() {
  if (!awake.size) { const l = lock; lock = null; l?.release().catch(() => {}); return; }
  if (asking || document.hidden || (lock && !lock.released) || !('wakeLock' in navigator)) return;
  asking = true;
  try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* refused for now; the next tap asks again */ }
  asking = false;
  if (!awake.size) holdScreen();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stale = true; stopRing(); return; }
  holdScreen(); // the phone drops the hold whenever the app leaves the screen
  if (timers.length) tick();
});
// Any tap re-readies sound and the screen after a reload or a trip to another app
document.addEventListener('click', () => {
  if (timers.length && (!ac || stale || ac.state !== 'running')) wakeAudio().then(() => { if (timers.length) tick(); });
  if (awake.size) holdScreen();
}, true);
