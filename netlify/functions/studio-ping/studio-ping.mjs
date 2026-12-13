// Page activity for studio pages, shown on the admin page. Cookie-free and anonymous:
// per studio it keeps counts and a short visit log (start time, phone or desktop, time on page,
// tabs opened, clicks by kind). A visit id is random and lives only in the visitor's sessionStorage.
// Never names, IP addresses or locations.
//   POST /api/studio-ping {s, v, e: "open" | "tab" | "click" | "time", t?, k?, sec?, m?}
import { getStore } from '@netlify/blobs';
import studios from './studios.mjs';

const TABS = ['overview', 'kickoff', 'resources', 'performance', 'schedule', 'earnings'];
const CLICKS = ['book', 'video', 'file'];
const KEEP = 60; // visits kept per studio
const ok = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export default async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  let b = {};
  try { b = JSON.parse(await req.text()); } catch (e) { return ok(); }
  if (!studios[b.s] || !/^[a-z0-9]{8,16}$/.test(String(b.v || ''))) return ok();
  if (b.e === 'tab' && !TABS.includes(b.t)) return ok();
  if (b.e === 'click' && !CLICKS.includes(b.k)) return ok();
  if (!['open', 'tab', 'click', 'time'].includes(b.e)) return ok();

  const store = getStore('studio-stats');
  const now = new Date().toISOString(), day = now.slice(0, 10);
  const st = (await store.get(b.s, { type: 'json' })) || {};
  st.opens = st.opens || 0; st.book = st.book || 0; st.tabs = st.tabs || {}; st.days = st.days || {}; st.visits = st.visits || [];
  let v = st.visits.find((x) => x.v === b.v);
  if (!v && b.e !== 'open') {
    // A tab, click or time ping from a visit we haven't logged: its open ping was lost or raced
    // this one, so count the open here. A later open ping for the same visit is then ignored.
    v = { v: b.v, start: now, dev: b.m === 'phone' ? 'phone' : 'desktop', tabs: [], sec: 0, clicks: {} }; st.visits.push(v);
    st.opens += 1; st.first = st.first || now; st.last = now;
    st.days[day] = (st.days[day] || 0) + 1;
  }

  if (b.e === 'open') {
    if (v) return ok(); // already counted
    st.opens += 1; st.first = st.first || now; st.last = now;
    st.days[day] = (st.days[day] || 0) + 1;
    st.days = Object.fromEntries(Object.keys(st.days).sort().slice(-120).map((d) => [d, st.days[d]]));
    st.visits.push({ v: b.v, start: now, dev: b.m === 'phone' ? 'phone' : 'desktop', tabs: [], sec: 0, clicks: {} });
  } else if (b.e === 'tab') {
    if (!v.tabs.includes(b.t)) { v.tabs.push(b.t); st.tabs[b.t] = (st.tabs[b.t] || 0) + 1; }
    st.last = now;
  } else if (b.e === 'click') {
    v.clicks[b.k] = (v.clicks[b.k] || 0) + 1;
    if (b.k === 'book') { st.book += 1; st.last_book = now; }
  } else if (b.e === 'time') {
    const sec = Math.max(0, Math.min(4 * 3600, Math.round(Number(b.sec) || 0)));
    v.sec = Math.max(v.sec || 0, sec);
  }
  st.visits = st.visits.slice(-KEEP);
  await store.setJSON(b.s, st);
  return ok();
};

export const config = { path: '/api/studio-ping' };
