// Page activity for studio pages, shown on the admin page. Cookie-free and anonymous:
// it stores counts per studio (opens, tabs viewed, Book a call clicks), never who or where.
//   POST /api/studio-ping {s: "<slug>-<code>", e: "open" | "tab" | "book", t?: "<tab>"}
import { getStore } from '@netlify/blobs';
import studios from './studios.mjs';

const TABS = ['overview', 'resources', 'performance', 'schedule', 'earnings'];
const ok = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export default async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const b = await req.json().catch(() => ({}));
  if (!studios[b.s] || !['open', 'tab', 'book'].includes(b.e)) return ok();
  if (b.e === 'tab' && !TABS.includes(b.t)) return ok();
  const store = getStore('studio-stats');
  const now = new Date().toISOString(), day = now.slice(0, 10);
  const st = (await store.get(b.s, { type: 'json' })) || { opens: 0, book: 0, tabs: {}, days: {} };
  if (b.e === 'open') {
    st.opens += 1; st.first = st.first || now; st.last = now;
    st.days[day] = (st.days[day] || 0) + 1;
    const keep = Object.keys(st.days).sort().slice(-120); st.days = Object.fromEntries(keep.map((k) => [k, st.days[k]]));
  } else if (b.e === 'tab') {
    st.tabs[b.t] = (st.tabs[b.t] || 0) + 1;
  } else {
    st.book += 1; st.last_book = now;
  }
  await store.setJSON(b.s, st);
  return ok();
};

export const config = { path: '/api/studio-ping' };
