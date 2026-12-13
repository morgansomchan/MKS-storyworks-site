// Copied from for/_src/docs.mjs by for/_src/build.py. Edit it there.
// Client resources: the documents Morgan sends to a creator from the admin page, and the
// shared helpers for the kickoff form and file uploads.
// for/_src/build.py copies this file (and kickoff.json as kickoff.mjs) into the studio-docs and
// studio-access functions. Edit it here, then rebuild.
//
// Status per creator lives in Netlify Blobs store "studio-docs", key = studio slug:
//   { kickoff: {sent, opened, saved, received, answers}, assets: {sent, opened, received, files: [...], link} }
//
// Netlify environment variables:
//   RESEND_API_KEY          sends the "your kickoff form is ready" emails and the alerts to Morgan
//   MAIL_ALERT_TO           optional, where "Alexa sent her kickoff form" alerts go (falls back to MAIL_REPLY_TO, then MAIL_BCC)
//   GOOGLE_CLIENT_ID/SECRET the same Google OAuth client as Connect YouTube. Morgan connects her Drive once
//                           from the admin page (Settings, Connect Google Drive); uploads land in
//                           "MKS Creator Uploads/<creator>" in her Drive. Scope drive.file: the site can only
//                           see the folders and files it made itself.
import { getStore } from '@netlify/blobs';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const SITE = 'https://mksstoryworks.com';

// The library on the admin page. "tab" is where the creator fills it in on their studio page.
export const RESOURCES = [
  {
    id: 'kickoff',
    title: 'Kickoff questionnaire',
    kind: 'Form on their studio page',
    desc: 'Goal, viewers, brand, look, series, money and access. About 10 minutes. Answers save as they type and show up here.',
    anchor: 'kickoff',
    subject: (s) => `${s.first}, one thing before our kickoff`,
    kicker: 'Before our kickoff',
    title_email: 'Your kickoff form is ready',
    body: (s) => [
      `Hi ${s.first}, before our kickoff call I'd love to know a bit more about you, your viewers and where you want the channel to go.`,
      "It's a short form on your studio page. It takes about 10 minutes, it saves as you type, and short answers are perfect. Skip anything that doesn't fit.",
      'Thanks! It makes our call twice as useful.',
    ],
    cta: 'Open the kickoff form',
  },
  {
    id: 'assets',
    title: 'Brand files upload',
    kind: 'Upload on their studio page',
    desc: 'Logos, fonts, photos, partner assets, media kit, raw clips. Files go straight to their folder in your Google Drive.',
    anchor: 'kickoff-files',
    subject: (s) => `${s.first}, a spot for your logo, photos and clips`,
    kicker: 'Your files',
    title_email: 'Send me your brand files',
    body: (s) => [
      `Hi ${s.first}, to start on your logo, banner and graphics I need whatever you already have: logo files, fonts or colors, 5 to 10 photos of you, partner brand assets, your media kit and a few raw clips.`,
      'There is an upload box on your studio page. Drop the files in and they come straight to me. Big video files are fine. If they already live in a Drive or Dropbox folder, you can paste that link instead.',
    ],
    cta: 'Upload your files',
  },
];
export const RES = Object.fromEntries(RESOURCES.map((r) => [r.id, r]));

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function getDocs(slug) {
  return (await getStore('studio-docs').get(slug, { type: 'json' })) || {};
}
export async function setDocs(slug, docs) {
  await getStore('studio-docs').setJSON(slug, docs);
}

// ---------- email ----------
async function send(body) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { sent: false, reason: 'RESEND_API_KEY not set' };
  body.from = process.env.MAIL_FROM || 'Morgan at MKS Storyworks <studio@mksstoryworks.com>';
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return r.ok ? { sent: true } : { sent: false, reason: `Resend said ${r.status}: ${(await r.text()).slice(0, 200)}` };
  } catch (e) {
    return { sent: false, reason: String(e).slice(0, 200) };
  }
}

export function docEmail(slug, studio, doc) {
  const r = RES[doc];
  const url = `${SITE}/for/${slug}/?doc=${doc}#${r.anchor === 'kickoff-files' ? 'kickoff' : r.anchor}`;
  const hero = `${SITE}/for/${slug}/img/hero.jpg`;
  const paras = r.body(studio);
  const html = `<!doctype html><html><body style="margin:0;background:#0c0c0d;padding:32px 12px;font-family:'Inter Tight',Helvetica,Arial,sans-serif;color:#e9e9e6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#17181b;border:1px solid #2a2b30;border-radius:18px;overflow:hidden">
<tr><td><a href="${url}"><img src="${hero}" width="560" alt="" style="display:block;width:100%;height:auto;max-height:220px;object-fit:cover;border:0"></a></td></tr>
<tr><td style="padding:30px 32px 8px">
<div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#78b795;font-weight:600">${esc(r.kicker)}</div>
<h1 style="margin:10px 0 18px;font-family:Newsreader,Georgia,'Times New Roman',serif;font-weight:400;font-size:30px;line-height:1.15;color:#fff">${esc(r.title_email)}</h1>
${paras.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#c9cac6">${esc(p)}</p>`).join('\n')}
</td></tr>
<tr><td style="padding:8px 32px 30px"><a href="${url}" style="display:inline-block;background:#78b795;color:#0c0c0d;text-decoration:none;font-weight:600;font-size:15px;padding:13px 22px;border-radius:999px">${esc(r.cta)}</a></td></tr>
<tr><td style="padding:18px 32px 26px;border-top:1px solid #2a2b30;font-size:13px;line-height:1.5;color:#8d8e8a">Morgan<br>MKS Storyworks<br><span style="color:#6b6c68">This link is private to you. Please don't share it publicly.</span></td></tr>
</table></td></tr></table></body></html>`;
  const text = `${r.title_email}\n\n${paras.join('\n\n')}\n\n${r.cta}: ${url}\n\nMorgan\nMKS Storyworks`;
  return { subject: r.subject(studio), html, text };
}

export async function sendDocEmail(to, slug, studio, doc) {
  if (!to) return { sent: false, reason: 'no email on file' };
  if (!RES[doc]) return { sent: false, reason: 'unknown document' };
  const m = docEmail(slug, studio, doc);
  const body = { to: [to], subject: m.subject, html: m.html, text: m.text };
  if (process.env.MAIL_REPLY_TO) body.reply_to = process.env.MAIL_REPLY_TO;
  return send(body);
}

// A short note to Morgan when a creator sends the form or uploads files.
export async function alertMorgan(slug, studio, what, lines = []) {
  const to = process.env.MAIL_ALERT_TO || process.env.MAILER_ALERT_TO || process.env.MAIL_REPLY_TO || process.env.MAIL_BCC;
  if (!to) return { sent: false, reason: 'no MAIL_ALERT_TO' };
  const admin = `${SITE}/for/studio-admin/#c/${slug}`;
  const text = `${studio.name} ${what}.\n\n${lines.join('\n')}\n\nOpen in admin: ${admin}`;
  const html = `<div style="font:15px/1.6 Helvetica,Arial,sans-serif;color:#222"><p><b>${esc(studio.name)}</b> ${esc(what)}.</p>${lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}<p><a href="${admin}">Open ${esc(studio.first)} in the admin page</a></p></div>`;
  return send({ to: [to], subject: `${studio.name} ${what}`, html, text });
}

// ---------- Google Drive (Morgan's account, scope drive.file) ----------
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const sign = (v) => createHmac('sha256', process.env.STUDIO_ADMIN_KEY || 'x').update(v).digest('base64url');

export function driveAuthUrl(origin) {
  const v = `drive.${Date.now()}.${randomBytes(6).toString('hex')}`;
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: `${origin}/api/studio-docs/drive-callback`, response_type: 'code',
    scope: DRIVE_SCOPE + ' openid email', access_type: 'offline', prompt: 'consent select_account', state: `${v}.${sign(v)}`,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}
export function driveStateOk(state) {
  const i = (state || '').lastIndexOf('.');
  if (i < 0) return false;
  const v = state.slice(0, i), a = Buffer.from(state.slice(i + 1)), b = Buffer.from(sign(v));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  return v.startsWith('drive.') && Date.now() - +v.split('.')[1] < 30 * 60 * 1000;
}

async function oauth(body) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, ...body }),
  });
  return r.json();
}

export async function driveFinish(origin, code) {
  const t = await oauth({ grant_type: 'authorization_code', code, redirect_uri: `${origin}/api/studio-docs/drive-callback` });
  if (!t.refresh_token) throw new Error(t.error_description || t.error || 'Google sent no refresh token');
  let email = '';
  try { email = JSON.parse(Buffer.from(t.id_token.split('.')[1], 'base64url')).email || ''; } catch (e) {}
  await getStore('studio-drive').setJSON('auth', { refresh: t.refresh_token, email, at: new Date().toISOString() });
  return email;
}

export async function driveStatus() {
  const a = await getStore('studio-drive').get('auth', { type: 'json' }).catch(() => null);
  const root = await getStore('studio-drive').get('root', { type: 'json' }).catch(() => null);
  return a ? { connected: true, email: a.email, at: a.at, root: root ? `https://drive.google.com/drive/folders/${root.id}` : '' } : { connected: false };
}

let cached = null;
async function driveToken() {
  if (cached && cached.exp > Date.now() + 60e3) return cached.token;
  const a = await getStore('studio-drive').get('auth', { type: 'json' });
  if (!a) throw new Error('Google Drive is not connected');
  const t = await oauth({ grant_type: 'refresh_token', refresh_token: a.refresh });
  if (!t.access_token) throw new Error(t.error_description || t.error || 'Drive sign-in expired');
  cached = { token: t.access_token, exp: Date.now() + (t.expires_in || 3000) * 1000 };
  return cached.token;
}

async function drive(path, opts = {}) {
  const r = await fetch(`https://www.googleapis.com${path}`, {
    ...opts, headers: { Authorization: `Bearer ${await driveToken()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  if (!r.ok) throw new Error(`Drive said ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

async function folder(name, parent) {
  const r = await drive('/drive/v3/files?fields=id,webViewLink', {
    method: 'POST', body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', ...(parent ? { parents: [parent] } : {}) }),
  });
  return r.json();
}

// The creator's folder, made the first time they upload: "MKS Creator Uploads/<Name>".
export async function creatorFolder(slug, studio) {
  const st = getStore('studio-drive');
  let root = await st.get('root', { type: 'json' });
  if (!root) { root = await folder('MKS Creator Uploads'); await st.setJSON('root', root); }
  const docs = await getDocs(slug);
  docs.assets = docs.assets || {};
  if (!docs.assets.folder) {
    const f = await folder(studio.name, root.id);
    docs.assets.folder = { id: f.id, link: f.webViewLink || `https://drive.google.com/drive/folders/${f.id}` };
    await setDocs(slug, docs);
  }
  return docs.assets.folder;
}

// Starts a resumable upload straight from the creator's browser to Drive (no 6 MB function limit).
// Returns the session URL the browser PUTs the file to.
export async function startUpload(origin, folderId, name, type, size) {
  const r = await drive('/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,webViewLink,parents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type || 'application/octet-stream', 'X-Upload-Content-Length': String(size), Origin: origin },
    body: JSON.stringify({ name, parents: [folderId] }),
  });
  return r.headers.get('location');
}

export async function fileInfo(id) {
  return (await drive(`/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,size,mimeType,parents,webViewLink,createdTime`)).json();
}
