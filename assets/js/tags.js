/* =========================================================================
   Google tag, consent and conversions.
   IDs come from tag-config.js (written from Netlify env vars). With no IDs
   set, this file does nothing: no tag, no cookie notice.
   ========================================================================= */
(function () {
  'use strict';

  var T = window.MKS_TAGS || {};
  var ids = [T.ga4, T.ads].filter(Boolean);
  if (!ids.length) return;

  var KEY = 'mks-consent';
  var optOut = T.consent === 'opt-out';
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;

  var start = optOut ? 'granted' : 'denied';
  if (saved === 'granted' || saved === 'denied') start = saved;

  gtag('consent', 'default', {
    ad_storage: start,
    ad_user_data: start,
    ad_personalization: start,
    analytics_storage: start,
    wait_for_update: 500
  });
  gtag('set', 'ads_data_redaction', true);
  gtag('js', new Date());
  ids.forEach(function (id) { gtag('config', id); });

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ids[0]);
  document.head.appendChild(s);

  function setConsent(v) {
    try { localStorage.setItem(KEY, v); } catch (e) {}
    gtag('consent', 'update', {
      ad_storage: v, ad_user_data: v, ad_personalization: v, analytics_storage: v
    });
  }

  /* ---------------------------------------------------- cookie notice -- */
  if (!saved) {
    var bar = document.createElement('div');
    bar.className = 'consent';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Cookie notice');
    bar.innerHTML =
      '<p>' + (optOut
        ? 'This site uses cookies from Google to see which pages help people find me. You can turn them off.'
        : 'Can this site use Google cookies to learn which pages help people find me? They stay off unless you say yes.') +
      '</p><div class="consent-btns">' +
      '<button type="button" class="consent-no">Decline</button>' +
      '<button type="button" class="consent-yes">Accept</button></div>';
    var close = function (v) {
      setConsent(v);
      bar.classList.add('gone');
      setTimeout(function () { bar.remove(); }, 400);
    };
    bar.querySelector('.consent-yes').addEventListener('click', function () { close('granted'); });
    bar.querySelector('.consent-no').addEventListener('click', function () { close('denied'); });
    document.body.appendChild(bar);
  }

  /* ------------------------------------------------------ conversions -- */
  // A finished Calendly booking: GA4 event plus the Google Ads conversion.
  window.addEventListener('message', function (e) {
    if (e.origin !== 'https://calendly.com') return;
    if (!e.data || e.data.event !== 'calendly.event_scheduled') return;
    if (T.ga4) gtag('event', 'book_call', { method: 'calendly' });
    if (T.ads && T.adsBookingLabel) {
      gtag('event', 'conversion', { send_to: T.ads + '/' + T.adsBookingLabel });
    }
  });

  // Free audit form: a lead, counted before Netlify takes the POST.
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (T.ga4 && f && f.getAttribute('name') === 'audit') gtag('event', 'generate_lead', { form: 'audit' });
  });

  // Clicks on the email address and on any "Get my free roadmap" button.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a');
    if (!a || !T.ga4) return;
    var href = a.getAttribute('href') || '';
    if (href.indexOf('mailto:') === 0) gtag('event', 'email_click');
    else if (/(^|\/)book(\.html)?$/.test(href)) gtag('event', 'roadmap_click', { link_text: a.textContent.trim().slice(0, 40) });
  });
})();
