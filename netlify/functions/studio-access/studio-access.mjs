// Morgan's admin API for studio pages, used by the admin page at /for/studio-admin/.
// Every call needs the header  Authorization: Bearer <STUDIO_ADMIN_KEY>
//
//   GET  /api/studio-access                      every studio: level, contact email, link
//   POST /api/studio-access {slug, level, email?, notify?}
//        sets cold / warm / full; with notify true it sends the unlock email for warm or full
//   POST /api/studio-access {action: "trial", slug, start?, days?, clear?}  sets or clears the free trial dates
//        (a trial also starts by itself the first time a page moves to full, the free trial)
//   POST /api/studio-access {action: "share", slug, keys: [...]}   which Day 0 vs now metrics the creator sees
//   POST /api/studio-access {action: "baseline", slug}   re-freezes Day 0 at the trial's start date
//   POST /api/studio-access {action: "calendly-status"}   lists Calendly webhook subscriptions
//   POST /api/studio-access {action: "calendly-connect"}  creates the booking webhook (needs CALENDLY_TOKEN)
//   POST /api/studio-access {action: "reset-stats", slug}  clears that studio's opens, tabs and visit log
//   POST /api/studio-access {action: "ideas", ideas: [...]}  saves the admin Idea bank (Blobs "studio-ideas")
//   POST /api/studio-access {action: "tier", slug, tier}  service type: dfy | dwy | coach | '' (Blobs "studio-tier")
//   POST /api/studio-access {action: "calls"}  upcoming Calendly calls (needs CALENDLY_TOKEN)
//   POST /api/studio-access {action: "research", research: {...}}  replaces the Research outliers feed (Blobs "studio-research")
//   POST /api/studio-access {action: "send-doc", slug, doc}  emails a Client resource (kickoff | assets) to the creator, status Sent
//   POST /api/studio-access {action: "mark-doc", slug, doc, on}  marks a Client resource Sent without emailing (sent another way, e.g. WhatsApp); on:false clears it
//   POST /api/studio-access {action: "income", slug, items: [...]}  income Morgan logs per creator (Blobs "studio-income"), shown on their Money tab
//   POST /api/studio-access {action: "baseline", slug, today: true}  saves Day 0 = today's numbers (before a trial starts)
//   POST /api/studio-access {action: "profile", slug, instagram?, email?, notes?}  creator links + Morgan's private notes (Blobs "studio-notes")
//   POST /api/studio-access {action: "results", slug, results: {...}}  attribution tracking (Blobs "studio-results"): MKS videos and
//        what was done to each, title style + thumbnail type (the Playbook view), the Day 0 video benchmark, Studio pace numbers, real RPM, dated work log. The hourly studio-videos
//        check saves each tracked video's public views to "studio-vidhist" so 48h / 7d / 28d come in on their own.
//   POST /api/studio-access {action: "journey", steps: [...]}  saves the client journey (what every client gets and on which day)
//   POST /api/studio-access {action: "journey", slug, items: {...}, pause?}  one client's deliverables: ready / sent / skipped dates
//        steps: {id, t, day, auto, for: '' | d14 | d30 | pick, only: [slugs]}
//        (Blobs "studio-journey": key "@steps-2027" = the journey, key <slug> = that client's checklist)
//        Instagram clients have their own list: {slug, items, pause?, steps: [...]} saves it, without steps the saved list stays
//   POST /api/studio-access {action: "ig", slug, date, metrics: {...}}  Instagram and website numbers for one day (Blobs "studio-ig"); empty metrics removes the day
//   POST /api/studio-access {action: "goals", slug, goals: [...]}  the client's yearly goals (Blobs "studio-goals"), admin only
//   POST /api/studio-access {action: "check", slug, places?, side?: day0 | day14, date?, brand?, why?, m?, reach?, useful?}  the trial scorecard (Blobs "studio-check"), admin only.
//        Claude scores and saves it; GET returns it as studios[].check. Saves merge, so partial ones are safe.
//   POST /api/studio-access {action: "check", slug, places?, side?: day0 | day14, date?, brand?, why?, m?, reach?, useful?}  the trial scorecard (Blobs "studio-check"), admin only.
//        Claude scores and saves it; GET returns it as studios[].check. Saves merge, so partial ones are safe.
//   POST /api/studio-access {action: "shot-save", slug, id, side: before | after, t?, group?, img?, date?, clear?}  before and after screenshots
//   POST /api/studio-access {action: "shot-get", slug, id, side}   (Blobs "studio-shots": key <slug> = the list, <slug>/<id>/<side> = the JPEG), admin only
//   POST /api/studio-access {action: "drive-connect"}  returns the Google sign-in link that connects Morgan's Drive for uploads
import { getStore } from '@netlify/blobs';
import RESEARCH from './research.mjs';
import studios from './studios.mjs';
import { sendUnlockEmail } from './mail.mjs';
import { channelMetrics } from './metrics.mjs';
import KICKOFF from './kickoff.mjs';
import { cleanGoals, cleanIg, igBench, isIG, trialOf } from './client.mjs';
import { RESOURCES, getDocs, setDocs, sendDocEmail, driveAuthUrl, driveStatus } from './docs.mjs';

// Day 0: the creator's public numbers on the day the free trial starts, frozen for before/after.
// Uses the daily history for the trial's start date when there is one, otherwise today's live numbers.
async function freezeBaseline(slug, trial, reset = false) {
  if (isIG(studios[slug])) return; // their Day 0 is the first reading in "studio-ig"
  const base = getStore('studio-baseline');
  if (!reset && (await base.get(slug))) return;
  const t0 = trial.start.slice(0, 10);
  const hist = (await getStore('studio-history').get(slug, { type: 'json' })) || {};
  const day = Object.keys(hist).sort().find((d) => d >= t0);
  let metrics = day ? hist[day] : null, day0 = day;
  if (!metrics && process.env.YOUTUBE_API_KEY) {
    try { metrics = await channelMetrics(studios[slug].channel); day0 = new Date().toISOString().slice(0, 10); } catch (e) {}
  }
  if (metrics) await base.setJSON(slug, { day0, trial_start: t0, metrics, source: day ? 'daily' : 'live' });
}

// ---------- Results tracking (attribution): what MKS shipped and what it did ----------
const WORK = ['idea', 'title', 'thumbnail', 'intro', 'script', 'edit', 'sponsor', 'other'];
// packaging tags for the Playbook (keys match TSTYLE and TTYPE in for/studio-admin/index.html); '' = not tagged yet
const TSTYLE = ['challenge', 'vs', 'stakes', 'howto', 'story', 'other'];
const TTYPE = ['face', 'split', 'text', 'product', 'scene', 'other'];
const LOGK = ['video', 'brand', 'strategy', 'sponsor', 'channel', 'instagram', 'website', 'other'];
const num = (x, max = 1e10) => { const n = Number(x); return x === '' || x == null || !isFinite(n) || n < 0 ? null : Math.min(n, max); };
const str = (x, n) => String(x ?? '').slice(0, n);
const date = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? String(x) : null;
const cp = (c) => ({ views: num(c?.views), ctr: num(c?.ctr, 100), avd: num(c?.avd, 86400) }); // avd in seconds
function cleanResults(r) {
  const bench = r.bench || {}, base = r.base || {};
  return {
    bench: { h48: num(bench.h48), d7: num(bench.d7), d28: num(bench.d28), ctr: num(bench.ctr, 100), avd: num(bench.avd, 86400), note: str(bench.note, 200) },
    base: { views: num(base.views), subs: num(base.subs), ctr: num(base.ctr, 100), audience: num(base.audience), avd: num(base.avd, 86400), from: date(base.from), to: date(base.to), note: str(base.note, 200) },
    pace: (Array.isArray(r.pace) ? r.pace : []).slice(0, 200).map((p) => ({ id: str(p.id, 20), date: date(p.date), views: num(p.views), subs: num(p.subs), ctr: num(p.ctr, 100), audience: num(p.audience), avd: num(p.avd, 86400) })).filter((p) => p.id && p.date),
    rpm: r.rpm && num(r.rpm.value, 1000) ? { value: num(r.rpm.value, 1000), date: date(r.rpm.date), src: str(r.rpm.src, 120) } : null,
    videos: (Array.isArray(r.videos) ? r.videos : []).slice(0, 200).map((v) => ({
      id: str(v.id, 20).replace(/[^\w-]/g, ''), title: str(v.title, 200), published: str(v.published, 30), added: date(v.added) || new Date().toISOString().slice(0, 10),
      work: (Array.isArray(v.work) ? v.work : []).filter((w) => WORK.includes(w)), note: str(v.note, 4000),
      tstyle: TSTYLE.includes(v.tstyle) ? v.tstyle : '', ttype: TTYPE.includes(v.ttype) ? v.ttype : '',
      // what the creator had before Morgan changed it; img = when the original thumbnail was saved (Blobs "studio-before")
      before: { title: str(v.before?.title, 200).trim(), why: str(v.before?.why, 500).trim(), img: /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v.before?.img || '') ? v.before.img : '' },
      manual: { h48: cp(v.manual?.h48), d7: cp(v.manual?.d7), d28: cp(v.manual?.d28) },
    })).filter((v) => v.id.length === 11),
    log: (Array.isArray(r.log) ? r.log : []).slice(0, 1000).map((l) => ({ id: str(l.id, 20), date: date(l.date), kind: LOGK.includes(l.kind) ? l.kind : 'other', text: str(l.text, 300), video: str(l.video, 20) })).filter((l) => l.id && l.date && l.text),
  };
}

// The client journey: the seven steps of the free trial, with the day each is due in a 14-day trial (Free trial SOP, Dec 30).
// Longer trials (Harry and Alexa: 30 days) stretch the same days to fit, and one client's due date can be moved on their
// checklist. Morgan edits the steps in the admin Journey view.
// "auto" ticks a step from data the admin already has: trial = trial started, baseline = Day 0 numbers saved,
// record = Day 0 numbers, a before screenshot and all 10 brand checks saved, kickoff / assets = that Client resource
// was sent, video1 / video2 = that many MKS videos tagged in Results.
const JOURNEY = [
  { id: 'day0', t: 'Day 0 record (numbers, before screenshots, brand check)', day: 0, auto: 'record' },
  { id: 'goal', t: 'Goal and access (one main goal, the place to refresh, logins)', day: 2, who: 'both' },
  { id: 'audit', t: 'Brand audit report', day: 5 },
  { id: 'look', t: 'New brand identity picked', day: 7, who: 'both' },
  { id: 'videos2', t: 'Two videos already shot: angle, titles and thumbnail concepts', day: 9, for: 'pick', only: ['not-a-scratch-golfer-hcpw'] },
  { id: 'refresh', t: 'Profile or page refresh, live', day: 11 },
  { id: 'signup', t: 'Sign-up page for the main link', day: 11, for: 'pick', only: ['not-a-scratch-golfer-hcpw'] },
  { id: 'plan', t: 'Starter plan (one page: 5 ideas and a suggested series)', day: 12 },
  { id: 'review', t: 'Final review: before and after, next step', day: 14, who: 'both' },
];
// Steps edited in the admin. The first key ('@steps') held the old two-video trial, so it is no longer read.
const STEPS_KEY = '@steps-2027';
const AUTOS = ['', 'trial', 'baseline', 'record', 'kickoff', 'assets', 'video1', 'video2'];
function cleanSteps(a) {
  const seen = new Set();
  return (Array.isArray(a) ? a : []).slice(0, 60).map((x) => ({
    id: str(x.id, 20).replace(/[^\w-]/g, ''), t: str(x.t, 120).trim(), day: Math.min(365, Math.max(0, Math.round(Number(x.day) || 0))),
    auto: AUTOS.includes(x.auto) ? x.auto : '', note: str(x.note, 300),
    ...(['client', 'both'].includes(x.who) ? { who: x.who } : {}), // who owes it; left out = MKS
    // who gets it: '' everyone, d14 = 14-day trials, d30 = longer trials, pick = only the slugs in "only"
    for: ['d14', 'd30', 'pick'].includes(x.for) ? x.for : '',
    only: x.for === 'pick' && Array.isArray(x.only) ? x.only.filter((k) => studios[k]).slice(0, 100) : [],
  })).filter((x) => x.id && x.t && !seen.has(x.id) && seen.add(x.id));
}
function cleanItems(o) {
  const out = {};
  for (const [id, v] of Object.entries(o && typeof o === 'object' ? o : {}).slice(0, 100)) {
    if (!/^[\w-]{1,20}$/.test(id) || !v) continue;
    const x = { ready: date(v.ready), sent: date(v.sent), due: date(v.due), skip: v.skip === true, link: str(v.link, 500), note: str(v.note, 300) };
    if (x.ready || x.sent || x.due || x.skip || x.link || x.note) out[id] = Object.fromEntries(Object.entries(x).filter(([, y]) => y));
  }
  return out;
}

// The trial scorecard: the same checks on Day 0 and at the final review (Blobs "studio-check"). Admin only.
// brand = the 10 brand checks in the order of the SOP, each 0 missing, 1 partly there, 2 done. m = the numbers for the place that gets refreshed.
const PLACES = ['youtube', 'instagram', 'website', 'google'];
const CHECK_KEYS = ['yt_links', 'yt_playlists', 'ig_highlights', 'ig_pins', 'web_button', 'web_proof', 'gbp_details', 'gbp_unreplied'];
// Follow-up numbers (Days 30, 60 and 90): one reading per window, so only windows of the same length get compared.
const REACH_KEYS = ['yt_link_clicks', 'signups', 'sponsor_inquiries', 'profile_visits', 'link_taps', 'dm_inquiries', 'site_visitors', 'site_clicks', 'site_forms', 'gbp_calls', 'gbp_directions', 'gbp_clicks'];
function mergeCheck(old, b) {
  const c = { places: [], useful: '', ...(old || {}) };
  if (Array.isArray(b.places)) c.places = PLACES.filter((p) => b.places.includes(p));
  if (typeof b.useful === 'string') c.useful = str(b.useful, 600).trim();
  if (['day0', 'day14'].includes(b.side)) {
    const s = { brand: Array(10).fill(null), m: {}, ...(c[b.side] || {}) };
    s.date = date(b.date) || s.date || new Date().toISOString().slice(0, 10);
    if (Array.isArray(b.brand)) s.brand = Array.from({ length: 10 }, (_, i) => ([0, 1, 2].includes(b.brand[i]) ? b.brand[i] : null));
    if (Array.isArray(b.why)) s.why = Array.from({ length: 10 }, (_, i) => str(b.why[i] || '', 200).trim()); // what each score is based on
    if (Array.isArray(b.why)) s.why = Array.from({ length: 10 }, (_, i) => str(b.why[i], 200).trim()); // one short reason per brand check
    const m = { ...s.m };
    for (const k of CHECK_KEYS) if (b.m && k in b.m) { const n = num(b.m[k], 1000); if (n == null) delete m[k]; else m[k] = Math.round(n); }
    s.m = m;
    c[b.side] = s;
  }
  // reach = { from, to, m }: saved by its last day; the same last day again updates it, and an emptied one is removed
  const r = b.reach || {}, from = date(r.from), to = date(r.to);
  if (from && to && from <= to) {
    const list = (c.reach || []).filter((x) => x.to !== to), m = { ...((c.reach || []).find((x) => x.to === to) || {}).m };
    for (const k of REACH_KEYS) if (r.m && k in r.m) { const n = num(r.m[k]); if (n == null) delete m[k]; else m[k] = Math.round(n); }
    if (Object.keys(m).length) list.push({ from, to, m });
    c.reach = list.sort((x, y) => x.to.localeCompare(y.to)).slice(-24);
  }
  return c;
}

const LEVELS = ['cold', 'warm', 'full'];
const TRIAL_DAYS = 14;  // new trials only; trials already saved keep their own length
// Creators promised the original 30 days (Morgan, Dec 15)
const TRIAL_DAYS_FOR = { 'harry-na-qczb': 30, 'alexa-melton-jbcs': 30 };
const trialDays = (slug) => TRIAL_DAYS_FOR[slug] || TRIAL_DAYS;
const HOOK = 'https://mksstoryworks.com/api/calendly-webhook';
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function calendly(path, opts = {}) {
  const r = await fetch(`https://api.calendly.com${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${process.env.CALENDLY_TOKEN}`, 'Content-Type': 'application/json' },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Calendly said ${r.status}: ${body.message || body.title || ''} ${JSON.stringify(body.details || '')}`.trim());
  return body;
}

async function calendlyAction(action) {
  if (!process.env.CALENDLY_TOKEN) return json(400, { error: 'Add CALENDLY_TOKEN in Netlify first, then redeploy.' });
  try {
    const me = (await calendly('/users/me')).resource;
    const q = `organization=${encodeURIComponent(me.current_organization)}&user=${encodeURIComponent(me.uri)}&scope=user`;
    const subs = (await calendly(`/webhook_subscriptions?${q}`)).collection || [];
    const ours = subs.filter((s) => s.callback_url === HOOK);
    if (action === 'calendly-status' || ours.length) {
      return json(200, { connected: ours.length > 0, subscriptions: ours.map((s) => ({ state: s.state, events: s.events })) });
    }
    if (!process.env.CALENDLY_WEBHOOK_SIGNING_KEY) return json(400, { error: 'Add CALENDLY_WEBHOOK_SIGNING_KEY in Netlify first.' });
    await calendly('/webhook_subscriptions', {
      method: 'POST',
      body: JSON.stringify({
        url: HOOK,
        events: ['invitee.created'],
        organization: me.current_organization,
        user: me.uri,
        scope: 'user',
        signing_key: process.env.CALENDLY_WEBHOOK_SIGNING_KEY,
      }),
    });
    return json(200, { connected: true, created: true });
  } catch (e) {
    return json(502, { error: String(e.message || e) });
  }
}

export default async (req) => {
  const key = process.env.STUDIO_ADMIN_KEY;
  if (!key || req.headers.get('authorization') !== `Bearer ${key}`) return json(401, { error: 'unauthorized' });
  const levels = getStore('studio-access');
  const contacts = getStore('studio-contacts');

  if (req.method === 'GET') {
    // Every read runs at once (all studios, all stores) instead of one after another:
    // about 250 Blobs reads that used to take 10+ seconds in a row now finish together.
    const opt = (p) => p.catch(() => null);
    const js = (store, key) => opt(getStore(store).get(key, { type: 'json' }));
    const jsNow = (store, key) => opt(getStore(store).get(key, { type: 'json', consistency: 'strong' })); // right after a save
    const txt = (store, key) => opt(getStore(store).get(key));
    const allPeers = js('studio-peerstats', 'all');
    const one = async (slug, s) => {
      const [level, contact, trial, stats, channel, hist, yt, baseline, share, auth, tier, docs, notes, income, all] = await Promise.all([
        txt('studio-access', slug), js('studio-contacts', slug), js('studio-trial', slug), js('studio-stats', slug),
        js('studio-channel', slug), js('studio-history', slug), js('studio-yt-revenue', slug), js('studio-baseline', slug),
        js('studio-share', slug), js('studio-yt-auth', slug), txt('studio-tier', slug), opt(getDocs(slug)),
        txt('studio-notes', slug), js('studio-income', slug), allPeers,
      ]);
      const [results, vidhist, journey, igSaved, goals, shots, check] = await Promise.all([js('studio-results', slug), js('studio-vidhist', slug), js('studio-journey', slug), jsNow('studio-ig', slug), jsNow('studio-goals', slug), jsNow('studio-shots', slug), jsNow('studio-check', slug)]);
      const ig = isIG(s) ? igBench(s, igSaved) : null;
      const h = hist || {}, days = Object.keys(h).sort().slice(-180), peers = all || {};
      return {
        slug,
        name: s.name,
        level: level || s.default,
        kind: s.kind || '',
        contact: ig ? { instagram: s.instagram, ...contact } : contact || null,
        trial: trialOf(s, trial),
        stats: stats || null,
        channel: channel || null,
        bench: ig ? { ...ig, share: share || [] } : {
          baseline: baseline || null,
          history: Object.fromEntries(days.map((d) => [d, h[d]])),
          share: share || [],
          yt: yt ? { last28: yt.last28, baseline: yt.baseline || null, months: yt.months, updated: yt.updated } : null,
          peers: Object.fromEntries((s.peers || []).filter((id) => peers[id]).map((id) => [id, peers[id]])),
        },
        youtube: auth ? { title: auth.title, at: auth.at } : null,
        link: `https://mksstoryworks.com/for/${slug}/`,
        previews: s.preview ? Object.fromEntries(LEVELS.map((l) => [l, `https://mksstoryworks.com/for/${slug}/views/${l}-${s.preview}/`])) : null,
        handle: s.handle || '',
        tier: tier || '',
        docs: docs || {},
        notes: notes || '',
        income: income || [],
        results: results || null,
        vidhist: vidhist || {},
        journey: journey || { items: {} },
        social: ig ? null : igBench({}, igSaved), // a YouTube creator's Instagram numbers, admin only
        goals: goals || [],
        shots: shots || [],
        check: check || null,
        own_steps: ig ? (journey && journey.steps) || s.steps : null,
      };
    };
    const [out, research, ideas, drive, steps, playbook] = await Promise.all([
      Promise.all(Object.entries(studios).map(([slug, s]) => one(slug, s))),
      js('studio-research', 'feed'),
      js('studio-ideas', 'all'),
      driveStatus().catch(() => ({ connected: false })),
      js('studio-journey', STEPS_KEY),
      js('studio-playbook', 'lesson'),
    ]);
    const resources = RESOURCES.map((r) => ({ id: r.id, title: r.title, kind: r.kind, desc: r.desc }));
    return json(200, { studios: out, journey: steps || JOURNEY, journey_default: JOURNEY, research: research || RESEARCH, ideas: ideas || [], playbook: playbook || null, resources, kickoff: KICKOFF, drive, drive_ready: Boolean(process.env.GOOGLE_CLIENT_ID), email_ready: Boolean(process.env.RESEND_API_KEY), calendly_token: Boolean(process.env.CALENDLY_TOKEN) });
  }
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });

  const b = await req.json().catch(() => ({}));
  if (b.action === 'trial') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const trials = getStore('studio-trial');
    if (b.clear) { if (studios[b.slug].trial_start) await trials.setJSON(b.slug, { off: true }); else await trials.delete(b.slug); return json(200, { slug: b.slug, trial: null }); }
    const old = trialOf(studios[b.slug], await trials.get(b.slug, { type: 'json' })) || {};
    const start = b.start ? new Date(b.start) : old.start ? new Date(old.start) : new Date();
    const days = Number(b.days || old.days || trialDays(b.slug));
    if (isNaN(start) || !(days >= 1 && days <= 365)) return json(400, { error: 'check the start date and the number of days' });
    const trial = { start: start.toISOString(), days };
    await trials.setJSON(b.slug, trial);
    await freezeBaseline(b.slug, trial);
    return json(200, { slug: b.slug, trial });
  }
  if (b.action === 'share') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const keys = (Array.isArray(b.keys) ? b.keys : []).filter((k) => /^[a-z_0-9]{2,20}$/.test(k)).slice(0, 20);
    await getStore('studio-share').setJSON(b.slug, keys);
    return json(200, { slug: b.slug, share: keys });
  }
  if (b.action === 'baseline') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    // with a trial: Day 0 = the trial's start; without one ("today"): Day 0 = today's numbers, kept when the trial starts later
    const trial = (await getStore('studio-trial').get(b.slug, { type: 'json' })) || (b.today ? { start: new Date().toISOString() } : null);
    if (!trial) return json(400, { error: 'start a free trial first' });
    await freezeBaseline(b.slug, b.today ? { start: new Date().toISOString() } : trial, true);
    return json(200, { slug: b.slug, baseline: await getStore('studio-baseline').get(b.slug, { type: 'json' }) });
  }
  if (b.action === 'profile') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const c = (await contacts.get(b.slug, { type: 'json' })) || {};
    if (typeof b.instagram === 'string') c.instagram = b.instagram.trim().replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 40);
    if (typeof b.email === 'string') c.email = b.email.trim().slice(0, 120);
    await contacts.setJSON(b.slug, c);
    if (typeof b.notes === 'string') await getStore('studio-notes').set(b.slug, b.notes.slice(0, 20000));
    return json(200, { slug: b.slug, contact: c, notes: (await getStore('studio-notes').get(b.slug)) || '' });
  }
  if (b.action === 'ideas') {
    if (!Array.isArray(b.ideas)) return json(400, { error: 'ideas must be a list' });
    const clean = b.ideas.slice(0, 500).map((i) => ({
      id: String(i.id || '').slice(0, 40), title: String(i.title || '').slice(0, 200), note: String(i.note || '').slice(0, 1000),
      creator: studios[i.creator] ? i.creator : '', status: ['saved', 'assigned', 'scheduled', 'published'].includes(i.status) ? i.status : 'saved',
      source: i.source && typeof i.source === 'object' ? { id: String(i.source.id || '').slice(0, 20), channel: String(i.source.channel || '').slice(0, 80), x: Number(i.source.x) || null } : null,
      created: String(i.created || new Date().toISOString()).slice(0, 30),
      // video plan: type tag, the example it borrows from, and the breakdown (why it worked, how it fits golf)
      type: String(i.type || '').slice(0, 30),
      ex: i.ex && typeof i.ex === 'object' ? { id: String(i.ex.id || '').slice(0, 20), channel: String(i.ex.channel || '').slice(0, 80), title: String(i.ex.title || '').slice(0, 200), x: Number(i.ex.x) || null } : null,
      why_concept: String(i.why_concept || '').slice(0, 2000), why_title: String(i.why_title || '').slice(0, 2000),
      why_thumb: String(i.why_thumb || '').slice(0, 2000), apply: String(i.apply || '').slice(0, 3000),
    })).filter((i) => i.id && i.title);
    await getStore('studio-ideas').setJSON('all', clean);
    return json(200, { ideas: clean });
  }
  if (b.action === 'tier') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const t = ['dfy', 'dwy', 'coach'].includes(b.tier) ? b.tier : '';
    if (t) await getStore('studio-tier').set(b.slug, t); else await getStore('studio-tier').delete(b.slug);
    return json(200, { slug: b.slug, tier: t });
  }
  if (b.action === 'calls') {
    if (!process.env.CALENDLY_TOKEN) return json(200, { calls: null, error: 'Add CALENDLY_TOKEN in Netlify to see your calls here.' });
    try {
      const me = (await calendly('/users/me')).resource;
      const q = `user=${encodeURIComponent(me.uri)}&status=active&sort=start_time:asc&count=40&min_start_time=${encodeURIComponent(new Date(Date.now() - 864e5).toISOString())}`;
      const events = (await calendly(`/scheduled_events?${q}`)).collection || [];
      const calls = await Promise.all(events.slice(0, 40).map(async (e) => {
        const inv = ((await calendly(`/scheduled_events/${e.uri.split('/').pop()}/invitees?count=5`).catch(() => ({}))).collection || [])[0] || {};
        const slug = inv.tracking && studios[inv.tracking.utm_content] ? inv.tracking.utm_content : '';
        return { start: e.start_time, end: e.end_time, title: e.name, who: inv.name || '', email: inv.email || '', slug,
          join: (e.location && (e.location.join_url || e.location.location)) || '', answers: (inv.questions_and_answers || []).map((x) => ({ q: x.question, a: x.answer })) };
      }));
      return json(200, { calls });
    } catch (e) { return json(200, { calls: null, error: String(e.message || e) }); }
  }
  if (b.action === 'research') {
    if (!b.research || !Array.isArray(b.research.items)) return json(400, { error: 'research.items must be a list' });
    await getStore('studio-research').setJSON('feed', b.research);
    return json(200, { ok: true, count: b.research.items.length });
  }
  if (b.action === 'send-doc') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    if (!RESOURCES.some((r) => r.id === b.doc)) return json(400, { error: 'unknown document' });
    if (b.doc === 'kickoff' && isIG(studios[b.slug])) return json(400, { error: 'Their page has no kickoff form.' });
    if (((await levels.get(b.slug)) || studios[b.slug].default) !== 'full') return json(400, { error: 'Move them to Free trial first. The form opens on their page then.' });
    const contact = (await contacts.get(b.slug, { type: 'json' })) || {};
    const mail = await sendDocEmail(contact.email, b.slug, studios[b.slug], b.doc);
    const docs = await getDocs(b.slug);
    docs[b.doc] = docs[b.doc] || {};
    if (mail.sent) { docs[b.doc].sent = new Date().toISOString(); await setDocs(b.slug, docs); }
    return json(mail.sent ? 200 : 400, { slug: b.slug, doc: b.doc, mail, status: docs[b.doc], error: mail.sent ? undefined : `Not sent: ${mail.reason}` });
  }
  if (b.action === 'mark-doc') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    if (!RESOURCES.some((r) => r.id === b.doc)) return json(400, { error: 'unknown document' });
    const docs = await getDocs(b.slug);
    docs[b.doc] = docs[b.doc] || {};
    if (b.on === false) { delete docs[b.doc].sent; delete docs[b.doc].sent_by; }
    else { docs[b.doc].sent = new Date().toISOString(); docs[b.doc].sent_by = 'marked'; }
    await setDocs(b.slug, docs);
    return json(200, { slug: b.slug, doc: b.doc, status: docs[b.doc] });
  }
  if (b.action === 'income') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    if (!Array.isArray(b.items)) return json(400, { error: 'items must be a list' });
    const KINDS = ['speaking', 'coaching', 'sponsors', 'merch', 'memberships', 'products', 'email', 'other'];
    const items = b.items.slice(0, 1000).map((x) => ({
      id: String(x.id || '').slice(0, 20), month: String(x.month || '').slice(0, 7), kind: KINDS.includes(x.kind) ? x.kind : 'other',
      amount: Math.round((Number(x.amount) || 0) * 100) / 100, note: String(x.note || '').slice(0, 120), mks: x.mks === true,
    })).filter((x) => x.id && /^\d{4}-\d{2}$/.test(x.month) && x.amount > 0);
    await getStore('studio-income').setJSON(b.slug, items);
    return json(200, { slug: b.slug, income: items });
  }
  if (b.action === 'results') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const r = cleanResults(b.results || {});
    // fill title and publish time for new videos right away (the hourly check keeps them fresh)
    const need = r.videos.filter((v) => !v.title || !v.published).map((v) => v.id);
    if (need.length && process.env.YOUTUBE_API_KEY) {
      try {
        const j = await (await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${need.join(',')}&key=${process.env.YOUTUBE_API_KEY}`)).json();
        const h = getStore('studio-vidhist'), all = (await h.get(b.slug, { type: 'json' })) || {}, now = new Date().toISOString();
        for (const it of j.items || []) {
          const v = r.videos.find((x) => x.id === it.id); if (!v) continue;
          v.title = v.title || it.snippet.title; v.published = it.snippet.publishedAt;
          (all[it.id] = all[it.id] || []).push([now, +it.statistics.viewCount || 0, +it.statistics.likeCount || 0, +it.statistics.commentCount || 0]);
        }
        await h.setJSON(b.slug, all);
      } catch (e) {}
    }
    await getStore('studio-results').setJSON(b.slug, r);
    return json(200, { slug: b.slug, results: r, vidhist: (await getStore('studio-vidhist').get(b.slug, { type: 'json' })) || {} });
  }
  // original thumbnails: saved once per video, read back only when a page shows them
  if (b.action === 'before-save' || b.action === 'before-get') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    if (!/^[\w-]{11}$/.test(b.id || '')) return json(400, { error: 'unknown video' });
    const B = getStore('studio-before'), key = `${b.slug}/${b.id}`;
    if (b.action === 'before-get') return json(200, { img: (await B.get(key)) || '' });
    if (typeof b.img !== 'string' || b.img.length > 6e5 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(b.img)) return json(400, { error: 'That image could not be saved. Try a JPG or PNG.' });
    await B.set(key, b.img);
    return json(200, { at: new Date().toISOString() });
  }
  // the Lesson note on the Playbook, with the best and worst video it was written about
  if (b.action === 'lesson') {
    if (typeof b.text !== 'string') return json(400, { error: 'text must be a string' });
    const vid = (x) => str(x, 20).replace(/[^\w-]/g, '');
    const note = { text: str(b.text, 2000).trim(), best: vid(b.best), worst: vid(b.worst), at: new Date().toISOString() };
    await getStore('studio-playbook').setJSON('lesson', note);
    return json(200, { playbook: note });
  }
  if (b.action === 'journey') {
    const J = getStore('studio-journey');
    if (!b.slug) {
      const steps = b.reset ? JOURNEY : cleanSteps(b.steps);
      if (!steps.length) return json(400, { error: 'the journey needs at least one step' });
      if (b.reset) await J.delete(STEPS_KEY); else await J.setJSON(STEPS_KEY, steps);
      return json(200, { journey: steps });
    }
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const j = { items: cleanItems(b.items), pause: Math.min(90, Math.max(0, Math.round(Number(b.pause) || 0))) };
    if (isIG(studios[b.slug])) {
      const own = Array.isArray(b.steps) ? cleanSteps(b.steps) : ((await J.get(b.slug, { type: 'json' })) || {}).steps;
      if (Array.isArray(b.steps) && !own.length) return json(400, { error: 'the plan needs at least one step' });
      if (own) j.steps = own;
    }
    await J.setJSON(b.slug, j);
    return json(200, { slug: b.slug, journey: j, own_steps: isIG(studios[b.slug]) ? j.steps || studios[b.slug].steps : null });
  }
  if (b.action === 'check') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    if (b.reach && !(date(b.reach.from) && date(b.reach.to) && b.reach.from <= b.reach.to)) return json(400, { error: 'The numbers need a start date and an end date.' });
    const S = getStore('studio-check');
    const check = mergeCheck(await S.get(b.slug, { type: 'json', consistency: 'strong' }), b);
    await S.setJSON(b.slug, check);
    return json(200, { slug: b.slug, check });
  }
  if (b.action === 'goals') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const goals = cleanGoals(b.goals);
    await getStore('studio-goals').setJSON(b.slug, goals);
    return json(200, { slug: b.slug, goals });
  }
  if (b.action === 'shot-save' || b.action === 'shot-get') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    if (!/^[a-z0-9-]{2,40}$/.test(b.id || '') || !['before', 'after'].includes(b.side)) return json(400, { error: 'unknown screenshot' });
    const S = getStore('studio-shots'), key = `${b.slug}/${b.id}/${b.side}`;
    if (b.action === 'shot-get') return json(200, { img: (await S.get(key)) || '' });
    // strong: the default read can be a minute old, and saving on top of an old list drops the newest entries
    const list = (await S.get(b.slug, { type: 'json', consistency: 'strong' })) || [];
    let it = list.find((x) => x.id === b.id);
    if (b.clear) {
      if (it) delete it[b.side];
      await S.delete(key);
      const left = list.filter((x) => x.before || x.after);
      await S.setJSON(b.slug, left);
      return json(200, { shots: left });
    }
    if (typeof b.img !== 'string' || b.img.length > 9e5 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(b.img)) return json(400, { error: 'That image could not be saved. Try a JPG or PNG.' });
    if (!it) { if (list.length >= 40) return json(400, { error: 'That is the most screenshots one client can have.' }); it = { id: b.id }; list.push(it); }
    if (b.t) it.t = str(b.t, 60).trim();
    if (b.group) it.group = str(b.group, 30).trim();
    await S.set(key, b.img);
    it[b.side] = { date: date(b.date) || new Date().toISOString().slice(0, 10), at: new Date().toISOString() };
    await S.setJSON(b.slug, list);
    return json(200, { shots: list });
  }
  if (b.action === 'ig') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    const d = date(b.date);
    if (!d || d > new Date(Date.now() + 864e5).toISOString().slice(0, 10)) return json(400, { error: 'Pick a date, today or earlier.' });
    const S = getStore('studio-ig'), all = (await S.get(b.slug, { type: 'json', consistency: 'strong' })) || {}, m = cleanIg(b.metrics);
    if (Object.keys(m).length) all[d] = m; else delete all[d];
    await S.setJSON(b.slug, all);
    return json(200, { slug: b.slug, bench: igBench(studios[b.slug], all) });
  }
  if (b.action === 'drive-connect') {
    if (!process.env.GOOGLE_CLIENT_ID) return json(400, { error: 'GOOGLE_CLIENT_ID is missing in Netlify.' });
    return json(200, { url: driveAuthUrl(new URL(req.url).origin), drive: await driveStatus() });
  }
  if (b.action === 'reset-stats') {
    if (!studios[b.slug]) return json(404, { error: 'unknown studio' });
    await getStore('studio-stats').delete(b.slug);
    return json(200, { slug: b.slug, reset: true });
  }
  if (b.action) return calendlyAction(b.action);
  const { slug, level } = b;
  if (!studios[slug]) return json(404, { error: 'unknown studio' });
  if (!LEVELS.includes(level)) return json(400, { error: 'level must be cold, warm or full' });

  let contact = (await contacts.get(slug, { type: 'json' })) || {};
  if (typeof b.email === 'string' && b.email.trim() !== (contact.email || '')) {
    contact = { ...contact, email: b.email.trim() };
    await contacts.setJSON(slug, contact);
  }
  await levels.set(slug, level);
  let trial = trialOf(studios[slug], await getStore('studio-trial').get(slug, { type: 'json' }));
  if (level === 'full' && !trial) {
    trial = { start: new Date().toISOString(), days: trialDays(slug) };
    await getStore('studio-trial').setJSON(slug, trial);
    await freezeBaseline(slug, trial);
  }
  const mail = b.notify ? await sendUnlockEmail(contact.email, slug, studios[slug], level) : { sent: false, reason: 'not asked' };
  return json(200, { slug, level, mail, trial });
};

export const config = { path: '/api/studio-access' };
