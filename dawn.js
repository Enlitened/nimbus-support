// The home page's sample day: choose a plan, move it through the hours, and the sky and the
// verdict follow. No libraries, nothing sent anywhere.
import { PLANS, SUNRISE, SUNSET, chanceAt, skyAt, timeLabel, verdict } from './forecast.js';

const $ = (selector, root = document) => root.querySelector(selector);
const hero = $('.hero'), panel = $('.day'), chart = $('.chart'), bars = $('.bars'), input = $('#start');
const band = $('.band'), handle = $('.handle'), playhead = $('.playhead'), play = $('.play'), said = $('.said');
const FIRST = 5 * 60, LAST = 22 * 60, SPAN = LAST - FIRST, SNAP = 30;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let plan = PLANS.washing, start = plan.start, playing = null;

// MARK: The day

for (let hour = FIRST / 60; hour < LAST / 60; hour++) {
  const bar = document.createElement('i'), middle = hour * 60 + 30;
  bar.style.setProperty('--chance', chanceAt(hour));
  if (middle < SUNRISE || middle > SUNSET) bar.className = 'dark';
  bars.append(bar);
}
for (const hour of [6, 9, 12, 15, 18, 21]) {
  const label = document.createElement('span');
  label.textContent = timeLabel(hour * 60);
  label.style.left = `${((hour * 60 - FIRST) / SPAN) * 100}%`;
  $('.hours').append(label);
}

const GRADES = ['good', 'ok', 'poor'];
let saying;
function show() {
  const answer = verdict(plan, start), grade = GRADES[answer.grade];
  hero.dataset.grade = grade;
  $('.verdict strong').textContent = answer.headline;
  $('.verdict .why').textContent = answer.reason;
  const next = $('.verdict .next'), move = $('.move');
  next.textContent = answer.better?.text ?? answer.nothing ?? '';
  move.hidden = !answer.better;
  if (answer.better) { move.textContent = `Move it to ${timeLabel(answer.better.start)}`; move.value = answer.better.start; }
  const from = ((start - FIRST) / SPAN) * 100, width = (plan.minutes / SPAN) * 100;
  band.style.left = `${from}%`; band.style.width = `${width}%`;
  handle.textContent = timeLabel(start);
  // The time sits over the plan's middle, and stays inside the chart at either end.
  handle.style.left = `clamp(2.4rem, ${from + width / 2}%, 100% - 2.4rem)`;
  input.max = LAST - plan.minutes; input.value = start;
  input.setAttribute('aria-valuetext', `${timeLabel(start)}. ${answer.headline}`);
}
function say() {
  clearTimeout(saying);
  saying = setTimeout(() => { said.textContent = $('.verdict').innerText.replace(/\s+/g, ' '); }, 400);
}
function moveTo(minute, { announce = false } = {}) {
  stop();
  start = Math.min(LAST - plan.minutes, Math.max(FIRST, Math.round(minute / SNAP) * SNAP));
  show(); look(start);
  if (announce) say();
}

for (const choice of document.querySelectorAll('.plans input')) {
  choice.addEventListener('change', () => {
    plan = PLANS[choice.value];
    $('.ask').textContent = plan.ask;
    const row = $('.plans'), chip = choice.parentElement;
    row.scrollTo({ left: chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' });
    moveTo(plan.start, { announce: true });
  });
}
$('.move').addEventListener('click', (event) => { moveTo(Number(event.currentTarget.value), { announce: true }); input.focus({ preventScroll: true }); });
input.addEventListener('input', () => moveTo(Number(input.value)));

// Drag anywhere on the chart: on the plan it keeps your grip, elsewhere the plan comes to you.
let grip = null;
const minuteAt = (event) => { const r = bars.getBoundingClientRect(); return FIRST + ((event.clientX - r.left) / r.width) * SPAN; };
chart.addEventListener('pointerdown', (event) => {
  if (event.button) return;
  const at = minuteAt(event), held = event.target === handle || (at >= start && at <= start + plan.minutes);
  grip = held ? at - start : plan.minutes / 2;
  chart.setPointerCapture(event.pointerId);
  chart.classList.add('held');
  if (event.pointerType === 'mouse') event.preventDefault();
  input.focus({ preventScroll: true });
  moveTo(at - grip);
});
chart.addEventListener('pointermove', (event) => { if (grip !== null) moveTo(minuteAt(event) - grip); });
for (const end of ['pointerup', 'pointercancel']) {
  chart.addEventListener(end, () => { if (grip !== null) say(); grip = null; chart.classList.remove('held'); });
}

// MARK: Playing the hours

function put(minute) { playhead.style.left = `${((minute - FIRST) / SPAN) * 100}%`; look(minute); }
function stop() {
  if (!playing) return;
  cancelAnimationFrame(playing.frame); clearTimeout(playing.rest); playing = null;
  hero.classList.remove('playing'); play.textContent = 'Play it out';
}
function run(from, to, seconds, done) {
  stop();
  playing = { frame: 0 };
  hero.classList.add('playing'); play.textContent = 'Stop';
  let began;
  const frame = (now) => {
    began ??= now;
    const t = Math.min(1, (now - began) / (seconds * 1000));
    // With motion reduced the hours change one at a time, as stills.
    put(calm.matches ? Math.min(to, from + Math.floor((t * (to - from)) / 60) * 60) : from + (to - from) * t);
    if (t < 1) { playing.frame = requestAnimationFrame(frame); return; }
    playing.rest = setTimeout(() => { stop(); done?.(); }, 500);
  };
  playing.frame = requestAnimationFrame(frame);
}
play.addEventListener('click', () => {
  if (playing) { stop(); look(start); return; }
  run(start, start + plan.minutes, 2.2 + plan.minutes / 70, () => look(start));
});

// MARK: The sky

const canvas = $('.sky canvas');
let sky = null, target = null, shown = null, ground = 0.36, clock = 40, last = 0, visible = true, queued = 0;
let quality = Math.min(devicePixelRatio, 1.25), slow = [];

function look(minute) { target = skyAt(minute); wake(); }
function measure() {
  if (!sky) return;
  const box = hero.getBoundingClientRect(), top = panel.getBoundingClientRect().top - box.top;
  // The near ridge stands just above the panel, so the hours sit on the land.
  ground = Math.min(0.5, Math.max(0.24, 1 - (top - 10) / box.height));
  sky.resize(Math.round(box.width), Math.round(box.height), quality);
  wake();
}
function wake() { if (sky && !queued && visible && !document.hidden) queued = requestAnimationFrame(paint); }
function paint(now) {
  queued = 0;
  const dt = Math.min(0.1, (now - last) / 1000), still = calm.matches;
  shown ??= target;
  const k = still ? 1 : 1 - Math.exp(-dt * 7);
  let moving = false;
  shown = shown.map((v, i) => { const d = target[i] - v; if (Math.abs(d) > (i === 6 ? 0.05 : 0.002)) moving = true; return v + d * k; });
  // Clouds drift slowly enough for half the frames; rain and a sky on the move get all of them.
  const full = moving || playing || shown[0] > 0.01;
  if (!still && !full && now - last < 30) { wake(); return; }
  if (!still) clock += dt;
  if (last && now - last < 250) pace(now - last, full);
  last = now;
  sky.draw([...shown.slice(0, 9), ground, 1], shown[9], still ? 40 : clock);
  if (!still) wake();
}
// A screen that can't keep up gets fewer pixels, never a slower day.
function pace(ms, full) {
  slow.push(ms > (full ? 24 : 45));
  if (slow.length < 40) return;
  const late = slow.filter(Boolean).length; slow = [];
  if (late > 14 && quality > 0.45) { quality = Math.max(0.45, quality * 0.75); measure(); }
}

async function begin() {
  const { createSky } = await import('./sky.js');
  sky = await createSky(canvas);
  if (!sky) return;
  // The page opens at first light and the morning comes up to the plan, unless you got there first.
  const opening = !calm.matches && !playing && start === PLANS.washing.start && scrollY < innerHeight / 2;
  target = skyAt(opening ? 365 : start);
  measure();
  if (opening) shown = target;
  new ResizeObserver(measure).observe(hero);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; last = 0; wake(); }).observe(hero);
  document.addEventListener('visibilitychange', () => { last = 0; wake(); });
  calm.addEventListener('change', wake);
  canvas.addEventListener('webglcontextlost', () => { canvas.classList.remove('ready'); sky = null; });
  requestAnimationFrame(() => {
    canvas.classList.add('ready');
    if (opening) setTimeout(() => { if (!playing && start === PLANS.washing.start) run(365, start, 3.6, () => look(start)); }, 700);
  });
}

show();
document.documentElement.classList.add('live');
begin();
