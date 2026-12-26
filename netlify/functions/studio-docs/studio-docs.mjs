// The kickoff form and file uploads on a creator's studio page (founding month only).
// The private page link is the key, like the page itself. No cookies.
//
//   GET  /api/studio-docs?s=<slug>                         saved answers, uploaded file names, status
//   POST /api/studio-docs {s, action: "open", doc}         the creator opened the form (status Opened)
//   POST /api/studio-docs {s, action: "save", answers}     autosave while they type
//   POST /api/studio-docs {s, action: "submit", answers}   "Send to Morgan" (status Received, emails Morgan)
//   POST /api/studio-docs {s, action: "upload", name, type, size}   returns a Google Drive upload URL
//   POST /api/studio-docs {s, action: "uploaded", id}      records a finished upload (status Received)
//   POST /api/studio-docs {s, action: "link", url}         a Drive or Dropbox folder link instead of uploads
//   POST /api/studio-docs {s, action: "none", on}          "I have nothing to upload" (status Received)
//   GET  /api/studio-docs?s=<slug>&what=income             income Morgan logged in admin, summed by month, for the Money chart
//   GET  /api/studio-docs/drive-callback                   Google sends Morgan back here after Connect Google Drive
import { getStore } from '@netlify/blobs';
import studios from './studios.mjs';
import KICKOFF from './kickoff.mjs';
import { getDocs, setDocs, alertMorgan, creatorFolder, startUpload, fileInfo, driveFinish, driveStateOk, driveStatus } from './docs.mjs';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const html = (title, body) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0c0d;color:#f1efe9;font:16px/1.5 system-ui,sans-serif"><div style="max-width:420px;padding:32px;text-align:center"><h1 style="font-weight:500;font-size:26px">${title}</h1><p style="color:#9a978f">${body}</p><p><a style="color:#78b795" href="/for/studio-admin/#settings">Back to the admin page</a></p></div>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

const QIDS = new Map(KICKOFF.sections.flatMap((s) => s.qs.map((q) => [q.id, q])));
const MAX_FILE = 10 * 1024 ** 3; // 10 GB
const now = () => new Date().toISOString();

function clean(answers) {
  const out = {};
  for (const [id, v] of Object.entries(answers || {})) {
    const q = QIDS.get(id);
    if (!q) continue;
    if (q.type === 'multi') {
      const arr = (Array.isArray(v) ? v : []).map((x) => String(x).slice(0, 200)).slice(0, 12);
      if (arr.length) out[id] = arr;
    } else if (typeof v === 'string' && v.trim()) out[id] = v.slice(0, 5000);
  }
  return out;
}

async function level(slug) {
  try { return (await getStore('studio-access').get(slug)) || studios[slug].default; } catch (e) { return studios[slug].default; }
}

export default async (req) => {
  const url = new URL(req.url);

  if (url.pathname.endsWith('/drive-callback')) {
    if (!driveStateOk(url.searchParams.get('state'))) return html('Link expired', 'Press Connect Google Drive on the admin page again.');
    if (url.searchParams.get('error')) return html('Not connected', 'Google Drive was not connected. You can try again any time.');
    try {
      const email = await driveFinish(url.origin, url.searchParams.get('code'));
      return html('Google Drive connected', `Creator uploads will land in "MKS Creator Uploads" in ${email || 'your Drive'}.`);
    } catch (e) { return html('Something went wrong', String(e.message || e).slice(0, 200)); }
  }

  let b = {};
  if (req.method === 'GET') b = { s: url.searchParams.get('s'), action: url.searchParams.get('what') === 'income' ? 'income' : 'get' };
  else if (req.method === 'POST') b = await req.json().catch(() => ({}));
  else return json({ error: 'method not allowed' }, 405);

  const slug = b.s, studio = studios[slug];
  if (!studio) return json({ error: 'not found' }, 404);
  if ((await level(slug)) !== 'full') return json({ error: 'The kickoff form opens with your founding month.' }, 403);
  if (b.action === 'income') {
    if (studio.kind === 'instagram') return json({ months: {} }); // their page has no Money tab: logged income stays in the admin
    const list = (await getStore('studio-income').get(slug, { type: 'json' }).catch(() => null)) || [];
    const months = {};
    for (const x of list) { const m = (months[x.month] = months[x.month] || {}); m[x.kind] = (m[x.kind] || 0) + x.amount; }
    return json({ months });
  }
  const docs = await getDocs(slug);
  const k = (docs.kickoff = docs.kickoff || {}), a = (docs.assets = docs.assets || {});

  if (b.action === 'get') {
    const d = await driveStatus();
    return json({
      kickoff: { answers: k.answers || {}, saved: k.saved || null, received: k.received || null },
      assets: { files: (a.files || []).map((f) => ({ name: f.name, size: f.size, at: f.at })), link: a.link || '', none: a.none || null, received: a.received || null },
      uploads: d.connected,
    });
  }
  if (b.action === 'open') {
    const doc = b.doc === 'assets' ? a : k;
    if (!doc.opened) { doc.opened = now(); await setDocs(slug, docs); }
    return json({ ok: true });
  }
  if (b.action === 'save' || b.action === 'submit') {
    k.answers = clean(b.answers);
    k.saved = now();
    k.opened = k.opened || k.saved;
    const first = b.action === 'submit' && !k.received;
    if (b.action === 'submit') k.received = k.saved;
    await setDocs(slug, docs);
    if (b.action === 'submit') {
      const n = Object.keys(k.answers).length, total = QIDS.size;
      await alertMorgan(slug, studio, first ? 'sent their kickoff form' : 'updated their kickoff form', [`${n} of ${total} questions answered`]);
    }
    return json({ ok: true, saved: k.saved, received: k.received || null });
  }
  if (b.action === 'link') {
    const link = String(b.url || '').trim().slice(0, 500);
    if (link && !/^https:\/\//.test(link)) return json({ error: 'Paste a link that starts with https://' }, 400);
    a.link = link; a.opened = a.opened || now();
    if (link && !a.received) a.received = now();
    await setDocs(slug, docs);
    if (link) await alertMorgan(slug, studio, 'shared a folder link', [link]);
    return json({ ok: true, link });
  }
  if (b.action === 'none') {
    a.none = b.on ? now() : null; a.opened = a.opened || now();
    if (b.on && !a.received) a.received = now();
    await setDocs(slug, docs);
    if (b.on) await alertMorgan(slug, studio, 'has nothing to upload', ['They pressed "I have nothing to upload".']);
    return json({ ok: true, none: a.none });
  }
  if (b.action === 'upload') {
    const size = Number(b.size), name = String(b.name || 'file').replace(/[\\/\u0000-\u001f]/g, ' ').slice(0, 200);
    if (!(size > 0 && size <= MAX_FILE)) return json({ error: 'Files up to 10 GB each.' }, 400);
    try {
      const f = await creatorFolder(slug, studio);
      const upload = await startUpload(url.origin, f.id, name, String(b.type || '').slice(0, 100), size);
      if (!upload) throw new Error('no upload URL');
      return json({ upload });
    } catch (e) {
      return json({ error: 'Uploads are not switched on yet. Please paste a folder link below instead.', detail: String(e.message || e).slice(0, 200) }, 503);
    }
  }
  if (b.action === 'uploaded') {
    try {
      const f = await fileInfo(String(b.id || ''));
      if (!a.folder || !(f.parents || []).includes(a.folder.id)) return json({ error: 'unknown file' }, 400);
      a.files = a.files || [];
      if (!a.files.some((x) => x.id === f.id)) a.files.push({ id: f.id, name: f.name, size: Number(f.size) || 0, type: f.mimeType, link: f.webViewLink, at: now() });
      a.opened = a.opened || now(); a.none = null;
      const alertNow = !a.alerted || Date.now() - new Date(a.alerted) > 15 * 60 * 1000; // one alert per batch of uploads
      if (!a.received) a.received = now();
      if (alertNow) a.alerted = now();
      await setDocs(slug, docs);
      if (alertNow) await alertMorgan(slug, studio, 'uploaded files', [f.name, `Folder: ${a.folder.link}`]);
      return json({ ok: true, file: { name: f.name, size: Number(f.size) || 0 } });
    } catch (e) { return json({ error: 'Could not check the upload.' }, 502); }
  }
  return json({ error: 'unknown action' }, 400);
};

export const config = { path: ['/api/studio-docs', '/api/studio-docs/drive-callback'] };
