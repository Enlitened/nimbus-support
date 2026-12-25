// A sample day, and how Dawn judges it. The rules, limits and sentences are the app's own
// (PlanVerdicts, Plans, SkyState and Sun), so the answer here is the answer the app would give.

/** Thursday 12 November 2026 in Sydney: fine early, a storm in the middle of the afternoon. */
const MIDNIGHT = Date.UTC(2026, 10, 11, 13); // midnight AEDT
const PLACE = { latitude: -33.87, longitude: 151.21 };

// Each hour: chance of rain, millimetres, cloud, feels like, wind km/h.
const HOURS = [
  [0.02, 0, 0.1, 16, 6], [0.02, 0, 0.1, 15, 6], [0.02, 0, 0.1, 15, 6], [0.02, 0, 0.1, 14, 6], [0.02, 0, 0.12, 14, 6],
  [0.02, 0, 0.2, 14, 7], [0.02, 0, 0.26, 15, 8], [0.03, 0, 0.3, 17, 9], [0.03, 0, 0.3, 19, 10], [0.05, 0, 0.3, 21, 12],
  [0.05, 0, 0.34, 23, 14], [0.1, 0, 0.4, 25, 16], [0.15, 0, 0.5, 26, 18], [0.3, 0, 0.62, 27, 20], [0.55, 1.6, 0.85, 26, 26],
  [0.85, 12, 1, 23, 34], [0.7, 5, 0.95, 21, 29], [0.4, 0.5, 0.75, 20, 21], [0.15, 0, 0.5, 20, 16], [0.05, 0, 0.36, 19, 12],
  [0.04, 0, 0.26, 18, 10], [0.04, 0, 0.2, 17, 9], [0.03, 0, 0.16, 17, 8], [0.03, 0, 0.12, 16, 7],
].map(([chance, mm, cover, feels, wind]) => ({ chance, mm, cover, feels, wind }));
export const chanceAt = (hour) => HOURS[hour].chance;

export const PLANS = {
  washing: { noun: 'washing', ask: 'the washing', start: 600, minutes: 240, radius: 120, verb: 'Hang it out', limits: { rain: 0.2, daylight: true }, nothing: 'Not a drying day. Use a rack inside or the dryer.' },
  run: { noun: 'run', ask: 'the run', start: 360, minutes: 45, radius: 120, verb: 'Run', limits: { low: 5, high: 24, rain: 0.3, wind: 30 }, nothing: 'No time within two hours meets your limits.' },
  ride: { noun: 'ride', ask: 'the ride', start: 450, minutes: 60, radius: 120, verb: 'Ride', limits: { low: 8, high: 30, rain: 0.2, wind: 25, daylight: true }, nothing: 'No time within two hours meets your limits.' },
  lunch: { noun: 'lunch outside', ask: 'lunch outside', start: 750, minutes: 90, radius: 90, verb: 'Eat', limits: { low: 16, high: 30, rain: 0.2, wind: 20 }, nothing: 'No better time nearby. Plan to eat inside.' },
  pickup: { noun: 'school pickup', ask: 'the school pickup', start: 900, minutes: 30, radius: 60, verb: 'Leave', limits: { high: 36, rain: 0.2, wind: 50 }, nothing: 'No drier time within an hour. Take an umbrella or the car.' },
  walk: { noun: 'dog walk', ask: 'the dog walk', start: 1050, minutes: 30, radius: 120, verb: 'Walk', limits: { low: 10, high: 27, rain: 0.3, wind: 30, daylight: true }, nothing: 'No time within two hours meets your limits.' },
};

// Where the sun is, by the Astronomical Almanac's low-precision formulae. The view faces west.
export function sunAt(minute) {
  const rad = Math.PI / 180, n = (MIDNIGHT + minute * 6e4) / 864e5 + 2440587.5 - 2451545;
  const mean = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * rad;
  const ecliptic = (mean + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, tilt = (23.439 - 4e-7 * n) * rad;
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)), declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const hour = ((18.697374558 + 24.06570982441908 * n) % 24 * 15 + PLACE.longitude) * rad - ascension, lat = PLACE.latitude * rad;
  const elevation = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hour));
  const azimuth = Math.atan2(-Math.sin(hour), Math.tan(declination) * Math.cos(lat) - Math.sin(lat) * Math.cos(hour)) - 270 * rad;
  return { elevation: elevation / rad, facing: Math.cos(azimuth), side: Math.sin(azimuth) };
}
const crossing = (from, to) => { for (let m = from; m < to; m++) if ((sunAt(m).elevation > -0.833) !== (sunAt(m + 1).elevation > -0.833)) return m + 1; };
export const SUNRISE = crossing(240, 480), SUNSET = crossing(1020, 1260);

/** The scene for the hour a minute falls in: the shader's numbers, without the ground line. */
export function skyAt(minute) {
  const { chance, mm, cover } = HOURS[Math.min(23, Math.floor(minute / 60))], sun = sunAt(minute);
  const s = { rain: 0, cover, distance: 1, strength: 0, heavy: 0, wet: 0 };
  s.cover = Math.min(1, Math.max(cover, chance >= 0.3 ? 0.45 + 0.4 * chance : 0));
  if (chance >= 0.2) { s.strength = chance; s.distance = 0.6 - 0.25 * (chance - 0.2) / 0.8; s.heavy = 0.3; }
  if (chance > 0.2 && mm >= 0.2) {
    const strength = Math.min(1, (chance - 0.2) / 0.5), heaviness = Math.min(1, Math.sqrt(mm / 25));
    s.rain = s.heavy = heaviness * strength;
    s.wet = strength * (0.45 + 0.55 * heaviness);
    s.distance *= 1 - strength;
    s.strength = Math.max(s.strength, 0.6 * strength);
    s.cover = Math.max(s.cover, strength * (0.75 + 0.25 * heaviness));
  }
  return [s.rain, s.cover, s.distance, s.strength, s.heavy, 1.2, sun.elevation, sun.facing, sun.side, s.wet];
}

export const timeLabel = (minute) => {
  const h = Math.floor(minute / 60), m = Math.round(minute % 60), twelve = h % 12 || 12, half = h < 12 ? 'am' : 'pm';
  return m ? `${twelve}:${String(m).padStart(2, '0')} ${half}` : `${twelve} ${half}`;
};
const percent = (chance) => `${Math.round(chance * 100)}%`;
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const warmth = (feels) => (feels < 8 ? 'cold' : feels < 15 ? 'cool' : feels < 24 ? 'mild' : feels < 30 ? 'warm' : 'hot');

const GOOD = 0, OK = 1, POOR = 2;
function assess(plan, start) {
  const end = start + plan.minutes, { low, high, rain, wind, daylight } = plan.limits, hours = [];
  for (let h = Math.floor(start / 60); h * 60 < end; h++) hours.push({ ...HOURS[h], at: h * 60 });
  const issues = [], add = (kind, grade, value, at) => grade && issues.push({ kind, grade, value, at });
  const wettest = hours.reduce((a, b) => (b.chance > a.chance ? b : a)), blow = Math.max(...hours.map((h) => h.wind));
  const coolest = Math.min(...hours.map((h) => h.feels)), warmest = Math.max(...hours.map((h) => h.feels));
  add('rain', wettest.chance <= rain + 1e-9 ? GOOD : wettest.chance <= Math.min(rain + 0.2, 0.6) + 1e-9 ? OK : POOR, wettest.chance, Math.max(wettest.at, start));
  if (low !== undefined) add('cold', coolest >= low ? GOOD : coolest >= low - 4 ? OK : POOR, coolest);
  if (high !== undefined) add('warm', warmest <= high ? GOOD : warmest <= high + 3 ? OK : POOR, warmest);
  if (wind !== undefined) add('wind', blow <= wind ? GOOD : blow <= wind + 10 ? OK : POOR, blow);
  if (daylight) { const light = Math.min(end, SUNSET) - Math.max(start, SUNRISE); add('dark', light >= plan.minutes ? GOOD : light > 0 ? OK : POOR); }
  issues.sort((a, b) => b.grade - a.grade);
  const lo = low ?? -100, hi = high ?? 100, middle = (lo + hi) / 2;
  const off = Math.max(...hours.map((h) => Math.abs(h.feels - middle))) / ((hi - lo) / 2);
  return { start, hours, issues, grade: issues[0]?.grade ?? GOOD, score: 0.4 * wettest.chance / rain + 0.3 * off + 0.3 * blow / (wind ?? 200) };
}
function adjective({ start, issues: [{ kind, grade }] }) {
  const poor = grade === POOR;
  if (kind === 'dark') return poor ? 'dark' : start < SUNRISE ? 'starts before sunrise' : 'ends after sunset';
  return { rain: ['showers possible', 'wet'], cold: ['chilly', 'cold'], warm: ['warm', 'hot'], wind: ['breezy', 'windy'] }[kind][poor ? 1 : 0];
}
const issueText = ({ kind, value, at }) =>
  kind === 'rain' ? `${percent(value)} chance of rain around ${timeLabel(at)}`
  : kind === 'wind' ? `wind ${value} km/h`
  : kind === 'dark' ? `sunrise ${timeLabel(SUNRISE)}, sunset ${timeLabel(SUNSET)}`
  : `feels like ${value}°`;
function goodReason(plan, { hours }) {
  const { low, high, wind } = plan.limits, parts = [], blow = Math.max(...hours.map((h) => h.wind));
  if (low !== undefined || high !== undefined) parts.push(warmth(hours.reduce((sum, h) => sum + h.feels, 0) / hours.length));
  parts.push(`${percent(Math.max(...hours.map((h) => h.chance)))} chance of rain`);
  if (wind !== undefined) parts.push(blow < 10 ? 'light winds' : `wind ${blow} km/h`);
  return parts.join(', ');
}

/** What Dawn says about a plan at a start: grade, headline, reason, and a better time nearby. */
export function verdict(plan, start) {
  const planned = assess(plan, start), subject = `Your ${timeLabel(start)} ${plan.noun}`;
  if (planned.grade === GOOD) return { grade: GOOD, headline: `${subject} looks good.`, reason: `${capital(goodReason(plan, planned))}.` };
  const from = Math.max(0, start - plan.radius), to = Math.min(1440 - plan.minutes, start + plan.radius), starts = new Set([from]);
  for (let h = 0; h < 1440; h += 60) for (const s of [h, h - plan.minutes]) if (s >= from && s <= to) starts.add(s);
  starts.delete(start);
  const better = [...starts].sort((a, b) => a - b).map((s) => assess(plan, s)).filter((a) => a.grade < planned.grade)
    .sort((a, b) => a.grade - b.grade || a.score - b.score || Math.abs(a.start - start) - Math.abs(b.start - start))[0];
  return {
    grade: planned.grade,
    headline: planned.grade === OK ? `${subject} is OK, but ${adjective(planned)}.` : `${subject} looks ${adjective(planned)}.`,
    reason: `${capital(planned.issues.map(issueText).join(', '))}.`,
    better: better && { start: better.start, text: `${plan.verb} at ${timeLabel(better.start)} instead: ${goodReason(plan, better)}.` },
    nothing: !better && planned.grade === POOR ? plan.nothing : undefined,
  };
}
