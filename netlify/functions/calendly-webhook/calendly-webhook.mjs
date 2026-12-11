// Calendly "invitee.created" webhook: when someone books through a studio page's Book a call link
// (utm_content = the studio's slug), that studio moves from cold to warm (after booking).
// It never lowers a level. It saves the booker's name and email (store "studio-contacts") and sends
// them the "your studio page just opened up" email (mail.mjs, needs RESEND_API_KEY).
// Needs CALENDLY_WEBHOOK_SIGNING_KEY in Netlify environment variables.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import studios from './studios.mjs';
import { sendUnlockEmail } from './mail.mjs';

const RANK = { cold: 0, warm: 1, full: 2 };

function verified(raw, header, key) {
  // header looks like "t=1700000000,v1=hexsignature"
  const parts = Object.fromEntries((header || '').split(',').map((p) => p.split('=')));
  if (!parts.t || !parts.v1 || !key) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false; // 5-minute replay window
  const want = Buffer.from(createHmac('sha256', key).update(`${parts.t}.${raw}`).digest('hex'));
  const got = Buffer.from(parts.v1);
  return want.length === got.length && timingSafeEqual(want, got);
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const raw = await req.text();
  if (!verified(raw, req.headers.get('calendly-webhook-signature'), process.env.CALENDLY_WEBHOOK_SIGNING_KEY)) {
    return new Response('Bad signature', { status: 401 });
  }
  const body = JSON.parse(raw);
  if (body.event !== 'invitee.created') return new Response('Ignored', { status: 200 });
  const slug = body.payload && body.payload.tracking && body.payload.tracking.utm_content;
  if (!slug || !studios[slug]) return new Response('No studio on this booking', { status: 200 });

  const store = getStore('studio-access');
  const now = (await store.get(slug)) || studios[slug].default;
  const level = RANK[now] < RANK.warm ? 'warm' : now;
  const p = body.payload || {};
  await getStore('studio-contacts').setJSON(slug, { email: p.email || '', name: p.name || '', booked: new Date().toISOString() });
  let mail = { sent: false, reason: 'level unchanged' };
  if (level !== now) {
    await store.set(slug, level);
    mail = await sendUnlockEmail(p.email, slug, studios[slug], level);
  }
  return new Response(JSON.stringify({ slug, level, mail }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

export const config = { path: '/api/calendly-webhook' };
