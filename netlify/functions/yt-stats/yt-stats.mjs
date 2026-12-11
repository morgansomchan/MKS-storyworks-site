// Live public numbers for creator studio pages.
// GET /.netlify/functions/yt-stats?s=<slug>-<code>
// Needs YOUTUBE_API_KEY (YouTube Data API v3) set in Netlify environment variables.
// Only serves channels listed in studios.mjs (written by for/_src/build.py), so the key
// can't be used to look up anything else. Cached for an hour on Netlify's CDN.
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
    const views = {};
    for (const v of vs.items || []) views[v.id] = Number(v.statistics.viewCount);
    return json(200, {
      // YouTube rounds public subscriber counts (e.g. 18100), so this is as exact as it gets.
      subscribers: st && !st.hiddenSubscriberCount ? Number(st.subscriberCount) : null,
      views,
      at: new Date().toISOString(),
    }, true);
  } catch (e) {
    return json(502, { error: 'youtube unavailable' });
  }
};
