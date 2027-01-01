// Brand trials: paid trials with a brand (not a creator page). Admin only, used by the "Brand trials" view in
// /for/studio-admin/. Client names and numbers live only in Blobs "brand-trials", never in this repo (it is public).
// Every call needs the header  Authorization: Bearer <STUDIO_ADMIN_KEY>
//
//   GET  /api/brand-trials                     every brand trial
//   POST /api/brand-trials {trial: {...}}      creates one (no rev) or saves it (rev = the one you read; an old rev is refused)
//
// The server stamps what makes the record hold up later: when each log entry was first saved, and every change to a
// "before" value after it was first saved (trial.changes). The page cannot set either one.
import { getStore } from '@netlify/blobs';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const str = (x, n) => String(x ?? '').slice(0, n).trim();
const num = (x, max = 1e10) => { const n = Number(x); return x === '' || x == null || !isFinite(n) || n < 0 ? null : Math.min(n, max); };
const int = (x, max) => { const n = num(x, max); return n == null ? null : Math.round(n); };
const date = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) && !isNaN(Date.parse(x)) ? String(x) : '';
const id = (x) => str(x, 30).replace(/[^\w-]/g, '');
const list = (a, max, f) => { const seen = new Set(); return (Array.isArray(a) ? a : []).slice(0, max).map((x) => f(x || {})).filter((x) => x.id && !seen.has(x.id) && seen.add(x.id)); };
const count = (x) => { const n = int(x?.n, 1e5), right = int(x?.right, 1e5); return { n, right: n != null && right != null ? Math.min(right, n) : right, date: date(x?.date) }; };

export function clean(t) {
  const people = list(t.people, 10, (p) => ({ id: id(p.id), name: str(p.name, 60) })).filter((p) => p.name);
  return {
    id: id(t.id), name: str(t.name, 80), goal: str(t.goal, 300), start: date(t.start), review: date(t.review), people,
    scores: Object.fromEntries(people.map((p) => { const s = t.scores?.[p.id] || {}; return [p.id, { before: num(s.before, 10), before_date: date(s.before_date), after: num(s.after, 10), after_date: date(s.after_date) }]; })),
    tests: list(t.tests, 10, (x) => ({ id: id(x.id), title: str(x.title, 120), how: str(x.how, 400), min: int(x.min, 1e4) || 0, before: count(x.before), after: count(x.after) })),
    approvals: list(t.approvals, 30, (x) => ({ id: id(x.id), title: str(x.title, 160), yes: Object.fromEntries(people.map((p) => [p.id, date(x.yes?.[p.id])]).filter(([, d]) => d)) })),
    numbers: list(t.numbers, 60, (x) => ({ id: id(x.id), group: str(x.group, 40), label: str(x.label, 120), before: num(x.before), before_date: date(x.before_date), now: num(x.now), now_date: date(x.now_date) })),
    log: list(t.log, 1000, (x) => ({ id: id(x.id), date: date(x.date), text: str(x.text, 400), link: /^https:\/\//.test(x.link || '') ? str(x.link, 500) : '' })).filter((x) => x.date && x.text),
  };
}

// every "before" value as one flat list, so an edit after the fact can be seen
const befores = (t) => Object.fromEntries([
  ...t.people.map((p) => [`s:${p.id}`, [`${p.name}'s score before`, t.scores[p.id]?.before]]),
  ...t.tests.map((x) => [`t:${x.id}`, [`${x.title}, before`, x.before.n == null || x.before.right == null ? null : `${x.before.right} of ${x.before.n}`]]),
  ...t.numbers.map((x) => [`n:${x.id}`, [`${x.label}, before`, x.before]]),
]);

export function merge(old, next, now) {
  const t = clean(next), was = old ? befores(old) : {}, is = befores(t), changes = [...(old?.changes || [])];
  for (const [key, [what, from]] of Object.entries(was)) {
    const to = is[key]?.[1] ?? null;
    if (from != null && from !== to) changes.push({ at: now, what, from: String(from), to: to == null ? 'removed' : String(to) });
  }
  // a log entry keeps its first saved time; edited words get an edited time
  const prev = new Map((old?.log || []).map((x) => [x.id, x]));
  t.log = t.log.map((x) => { const p = prev.get(x.id); return { ...x, saved: p?.saved || now, ...(p && (p.text !== x.text || p.date !== x.date) ? { edited: now } : p?.edited ? { edited: p.edited } : {}) }; });
  return { ...t, changes, rev: (old?.rev || 0) + 1, created: old?.created || now, saved: now };
}

export default async (req) => {
  const key = process.env.STUDIO_ADMIN_KEY;
  if (!key || req.headers.get('authorization') !== `Bearer ${key}`) return json(401, { error: 'unauthorized' });
  const store = getStore({ name: 'brand-trials', consistency: 'strong' });
  if (req.method === 'GET') {
    const { blobs } = await store.list();
    const trials = (await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))).filter(Boolean);
    return json(200, { trials: trials.sort((a, b) => String(b.start).localeCompare(String(a.start))) });
  }
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const b = await req.json().catch(() => ({})), t = b.trial || {}, tid = id(t.id);
  if (!tid || !str(t.name, 80) || !date(t.start) || !date(t.review) || t.review <= t.start) return json(400, { error: 'A trial needs a name, a start date and a later review date.' });
  const old = await store.get(tid, { type: 'json' });
  if (old && old.rev !== t.rev) return json(409, { error: 'This changed somewhere else. The latest version is loaded now, so please make your edit again.', trial: old });
  const saved = merge(old, t, new Date().toISOString());
  await store.setJSON(tid, saved);
  return json(200, { trial: saved });
};

export const config = { path: '/api/brand-trials' };
