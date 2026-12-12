// Daily data check (runs on its own once a day, even if nobody opens a page).
// For every studio: saves that day's public channel numbers to Blobs "studio-history" (one entry per day),
// refreshes the public numbers of every peer channel in Blobs "studio-peerstats", and freezes the
// Day 0 baseline in "studio-baseline" once a free trial has started.
import { getStore } from '@netlify/blobs';
import studios from './studios.mjs';
import { channelMetrics, many } from './metrics.mjs';

export default async () => {
  if (!process.env.YOUTUBE_API_KEY) return new Response('no key', { status: 200 });
  const day = new Date().toISOString().slice(0, 10);
  const own = Object.entries(studios).filter(([, s]) => s.channel);
  const peerIds = [...new Set(own.flatMap(([, s]) => s.peers || []))];
  const ids = [...new Set([...own.map(([, s]) => s.channel), ...peerIds])];
  const got = await many(ids, channelMetrics);

  const hist = getStore('studio-history'), base = getStore('studio-baseline'), trials = getStore('studio-trial');
  for (const [slug, s] of own) {
    const m = got[s.channel];
    if (!m) continue;
    const h = (await hist.get(slug, { type: 'json' })) || {};
    h[day] = m;
    await hist.setJSON(slug, h);
    const t = await trials.get(slug, { type: 'json' });
    const t0 = t?.start?.slice(0, 10);
    if (t0 && t0 <= day && !(await base.get(slug))) {
      const d0 = h[t0] ? t0 : day;
      await base.setJSON(slug, { day0: d0, trial_start: t.start, metrics: h[d0], source: 'daily' });
    }
  }
  const ps = getStore('studio-peerstats');
  const all = (await ps.get('all', { type: 'json' })) || {};
  for (const id of ids) if (got[id]) all[id] = { ...got[id], at: day };
  await ps.setJSON('all', all);
  return new Response('ok');
};

export const config = { schedule: '@daily' };
