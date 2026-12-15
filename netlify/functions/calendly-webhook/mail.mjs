// Copied from for/_src/mail.mjs by for/_src/build.py. Edit it there.
// "You've unlocked more" emails, sent through Resend (resend.com, free up to 3,000 emails a month).
// for/_src/build.py copies this file into the functions that send mail. Edit it here, then rebuild.
//
// Netlify environment variables:
//   RESEND_API_KEY   from resend.com, after mksstoryworks.com is verified there. Without it no email is sent.
//   MAIL_FROM        optional, default "Morgan at MKS Storyworks <studio@mksstoryworks.com>"
//   MAIL_REPLY_TO    optional, where creators' replies go
//   MAIL_BCC         optional, a copy of every unlock email (so you know it went out)

const SITE = 'https://mksstoryworks.com';

// 30-day creators (Harry, Alexa) keep "founding month"; everyone else is on the 14-day free trial
const term = (s) => ((s.trial_days || 30) >= 30 ? 'founding month' : 'free trial');

const COPY = {
  warm: {
    subject: (s) => `${s.first}, your studio page just opened up`,
    kicker: 'Unlocked after booking',
    title: 'Your studio page just opened up',
    body: (s) => [
      `Thanks for booking a call, ${s.first}. I've opened the next part of your studio page so you can look around before we talk.`,
      `You can now see your series plan, three video ideas built on what already works on your channel, the numbers for every video, your full brand audit and your first ${s.trial_days || 30} days, step by step.`,
      "It's the same link as before. Open it again and everything new is there.",
    ],
    cta: 'Open your studio page',
  },
  full: {
    subject: (s) => `${s.first}, your ${term(s)} starts now`,
    kicker: (s) => term(s)[0].toUpperCase() + term(s).slice(1),
    title: 'Everything is open',
    body: (s) => [
      `Welcome in, ${s.first}. Your ${term(s)} has started and every part of your studio page is now open.`,
      term(s) === 'free trial'
        ? 'That includes the full 90-day plan, your earnings tracker and your trial files as they land: the brand deck, the performance report and the 90-day calendar.'
        : 'That includes the full 90-day plan, your money plan and earnings tracker, and your handoff files: the brand deck, the series kit, on-screen graphics and the 90-day calendar.',
      'This page is where we work from now on. I update it as we go, so keep the link close.',
    ],
    cta: 'Open your studio page',
  },
};

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function unlockEmail(slug, studio, level) {
  const c = COPY[level];
  if (!c) return null;
  const url = `${SITE}/for/${slug}/`;
  const hero = `${SITE}/for/${slug}/img/hero.jpg`;
  const paras = c.body(studio);
  const html = `<!doctype html><html><body style="margin:0;background:#0c0c0d;padding:32px 12px;font-family:'Inter Tight',Helvetica,Arial,sans-serif;color:#e9e9e6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#17181b;border:1px solid #2a2b30;border-radius:18px;overflow:hidden">
<tr><td><a href="${url}"><img src="${hero}" width="560" alt="" style="display:block;width:100%;height:auto;max-height:260px;object-fit:cover;border:0"></a></td></tr>
<tr><td style="padding:30px 32px 8px">
<div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#78b795;font-weight:600">${esc(typeof c.kicker === 'function' ? c.kicker(studio) : c.kicker)}</div>
<h1 style="margin:10px 0 18px;font-family:Newsreader,Georgia,'Times New Roman',serif;font-weight:400;font-size:30px;line-height:1.15;color:#fff">${esc(c.title)}</h1>
${paras.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#c9cac6">${esc(p)}</p>`).join('\n')}
</td></tr>
<tr><td style="padding:8px 32px 30px"><a href="${url}" style="display:inline-block;background:#78b795;color:#0c0c0d;text-decoration:none;font-weight:600;font-size:15px;padding:13px 22px;border-radius:999px">${esc(c.cta)}</a></td></tr>
<tr><td style="padding:18px 32px 26px;border-top:1px solid #2a2b30;font-size:13px;line-height:1.5;color:#8d8e8a">Morgan<br>MKS Storyworks<br><span style="color:#6b6c68">This link is private to you. Please don't share it publicly.</span></td></tr>
</table></td></tr></table></body></html>`;
  const text = `${c.title}\n\n${paras.join('\n\n')}\n\n${c.cta}: ${url}\n\nMorgan\nMKS Storyworks`;
  return { subject: c.subject(studio), html, text };
}

// Sends the unlock email. Returns {sent: true} or {sent: false, reason}. Never throws.
export async function sendUnlockEmail(to, slug, studio, level) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { sent: false, reason: 'RESEND_API_KEY not set' };
  if (!to) return { sent: false, reason: 'no email on file' };
  const msg = unlockEmail(slug, studio, level);
  if (!msg) return { sent: false, reason: 'no email for this level' };
  const body = {
    from: process.env.MAIL_FROM || 'Morgan at MKS Storyworks <studio@mksstoryworks.com>',
    to: [to],
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
  };
  if (process.env.MAIL_REPLY_TO) body.reply_to = process.env.MAIL_REPLY_TO;
  if (process.env.MAIL_BCC) body.bcc = [process.env.MAIL_BCC];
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
