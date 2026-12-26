// Serves each private studio page at its real URL, at the creator's current access level:
// cold (before booking), warm (after booking) or full (founding month).
// The level lives in Netlify Blobs (store "studio-access"); the calendly-webhook function raises it
// when a booking comes in, and studio-access lets Morgan set it by hand.
// Every level's HTML is built ahead of time into pages.mjs by for/_src/build.py.
import { getStore } from '@netlify/blobs';
import pages from './pages.mjs';
import studios from './studios.mjs';

export default async (req) => {
  const url = new URL(req.url);
  const m = url.pathname.match(/^\/for\/([a-z0-9-]+)\/?$/);
  const slug = m && m[1];
  if (!slug || !pages[slug]) return new Response('Not found', { status: 404 });
  if (!url.pathname.endsWith('/')) return Response.redirect(`${url.origin}/for/${slug}/${url.search}`, 301);

  let level = studios[slug].default;
  try {
    const saved = await getStore('studio-access').get(slug);
    if (saved && pages[slug][saved]) level = saved;
  } catch (e) {
    // Blobs unavailable: fall back to the level in the creator's data file
  }
  return new Response(pages[slug][level], {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Referrer-Policy': 'no-referrer',
    },
  });
};

export const config = { path: ["/for/alexa-melton-jbcs", "/for/alexa-melton-jbcs/", "/for/eric-sim-hqbn", "/for/eric-sim-hqbn/", "/for/evan-thompson-rkvt", "/for/evan-thompson-rkvt/", "/for/genevieve-ling-fwrs", "/for/genevieve-ling-fwrs/", "/for/harry-na-qczb", "/for/harry-na-qczb/", "/for/lily-golf-nbvf", "/for/lily-golf-nbvf/", "/for/luke-kwon-fyxe", "/for/luke-kwon-fyxe/", "/for/madison-pool-hvpx", "/for/madison-pool-hvpx/", "/for/not-a-scratch-golfer-hcpw", "/for/not-a-scratch-golfer-hcpw/", "/for/phillis-meti-qfss", "/for/phillis-meti-qfss/", "/for/ron-chang-tmzh", "/for/ron-chang-tmzh/", "/for/ryan-ruffels-wqzd", "/for/ryan-ruffels-wqzd/", "/for/sabrina-andolpho-pgkw", "/for/sabrina-andolpho-pgkw/", "/for/sam-heung-min-xuwx", "/for/sam-heung-min-xuwx/", "/for/shee-golfs-mxcl", "/for/shee-golfs-mxcl/", "/for/taco-golf-jkkd", "/for/taco-golf-jkkd/", "/for/tooms-golf-vbqe", "/for/tooms-golf-vbqe/"] };
