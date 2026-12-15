// "Connect YouTube" for founding creators (pages at the full level only).
// The creator signs in with Google once and approves read-only access to their channel analytics.
// Morgan never sees their password; they can remove access any time at myaccount.google.com/permissions.
//
//   GET /api/yt-connect?s=<slug>        starts Google sign-in (only when the page is at "full")
//   GET /api/yt-connect/callback         Google sends the creator back here; the refresh token is kept in
//                                        Netlify Blobs store "studio-yt-auth" (never sent to any page)
//   GET /api/yt-connect/data?s=<slug>    monthly YouTube revenue, views, watch time and RPM for the
//                                        Earnings tab (cached 6 hours in store "studio-yt-revenue")
//   GET /api/yt-connect/studio?s=<slug>  admin only (Bearer STUDIO_ADMIN_KEY): the deeper "YouTube Studio" view for
//                                        Morgan: top videos with click-through and % watched, traffic sources, search
//                                        terms, audience, Shorts vs long (cached 6 hours in store "studio-yt-deep")
//
// Env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (OAuth client, Web application), STUDIO_ADMIN_KEY (signs state).
import { getStore } from '@netlify/blobs';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import studios from './studios.mjs';
import { alertMorgan } from './docs.mjs';

const SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/yt-analytics-monetary.readonly',
].join(' ');
const CACHE_MS = 6 * 3600 * 1000;

const html = (title, body, status = 200) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${title}</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0c0d;color:#f1efe9;font:16px/1.5 system-ui,sans-serif">
<div style="max-width:420px;padding:32px;text-align:center"><h1 style="font-weight:500;font-size:26px">${title}</h1><p style="color:#9a978f">${body}</p></div>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

function sign(v) { return createHmac('sha256', process.env.STUDIO_ADMIN_KEY || 'x').update(v).digest('base64url'); }
function makeState(slug) { const v = `${slug}.${Date.now()}.${randomBytes(6).toString('hex')}`; return `${v}.${sign(v)}`; }
function readState(state) {
  const i = (state || '').lastIndexOf('.');
  if (i < 0) return null;
  const v = state.slice(0, i), a = Buffer.from(state.slice(i + 1)), b = Buffer.from(sign(v));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const [slug, t] = v.split('.');
  return Date.now() - +t < 30 * 60 * 1000 ? slug : null;
}

async function level(slug) {
  try { return (await getStore('studio-access').get(slug)) || studios[slug].default; } catch (e) { return studios[slug].default; }
}

async function token(body) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...body }),
  });
  return r.json();
}

const ymd = (d) => d.toISOString().slice(0, 10);

async function report(access, params) {
  const q = new URLSearchParams({ ids: 'channel==MINE', ...params });
  const r = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { Authorization: `Bearer ${access}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || `analytics ${r.status}`);
  const cols = j.columnHeaders.map((c) => c.name);
  return (j.rows || []).map((row) => Object.fromEntries(row.map((v, i) => [cols[i], v])));
}

async function pull(slug, auth) {
  const t = await token({ grant_type: 'refresh_token', refresh_token: auth.refresh_token });
  if (!t.access_token) throw new Error('reconnect');
  const access = t.access_token;
  const end = new Date(Date.now() - 2 * 86400000); // YouTube's revenue lags ~2 days
  const start = new Date(Date.UTC(end.getUTCFullYear() - 1, 0, 1));
  const out = { updated: new Date().toISOString(), months: {}, last28: {} };
  const months = await report(t.access_token, {
    startDate: ymd(start), endDate: ymd(end), dimensions: 'month',
    metrics: 'estimatedRevenue,views,estimatedMinutesWatched,subscribersGained', sort: 'month',
  });
  for (const m of months) out.months[m.month] = { youtube: +(+m.estimatedRevenue).toFixed(2), views: m.views, hours: Math.round(m.estimatedMinutesWatched / 60), subs: m.subscribersGained };
  const s28 = new Date(end.getTime() - 27 * 86400000);
  const [l] = await report(t.access_token, { startDate: ymd(s28), endDate: ymd(end), metrics: 'estimatedRevenue,views,estimatedMinutesWatched' });
  if (l) out.last28 = { revenue: +(+l.estimatedRevenue).toFixed(2), views: l.views, hours: Math.round(l.estimatedMinutesWatched / 60), rpm: l.views ? +((l.estimatedRevenue / l.views) * 1000).toFixed(2) : 0 };
  try { // thumbnail click-through rate; skipped quietly if the API does not offer it for this channel
    const [c] = await report(t.access_token, { startDate: ymd(s28), endDate: ymd(end), metrics: 'videoThumbnailImpressions,videoThumbnailImpressionsClickRate' });
    if (c) { out.last28.impressions = c.videoThumbnailImpressions; out.last28.ctr = +(+c.videoThumbnailImpressionsClickRate).toFixed(2); }
  } catch (e) {}
  // Day 0 baseline: the 28 days right before the free trial started (same length as "last 28 days",
  // so the two compare fairly). Works even if the creator connects days after the trial began.
  try {
    const t = await getStore('studio-trial').get(slug, { type: 'json' });
    if (t?.start) {
      const be = new Date(Date.parse(t.start) - 86400000), bs = new Date(be.getTime() - 27 * 86400000);
      const [b] = await report(access, { startDate: ymd(bs), endDate: ymd(be), metrics: 'estimatedRevenue,views,estimatedMinutesWatched' });
      if (b) out.baseline = { from: ymd(bs), to: ymd(be), revenue: +(+b.estimatedRevenue).toFixed(2), views: b.views, hours: Math.round(b.estimatedMinutesWatched / 60), rpm: b.views ? +((b.estimatedRevenue / b.views) * 1000).toFixed(2) : 0 };
      try {
        const [c] = await report(access, { startDate: ymd(bs), endDate: ymd(be), metrics: 'videoThumbnailImpressions,videoThumbnailImpressionsClickRate' });
        if (c && out.baseline) out.baseline.ctr = +(+c.videoThumbnailImpressionsClickRate).toFixed(2);
      } catch (e) {}
    }
  } catch (e) {}
  return out;
}


const isAdmin = (req) => { const k = process.env.STUDIO_ADMIN_KEY, h = req.headers.get('authorization') || '';
  if (!k) return false; const a = Buffer.from(h), b = Buffer.from('Bearer ' + k); return a.length === b.length && timingSafeEqual(a, b); };
const TRAFFIC = { YT_SEARCH: 'YouTube search', SUGGESTED: 'Suggested videos', BROWSE: 'Home and browse', SHORTS: 'Shorts feed', EXT_URL: 'Outside YouTube',
  YT_CHANNEL: 'Channel page', SUBSCRIBER: 'Subscriptions', PLAYLIST: 'Playlists', NO_LINK_OTHER: 'Direct or unknown', NOTIFICATION: 'Notifications',
  YT_OTHER_PAGE: 'Other YouTube pages', END_SCREEN: 'End screens', HASHTAGS: 'Hashtags', RELATED_VIDEO: 'Related video', SOUND_PAGE: 'Sound page' };
async function deep(auth, slug) {
  const t = await token({ grant_type: 'refresh_token', refresh_token: auth.refresh_token });
  if (!t.access_token) throw new Error('reconnect');
  const A = t.access_token, end = new Date(Date.now() - 2 * 86400000), st = new Date(end.getTime() - 27 * 86400000);
  const R = { startDate: ymd(st), endDate: ymd(end) }, out = { updated: new Date().toISOString(), from: R.startDate, to: R.endDate };
  const safe = async (k, fn) => { try { out[k] = await fn(); } catch (e) { out[k] = null; } };
  await safe('totals', async () => (await report(A, { ...R, metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost,estimatedRevenue,averageViewPercentage' }))[0] || null);
  await safe('ctr', async () => (await report(A, { ...R, metrics: 'videoThumbnailImpressions,videoThumbnailImpressionsClickRate' }))[0] || null);
  await safe('formats', () => report(A, { ...R, dimensions: 'creatorContentType', metrics: 'views,estimatedMinutesWatched,subscribersGained' }));
  await safe('traffic', async () => (await report(A, { ...R, dimensions: 'insightTrafficSourceType', metrics: 'views', sort: '-views' })).map((r) => ({ ...r, label: TRAFFIC[r.insightTrafficSourceType] || r.insightTrafficSourceType })));
  await safe('search', () => report(A, { ...R, dimensions: 'insightTrafficSourceDetail', filters: 'insightTrafficSourceType==YT_SEARCH', metrics: 'views', sort: '-views', maxResults: '10' }));
  await safe('age', () => report(A, { ...R, dimensions: 'ageGroup,gender', metrics: 'viewerPercentage' }));
  await safe('countries', () => report(A, { ...R, dimensions: 'country', metrics: 'views', sort: '-views', maxResults: '5' }));
  await safe('subscribed', () => report(A, { ...R, dimensions: 'subscribedStatus', metrics: 'views,averageViewPercentage' }));
  await safe('videos', async () => {
    const v = await report(A, { ...R, dimensions: 'video', metrics: 'views,estimatedMinutesWatched,averageViewPercentage,subscribersGained,estimatedRevenue', sort: '-views', maxResults: '10' });
    if (!v.length) return v;
    try { const c = await report(A, { ...R, dimensions: 'video', metrics: 'videoThumbnailImpressions,videoThumbnailImpressionsClickRate', filters: 'video==' + v.map((x) => x.video).join(',') });
      const m = Object.fromEntries(c.map((x) => [x.video, x])); v.forEach((x) => { const y = m[x.video]; if (y) { x.impressions = y.videoThumbnailImpressions; x.ctr = y.videoThumbnailImpressionsClickRate; } }); } catch (e) {}
    try { const j = await (await fetch('https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=' + v.map((x) => x.video).join(','), { headers: { Authorization: `Bearer ${A}` } })).json();
      const m = Object.fromEntries((j.items || []).map((x) => [x.id, x])); v.forEach((x) => { const y = m[x.video]; if (y) { x.title = y.snippet.title; x.published = y.snippet.publishedAt; x.duration = y.contentDetails.duration; } }); } catch (e) {}
    // where half the viewers are gone, for the top 5 (lifetime retention curve of each video)
    for (const x of v.slice(0, 5)) {
      try { const c = await report(A, { startDate: '2015-01-01', endDate: R.endDate, dimensions: 'elapsedVideoTimeRatio', metrics: 'audienceWatchRatio', filters: 'video==' + x.video });
        const h = c.find((r) => r.audienceWatchRatio < 0.5); x.half = h ? Math.round(h.elapsedVideoTimeRatio * 100) : 100;
        // the retention curve, 25 points (share of viewers still watching at each 4% of the video)
        x.curve = c.filter((r, i) => i % 4 === 3 || i === 0).map((r) => +(+r.audienceWatchRatio).toFixed(3)); } catch (e) {}
    }
    return v;
  });
  // MKS-tagged videos (admin > Results): views, watch time, % watched and click-through for the first 2, 7 and 28 days
  // after publish (YouTube Analytics is by day, so "48h" = publish day + the next day).
  await safe('tagged', async () => {
    const r = slug ? await getStore('studio-results').get(slug, { type: 'json' }) : null, outT = {};
    const lastDay = ymd(end);
    for (const v of (r?.videos || []).filter((x) => x.published).slice(0, 25)) {
      const p0 = new Date(v.published.slice(0, 10) + 'T00:00:00Z'), row = {};
      for (const [cpk, n] of [['h48', 2], ['d7', 7], ['d28', 28]]) {
        const e = ymd(new Date(p0.getTime() + (n - 1) * 86400000));
        if (e > lastDay) break; // not reached yet (or YouTube has not finished counting it)
        const F = { startDate: ymd(p0), endDate: e, filters: 'video==' + v.id };
        try {
          const [a] = await report(A, { ...F, metrics: 'views,averageViewDuration,averageViewPercentage,subscribersGained,estimatedRevenue' });
          if (a) row[cpk] = { views: a.views, avd: a.averageViewDuration, pct: a.averageViewPercentage, subs: a.subscribersGained, revenue: a.estimatedRevenue };
          try { const [c] = await report(A, { ...F, metrics: 'videoThumbnailImpressions,videoThumbnailImpressionsClickRate' }); if (c && row[cpk]) { row[cpk].impressions = c.videoThumbnailImpressions; row[cpk].ctr = +(+c.videoThumbnailImpressionsClickRate).toFixed(2); } } catch (e2) {}
        } catch (e1) {}
      }
      outT[v.id] = row;
    }
    return outT;
  });
  return out;
}

export default async (req) => {
  const url = new URL(req.url);
  const auths = getStore('studio-yt-auth');
  const redirect = `${url.origin}/api/yt-connect/callback`;

  if (url.pathname.endsWith('/callback')) {
    const slug = readState(url.searchParams.get('state'));
    if (!slug || !studios[slug]) return html('Link expired', 'Go back to your studio page and press Connect YouTube again.', 400);
    if (url.searchParams.get('error')) return Response.redirect(`${url.origin}/for/${slug}/?yt=cancel#earnings`, 302);
    const t = await token({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: redirect });
    if (!t.refresh_token) return html('Something went wrong', 'Google did not finish the connection. Please try again from your studio page.', 400);
    const ch = await (await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: `Bearer ${t.access_token}` } })).json();
    const c = ch.items?.[0];
    if (!c) return html('No channel found', 'That Google account has no YouTube channel. Try again and pick the account or Brand Account that owns your channel.', 400);
    if (studios[slug].channel && c.id !== studios[slug].channel)
      return html('Different channel', `You signed in to "${c.snippet.title}". Please try again and pick the account that owns your channel.`, 400);
    await auths.setJSON(slug, { refresh_token: t.refresh_token, channel: c.id, title: c.snippet.title, at: new Date().toISOString() });
    await getStore('studio-yt-revenue').delete(slug).catch(() => {});
    await alertMorgan(slug, studios[slug], 'connected YouTube', [`Channel: ${c.snippet.title}`, 'Revenue, click rate and watch time now load on their page and in admin.']).catch(() => {});
    return Response.redirect(`${url.origin}/for/${slug}/?yt=connected#earnings`, 302);
  }

  const slug = url.searchParams.get('s');
  if (!slug || !studios[slug]) return json({ error: 'unknown' }, 404);

  if (url.pathname.endsWith('/studio')) {
    if (!isAdmin(req)) return json({ error: 'auth' }, 401);
    const auth = await auths.get(slug, { type: 'json' });
    if (!auth) return json({ connected: false });
    const cache = getStore('studio-yt-deep'), hit = await cache.get(slug, { type: 'json' });
    if (hit && Date.now() - Date.parse(hit.updated) < CACHE_MS && !url.searchParams.get('fresh')) return json({ connected: true, title: auth.title, at: auth.at, ...hit });
    try { const fresh = await deep(auth, slug); await cache.setJSON(slug, fresh); return json({ connected: true, title: auth.title, at: auth.at, ...fresh }); }
    catch (e) { if (hit) return json({ connected: true, stale: true, title: auth.title, ...hit }); return json({ connected: true, error: e.message === 'reconnect' ? 'reconnect' : 'unavailable' }); }
  }

  if (url.pathname.endsWith('/data')) {
    if ((await level(slug)) !== 'full') return json({ connected: false, locked: true });
    const auth = await auths.get(slug, { type: 'json' });
    if (!auth) return json({ connected: false });
    const cache = getStore('studio-yt-revenue');
    const hit = await cache.get(slug, { type: 'json' });
    if (hit && Date.now() - Date.parse(hit.updated) < CACHE_MS) return json({ connected: true, ...hit });
    try {
      const fresh = await pull(slug, auth);
      try { fresh.studio = await deep(auth, slug); await getStore('studio-yt-deep').setJSON(slug, fresh.studio); } catch (e) {}
      await cache.setJSON(slug, fresh);
      return json({ connected: true, ...fresh });
    } catch (e) {
      if (hit) return json({ connected: true, stale: true, ...hit });
      return json({ connected: true, error: e.message === 'reconnect' ? 'reconnect' : 'unavailable' });
    }
  }

  // start sign-in
  if (!process.env.GOOGLE_CLIENT_ID) return html('Not ready yet', 'This button switches on shortly. Morgan has been told.', 503);
  if ((await level(slug)) !== 'full') return html('Not open yet', 'Connecting YouTube opens in your free trial.', 403);
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: 'code', scope: SCOPES,
    access_type: 'offline', prompt: 'consent select_account', include_granted_scopes: 'true', state: makeState(slug),
  });
  return Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`, 302);
};

export const config = { path: ['/api/yt-connect', '/api/yt-connect/callback', '/api/yt-connect/data', '/api/yt-connect/studio'] };
