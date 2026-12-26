// Read-only data for the creator page.
//   GET /api/studio-peers?s=<slug>      public numbers for the creator and every peer in their 3 groups
//   GET /api/studio-progress?s=<slug>   "Since we started": Day 0 vs today, only the metrics Morgan
//                                       switched to Share, and only once the page is at Founding month
import { getStore } from '@netlify/blobs';
import { IG_CORE, IG_KEYS, clientSteps, igBench, isIG, trialOf } from './client.mjs';
import studios from './studios.mjs';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default async (req) => {
  const url = new URL(req.url);
  const slug = url.searchParams.get('s');
  const s = studios[slug];
  if (!s) return json({ error: 'unknown' }, 404);

  if (url.pathname.endsWith('/studio-peers')) {
    const all = (await getStore('studio-peerstats').get('all', { type: 'json' })) || {};
    const rows = {};
    for (const id of [s.channel, ...(s.peers || [])]) if (all[id]) rows[id] = all[id];
    return json({ rows });
  }

  let level = s.default;
  try { level = (await getStore('studio-access').get(slug)) || s.default; } catch (e) {}
  if (level !== 'full') return json({ locked: true });
  if (isIG(s)) {
    const js = (store) => getStore(store).get(slug, { type: 'json' });
    const [saved, shared, t, journey] = await Promise.all([js('studio-ig'), js('studio-share'), js('studio-trial'), js('studio-journey')]);
    const b = igBench(s, saved), days = Object.keys(b.history).sort(), last = b.history[days[days.length - 1]] || {}, trial = trialOf(s, t);
    const keys = new Set([...IG_CORE, ...(shared || [])]), out = {};
    for (const k of IG_KEYS) if (keys.has(k) && b.baseline?.metrics[k] != null) out[k] = { start: b.baseline.metrics[k], now: last[k] ?? null };
    return json({ day0: b.baseline?.day0 || null, trial_start: trial?.start || null, metrics: out, steps: clientSteps(s, trial, journey, b) });
  }
  // Typical views, subscribers and monthly revenue always show; Morgan's Share ticks add more.
  const share = [...new Set(['typical', 'subs', 'yt_revenue', ...((await getStore('studio-share').get(slug, { type: 'json' })) || [])])];
  const base = await getStore('studio-baseline').get(slug, { type: 'json' });
  const hist = (await getStore('studio-history').get(slug, { type: 'json' })) || {};
  const days = Object.keys(hist).sort();
  const now = days.length ? hist[days[days.length - 1]] : null;
  const yt = await getStore('studio-yt-revenue').get(slug, { type: 'json' });
  const metrics = {};
  for (const k of share) {
    if (k.startsWith('yt_')) {
      const f = k.slice(3);
      if (yt?.baseline?.[f] != null && yt?.last28?.[f] != null) metrics[k] = { start: yt.baseline[f], now: yt.last28[f] };
    } else if (base?.metrics?.[k] != null) metrics[k] = { start: base.metrics[k], now: now?.[k] ?? null };
  }
  const trial = await getStore('studio-trial').get(slug, { type: 'json' });
  return json({ day0: base?.day0 || null, trial_start: trial?.start || null, metrics });
};

export const config = { path: ['/api/studio-peers', '/api/studio-progress'] };
