// Live public numbers for creator studio pages.
// GET /.netlify/functions/yt-stats?s=<slug>-<code>
// Needs YOUTUBE_API_KEY (YouTube Data API v3) set in Netlify environment variables.
// Only serves channels listed in studios.mjs (written by for/_src/build.py), so the key
// can't be used to look up anything else. Cached for an hour on Netlify's CDN.
import { getStore } from '@netlify/blobs';
import studios from './studios.mjs';

const json = (status, body, cache) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300',
      'Netlify-CDN-Cache-Control': cache ? 'public, s-maxage=3600, stale-while-revalidate=600' : 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });

export default async (req) => {
  const slug = new URL(req.url).searchParams.get('s') || '';
  const studio = studios[slug];
  if (!studio) return json(404, { error: 'unknown studio' });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return json(503, { error: 'live numbers not set up' });

  const api = 'https://www.googleapis.com/youtube/v3/';
  try {
    const [ch, vs] = await Promise.all([
      fetch(`${api}channels?part=statistics&id=${encodeURIComponent(studio.channel)}&key=${key}`).then((r) => r.json()),
      studio.videos.length
        ? fetch(`${api}videos?part=statistics&id=${studio.videos.slice(0, 50).map(encodeURIComponent).join(',')}&key=${key}`).then((r) => r.json())
        : { items: [] },
    ]);
    const st = ch.items && ch.items[0] && ch.items[0].statistics;
    const views = {}, likes = {}, comments = {};
    for (const v of vs.items || []) {
      views[v.id] = Number(v.statistics.viewCount);
      if (v.statistics.likeCount != null) likes[v.id] = Number(v.statistics.likeCount);
      if (v.statistics.commentCount != null) comments[v.id] = Number(v.statistics.commentCount);
    }
    // Meaningful comments: of each video's top 100 comments, how many say something
    // (8+ words, or started a conversation). Counts only; no comment text leaves this function.
    const deep = {};
    await Promise.all(studio.videos.slice(0, 50).map(async (id) => {
      try {
        const r = await fetch(`${api}commentThreads?part=snippet&videoId=${encodeURIComponent(id)}&maxResults=100&order=relevance&textFormat=plainText&key=${key}`).then((x) => x.json());
        const items = r.items || [];
        if (!items.length) return;
        const n = items.filter((t) => {
          const sn = t.snippet || {}, c = (sn.topLevelComment && sn.topLevelComment.snippet) || {};
          const words = String(c.textOriginal || '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
          return words >= 8 || (sn.totalReplyCount || 0) >= 2;
        }).length;
        deep[id] = { n, of: items.length };
      } catch (e) { /* comments off or unavailable: score without them */ }
    }));
    // One snapshot a day, so the admin page can show growth since the studio opened.
    try {
      const subs = st && !st.hiddenSubscriberCount ? Number(st.subscriberCount) : null;
      const store = getStore('studio-channel'), day = new Date().toISOString().slice(0, 10);
      const hist = (await store.get(slug, { type: 'json' })) || {};
      if (!hist[day] && subs != null) {
        hist[day] = { subs, views: Number(st.viewCount) || 0, videos: Number(st.videoCount) || 0 };
        await store.setJSON(slug, hist);
      }
    } catch (e) { /* history is a nice-to-have */ }
    return json(200, {
      // YouTube rounds public subscriber counts (e.g. 18100), so this is as exact as it gets.
      subscribers: st && !st.hiddenSubscriberCount ? Number(st.subscriberCount) : null,
      views,
      likes,
      comments,
      deep,
      at: new Date().toISOString(),
    }, true);
  } catch (e) {
    return json(502, { error: 'youtube unavailable' });
  }
};
