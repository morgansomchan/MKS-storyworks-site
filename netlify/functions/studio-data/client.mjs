// Copied from for/_src/client.mjs by for/_src/build.py. Edit it there.
// Clients whose trial is about Instagram and a website ("kind": "instagram" in their JSON), shared by the
// admin API and the client page. for/_src/build.py copies this file into the functions. Edit it here, then rebuild.
//
// Instagram has no public numbers API, so Morgan tells Claude the numbers and Claude saves them through the API. They are saved per day in
// Blobs "studio-ig", key = studio slug: { "2026-12-26": { followers: 81400, ... } }.
// Public Day 0 numbers come from "ig0" in the client's JSON. Website and private Instagram numbers live only in
// Blobs and reach the client page only when Morgan ticks Share.
export const IG_KEYS = ['speaking', 'coaching', 'followers', 'reel_views', 'reels_30d', 'posts', 'reach', 'profile_visits', 'link_taps', 'site_visitors', 'site_views',
  'site_visits', 'site_bounce', 'site_forms', 'site_clicks', 'site_from_ig', 'active_clients', 'testimonials', 'fb_followers',
  'clubs_pitched', 'speak_requests', 'event_value', 'signups'];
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

export const cleanIg = (m) => Object.fromEntries(IG_KEYS.filter((k) => m?.[k] !== '' && m?.[k] != null && isFinite(m[k]) && +m[k] >= 0).map((k) => [k, k === 'site_bounce' ? Math.round(Math.min(+m[k], 100) * 10) / 10 : Math.round(Math.min(+m[k], 1e10))]));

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

// The client's yearly goals, set in the admin (Blobs "studio-goals"). Never shown on their page: it opens without a login.
export function cleanGoals(g) {
  const num = (v) => (v === '' || v == null || !isFinite(v) || +v < 0 ? null : Math.round(Math.min(+v, 1e6)));
  const list = (Array.isArray(g) ? g : []).slice(0, 6).map((x) => ({
    id: String(x?.id || '').replace(/[^a-z0-9_]/g, '').slice(0, 20), t: String(x?.t || '').trim().slice(0, 80), year: num(x?.year), target: num(x?.target), now: num(x?.now), note: String(x?.note || '').trim().slice(0, 200),
    past: (Array.isArray(x?.past) ? x.past : []).slice(0, 8).map((p) => ({ y: num(p?.y), v: num(p?.v) })).filter((p) => p.y && p.v != null).sort((a, b) => a.y - b.y),
  }));
  return list.filter((x) => x.id && x.t);
}
