/* =========================================================================
   /golf landing page behaviour: booking links, Netlify audit form, tracking
   ========================================================================= */

/* Paste your scheduling link here (opens in a new tab from booking buttons). */
const BOOKING_URL = 'https://calendly.com/morgan-mksstoryworks/20min?utm_source=golf-page';

(function () {
  'use strict';

  /* The Meta pixel itself is loaded by tags.js, only after cookie consent. */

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

  /* ------------------------------------------- looping clips: play on view -- */
  var loops = document.querySelectorAll('video.golf-loop');
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  loops.forEach(function (v) {
    if (still || !('IntersectionObserver' in window)) {
      v.controls = true;
      v.preload = 'metadata';
      return;
    }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          var p = v.play();
          if (p && p.catch) p.catch(function () { v.controls = true; });
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.35 }).observe(v);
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
          if (thanksBox) {
            thanksBox.hidden = false;
            thanksBox.setAttribute('tabindex', '-1');
            thanksBox.focus({ preventScroll: true });
            thanksBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          trackEvent('generate_lead', { form: 'golf_audit' }, 'Lead');
        })
        .catch(function () {
          if (submitBtn) submitBtn.disabled = false;
          if (errorBox) errorBox.hidden = false;
        });
    });
  }
})();
