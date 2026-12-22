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
  Array.prototype.forEach.call(document.querySelectorAll('form[name="golf-audit"]'), function (form) {
    var submitBtn = form.querySelector('button[type="submit"]');
    var thanksBox = document.getElementById(form.getAttribute('data-thanks'));
    var errorBox = document.getElementById(form.getAttribute('data-error'));
    var ch = form.querySelector('input[name="channel"]');
    if (ch) {  /* accept youtube.com/@name or @name without https:// */
      ch.type = 'text';
      ch.addEventListener('blur', function () {
        var v = ch.value.trim();
        if (/^@/.test(v)) v = 'https://www.youtube.com/' + v;
        else if (v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
        ch.value = v;
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (ch) ch.dispatchEvent(new Event('blur'));
      if (!form.reportValidity()) return;  /* channel was only spaces */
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
          trackEvent('generate_lead', { form: form.classList.contains('gh-form') ? 'golf_audit_hero' : 'golf_audit' }, 'Lead');
        })
        .catch(function () {
          if (submitBtn) submitBtn.disabled = false;
          if (errorBox) errorBox.hidden = false;
        });
    });
  });
})();

/* Phones: arrow buttons for the kit carousel (.gk). Desktop keeps the grid. */
(function () {
  'use strict';
  var list = document.querySelector('.gk');
  if (!list) return;
  var wrap = document.createElement('div');
  wrap.className = 'gk-car';
  list.parentNode.insertBefore(wrap, list);
  wrap.appendChild(list);
  var arrow = function (d) { return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var prev = document.createElement('button');
  prev.type = 'button'; prev.className = 'gk-nav gk-prev'; prev.setAttribute('aria-label', 'Previous example');
  prev.innerHTML = arrow('M10 3.5 5.5 8l4.5 4.5');
  var next = document.createElement('button');
  next.type = 'button'; next.className = 'gk-nav gk-next'; next.setAttribute('aria-label', 'Next example');
  next.innerHTML = arrow('M6 3.5 10.5 8 6 12.5');
  wrap.appendChild(prev); wrap.appendChild(next);

  function step() {
    var li = list.querySelector('li');
    return li ? li.getBoundingClientRect().width + 12 : list.clientWidth;
  }
  function update() {
    var media = list.querySelector('li img, li .gf');
    if (media) wrap.style.setProperty('--gk-mid', (media.offsetHeight / 2) + 'px');
    prev.disabled = list.scrollLeft < 4;
    next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
  }
  prev.addEventListener('click', function () { list.scrollBy({ left: -step(), behavior: 'smooth' }); });
  next.addEventListener('click', function () { list.scrollBy({ left: step(), behavior: 'smooth' }); });
  list.addEventListener('scroll', function () { window.requestAnimationFrame(update); }, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('load', update);
  update();
})();
