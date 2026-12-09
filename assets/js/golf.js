/* =========================================================================
   /golf landing page behaviour: booking links, Netlify audit form, tracking
   ========================================================================= */

/* Paste your scheduling link here (opens in a new tab from booking buttons). */
const BOOKING_URL = 'https://YOUR_BOOKING_URL_HERE';

(function () {
  'use strict';

  var tags = window.MKS_TAGS || {};

  /* ------------------------------------------------- Meta Pixel (if set) -- */
  if (tags.metaPixel) {
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      t = b.createElement(e);
      t.async = true;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', tags.metaPixel);
    window.fbq('track', 'PageView');
  }

  function trackEvent(gaName, gaParams, metaName) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', gaName, gaParams || {});
    }
    if (typeof window.fbq === 'function' && metaName) {
      window.fbq('track', metaName);
    }
  }

  /* ------------------------------------------------------- booking links -- */
  document.querySelectorAll('[data-booking-link]').forEach(function (link) {
    link.setAttribute('href', BOOKING_URL);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.addEventListener('click', function () {
      trackEvent('click_booking', {
        location: link.getAttribute('data-booking-loc') || 'golf'
      }, 'Schedule');
    });
  });

  /* --------------------------------------------------- image placeholders -- */
  document.querySelectorAll('.golf-shot img').forEach(function (img) {
    var box = img.closest('.golf-shot');
    if (!box) return;
    if (img.complete) {
      if (img.naturalWidth > 0) box.classList.add('is-loaded');
      else box.classList.add('is-missing');
    }
    img.addEventListener('load', function () {
      box.classList.add('is-loaded');
      box.classList.remove('is-missing');
    });
    img.addEventListener('error', function () {
      box.classList.add('is-missing');
    });
  });

  /* ---------------------------------------------------- audit form submit -- */
  var form = document.querySelector('form[name="golf-audit"]');
  if (form) {
    var submitBtn = form.querySelector('button[type="submit"]');
    var thanksBox = document.getElementById('golf-audit-thanks');
    var errorBox = document.getElementById('golf-audit-error');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (errorBox) errorBox.hidden = true;
      if (submitBtn) submitBtn.disabled = true;

      var body = new URLSearchParams(new FormData(form)).toString();

      fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body
      })
        .then(function (res) {
          if (!res.ok) throw new Error('Form submission failed');
          form.hidden = true;
          if (thanksBox) thanksBox.hidden = false;
          trackEvent('generate_lead', { form: 'golf_audit' }, 'Lead');
        })
        .catch(function () {
          if (submitBtn) submitBtn.disabled = false;
          if (errorBox) errorBox.hidden = false;
        });
    });
  }
})();
