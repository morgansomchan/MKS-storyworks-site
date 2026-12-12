// Copied from for/_src/metrics.mjs by for/_src/build.py. Edit it there.
// Public channel metrics from the YouTube Data API (env YOUTUBE_API_KEY), shared by the daily check,
// the admin API and the creator page. Same rules as the audits: "typical" = median views of the last
// 12 long videos (3 minutes or longer).
const API = 'https://www.googleapis.com/youtube/v3';
const key = () => process.env.YOUTUBE_API_KEY;
const get = async (path) => { const r = await fetch(`${API}/${path}&key=${key()}`); if (!r.ok) throw new Error(`yt ${r.status}`); return r.json(); };
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const secs = (iso) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(iso || '') || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };

export async function channelMetrics(channelId) {
  const ch = (await get(`channels?part=statistics,contentDetails,snippet&id=${channelId}`)).items?.[0];
  if (!ch) return null;
  const up = ch.contentDetails.relatedPlaylists.uploads;
  const ids = (await get(`playlistItems?part=contentDetails&maxResults=50&playlistId=${up}`)).items.map((i) => i.contentDetails.videoId);
  const vids = ids.length ? (await get(`videos?part=statistics,contentDetails,snippet&id=${ids.join(',')}`)).items : [];
  const long = vids.filter((v) => secs(v.contentDetails.duration) >= 180)
    .sort((a, b) => b.snippet.publishedAt.localeCompare(a.snippet.publishedAt));
  const last12 = long.slice(0, 12);
  const views = last12.map((v) => +v.statistics.viewCount || 0);
  const rate = (k) => median(last12.filter((v) => +v.statistics.viewCount > 0).map((v) => (+v.statistics[k] || 0) / +v.statistics.viewCount * 100));
  const subs = ch.statistics.hiddenSubscriberCount ? null : +ch.statistics.subscriberCount;
  const typical = median(views);
  const since = Date.now() - 30 * 86400000;
  return {
    name: ch.snippet.title,
    subs,
    total_views: +ch.statistics.viewCount || 0,
    typical,
    per_sub: typical && subs ? +(typical / subs).toFixed(2) : null,
    uploads_30d: long.filter((v) => Date.parse(v.snippet.publishedAt) >= since).length,
    like_rate: rate('likeCount') != null ? +rate('likeCount').toFixed(2) : null,
    comment_rate: rate('commentCount') != null ? +rate('commentCount').toFixed(3) : null,
    best_recent: Math.max(0, ...views),
  };
}

// Small pool so a daily run over many channels stays inside the function time limit.
export async function many(ids, fn, n = 8) {
  const out = {}; let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, ids.length) }, async () => {
    while (i < ids.length) { const id = ids[i++]; try { out[id] = await fn(id); } catch (e) { out[id] = null; } }
  }));
  return out;
}
