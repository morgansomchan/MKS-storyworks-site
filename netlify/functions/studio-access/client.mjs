// Copied from for/_src/client.mjs by for/_src/build.py. Edit it there.
// Clients whose trial is about Instagram and a website ("kind": "instagram" in their JSON), shared by the
// admin API and the client page. for/_src/build.py copies this file into the functions. Edit it here, then rebuild.
//
// Instagram has no public numbers API, so Morgan types the numbers in the admin. They are saved per day in
// Blobs "studio-ig", key = studio slug: { "2026-12-26": { followers: 81400, ... } }.
// Public Day 0 numbers come from "ig0" in the client's JSON. Website and private Instagram numbers live only in
// Blobs and reach the client page only when Morgan ticks Share.
export const IG_KEYS = ['speaking', 'coaching', 'followers', 'reel_views', 'reels_30d', 'posts', 'reach', 'profile_visits', 'link_taps', 'site_visitors', 'site_views'];
export const IG_CORE = ['followers', 'reel_views'];
export const isIG = (studio) => studio?.kind === 'instagram';

// The saved trial, or the one set in the client's JSON when nothing is saved yet ({off: true} = cleared by hand).
export function trialOf(studio, saved) {
  if (saved?.off) return null;
  if (saved) return saved;
  return studio.trial_start ? { start: `${studio.trial_start}T16:00:00.000Z`, days: studio.trial_days } : null;
}

// Same shape as the YouTube benchmarks: a frozen Day 0 plus one entry per day with numbers.
// Day 0 of a metric = its first reading. A metric appears in later days only after that, so one reading never shows as "no change".
export function igBench(studio, saved) {
  const days = {};
  if (studio.ig0) { const { date, ...m } = studio.ig0; days[date] = m; }
  for (const [d, m] of Object.entries(saved || {})) days[d] = { ...days[d], ...m };
  const metrics = {}, first = {}, last = {}, history = {};
  for (const d of Object.keys(days).sort()) {
    for (const k of IG_KEYS) {
      if (days[d][k] == null) continue;
      if (first[k] == null) { first[k] = d; metrics[k] = days[d][k]; } else last[k] = days[d][k];
    }
    history[d] = { ...last };
  }
  const all = Object.keys(days).sort();
  return { baseline: all.length ? { day0: all[0], metrics, first } : null, history, days };
}

export const cleanIg = (m) => Object.fromEntries(IG_KEYS.filter((k) => m?.[k] !== '' && m?.[k] != null && isFinite(m[k]) && +m[k] >= 0).map((k) => [k, Math.round(Math.min(+m[k], 1e10))]));

// The Day 0 benchmark is done once both halves are in: Instagram and the website.
export function benchDone(bench) {
  const f = bench.baseline?.first || {};
  return f.followers && f.site_visitors ? [f.followers, f.site_visitors].sort().pop() : '';
}

// The plan as the client sees it: what, when, who, and whether it is done (the portal always is, they are reading it). No notes, links or late marks.
export function clientSteps(studio, trial, journey, bench) {
  if (!trial) return [];
  const j = journey || {}, items = j.items || {}, t0 = Date.parse(trial.start.slice(0, 10) + 'T12:00:00Z');
  return (j.steps || studio.steps || []).filter((s) => !(items[s.id] || {}).skip).slice().sort((a, b) => a.day - b.day).map((s) => ({
    id: s.id, t: s.t, who: s.who || 'mks',
    due: new Date(t0 + (s.day + (j.pause || 0)) * 864e5).toISOString().slice(0, 10),
    done: Boolean(s.id === 'portal' || (items[s.id] || {}).sent || (s.auto === 'baseline' && benchDone(bench))),
  }));
}
