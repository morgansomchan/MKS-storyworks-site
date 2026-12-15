// Hourly check of every video Morgan tagged as MKS work (admin > creator > Results).
// Saves each video's public views, likes and comments to Blobs "studio-vidhist" (slug -> {videoId: [[time, views, likes, comments], ...]})
// so the admin can read views at exactly 48 hours, 7 days and 28 days after publish, without anyone opening Studio.
// Every hour for the first 3 days after publish, then every 6 hours, and it stops 35 days after publish.
// One YouTube Data API call per creator per run (1 quota unit each).
import { getStore } from '@netlify/blobs';

const H = 3600e3;
export default async () => {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return new Response('no key', { status: 200 });
  const res = getStore('studio-results'), hist = getStore('studio-vidhist');
  const { blobs } = await res.list();
  const now = Date.now(), iso = new Date().toISOString();
  for (const { key: slug } of blobs) {
    try {
      const r = await res.get(slug, { type: 'json' });
      const all = (await hist.get(slug, { type: 'json' })) || {};
      const due = (r?.videos || []).filter((v) => {
        const pub = Date.parse(v.published || '');
        if (pub && now - pub > 35 * 24 * H) return false; // past day 28 with room to spare
        const last = (all[v.id] || []).slice(-1)[0], since = last ? now - Date.parse(last[0]) : Infinity;
        return !pub || now < pub || now - pub <= 72 * H ? since > 50 * 6e4 : since > 6 * H - 10 * 6e4;
      });
      if (!due.length) continue;
      const j = await (await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${due.map((v) => v.id).slice(0, 50).join(',')}&key=${key}`)).json();
      let changed = false;
      for (const it of j.items || []) {
        if (Date.parse(it.snippet.publishedAt) > now) continue; // scheduled, not live yet
        (all[it.id] = all[it.id] || []).push([iso, +it.statistics.viewCount || 0, +it.statistics.likeCount || 0, +it.statistics.commentCount || 0]);
        const v = r.videos.find((x) => x.id === it.id);
        if (v && (v.published !== it.snippet.publishedAt || !v.title)) { v.published = it.snippet.publishedAt; v.title = v.title || it.snippet.title; changed = true; }
      }
      await hist.setJSON(slug, all);
      if (changed) await res.setJSON(slug, r);
    } catch (e) { /* one creator failing never stops the rest */ }
  }
  return new Response('ok');
};

export const config = { schedule: '@hourly' };
