// Morgan's switch for a studio's access level, for example to open the founding month:
//   POST /api/studio-access   body {"slug":"alexa-melton-jbcs","level":"full"}
//   header Authorization: Bearer <STUDIO_ADMIN_KEY>
// GET /api/studio-access?s=<slug> with the same header returns the current level.
import { getStore } from '@netlify/blobs';
import studios from './studios.mjs';

const LEVELS = ['cold', 'warm', 'full'];
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default async (req) => {
  const key = process.env.STUDIO_ADMIN_KEY;
  if (!key || req.headers.get('authorization') !== `Bearer ${key}`) return json(401, { error: 'unauthorized' });
  const store = getStore('studio-access');
  if (req.method === 'GET') {
    const slug = new URL(req.url).searchParams.get('s');
    if (!studios[slug]) return json(404, { error: 'unknown studio' });
    return json(200, { slug, level: (await store.get(slug)) || studios[slug].default });
  }
  if (req.method !== 'POST') return json(405, { error: 'method not allowed' });
  const { slug, level } = await req.json().catch(() => ({}));
  if (!studios[slug]) return json(404, { error: 'unknown studio' });
  if (!LEVELS.includes(level)) return json(400, { error: 'level must be cold, warm or full' });
  await store.set(slug, level);
  return json(200, { slug, level });
};

export const config = { path: '/api/studio-access' };
