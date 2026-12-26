/* Client pages for Instagram and website clients: the plan and the Day 0 vs now tiles.
   Starts from what was built into the page, then refreshes from /api/studio-progress. */
(function () {
  var D = JSON.parse(document.getElementById('studio-data').textContent);
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  var esc = function (t) { var x = document.createElement('i'); x.textContent = t == null ? '' : String(t); return x.innerHTML; };
  var at = function (iso) { return new Date(iso + 'T12:00:00'); };
  var md = function (iso) { return at(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  var wmd = function (iso) { return at(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };
  var WHO = { mks: 'Morgan', client: D.first, both: 'Both of us' };
  var LABEL = { followers: 'Instagram followers', reel_views: 'Typical Reel views', reels_30d: 'Reels, last 30 days', posts: 'Posts', reach: 'Accounts reached, 30 days',
    profile_visits: 'Profile visits, 30 days', link_taps: 'Website link taps, 30 days', speaking: 'Speaking events booked', coaching: 'Coaching calls booked', site_visitors: 'Website visitors, 30 days', site_views: 'Website page views, 30 days' };
  var n = function (v) { return v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(v)); };

  function plan(S) {
    var byId = {}, days = [];
    S.forEach(function (s) { byId[s.id] = s; var g = days[days.length - 1]; if (g && g.due === s.due) g.rows.push(s); else days.push({ due: s.due, rows: [s] }); });
    $('#igplan').innerHTML = days.map(function (g) {
      return '<div class="igd"><div class="igw">' + esc(wmd(g.due)) + '</div><div>' + g.rows.map(function (s) {
        return '<div class="igs' + (s.done ? ' done' : '') + '"><i></i><b>' + esc(s.t) + '</b><span class="igo' + (s.who === 'client' ? ' you' : '') + '">' + (s.done ? 'Done' : esc(WHO[s.who])) + '</span></div>';
      }).join('') + '</div></div>';
    }).join('');
    var open = S.filter(function (s) { return !s.done; });
    $('#ignext').innerHTML = open.slice(0, 4).map(function (s) { return '<div><span>' + esc(s.t) + '</span><span' + (s.who === 'client' ? ' class="acc"' : '') + '>' + esc(WHO[s.who]) + ' · ' + esc(md(s.due)) + '</span></div>'; }).join('') || '<div><span>Everything is delivered.</span></div>';
    $('#igdone').textContent = (S.length - open.length) + ' of ' + S.length + ' done';
    var need = open.filter(function (s) { return s.who === 'client'; }).length;
    $('#igneed').textContent = need ? need + ' to go' : 'All in, thank you';
    $$('[data-due]').forEach(function (el) { var s = byId[el.dataset.due]; if (s) el.textContent = s.done ? 'Done' : md(s.due); });
    $$('.igacc').forEach(function (el) { var s = byId[el.dataset.step], st = el.querySelector('[data-st]'); if (s && s.done) { st.textContent = 'Done, thank you'; el.classList.add('done'); } });
  }
  function tiles(M) {
    Object.keys(M).forEach(function (key) {
      if (!LABEL[key]) return;
      var m = M[key], el = $('.snc[data-k="' + key + '"]');
      if (!el) { el = document.createElement('div'); el.className = 'snc'; el.dataset.k = key; $('#igt').appendChild(el); }
      var h = '<div class="lbl">' + LABEL[key] + '</div>';
      if (m.now == null) h += '<div class="n">' + n(m.start) + '</div><div class="sn-d"><span>Day 0</span></div>';
      else { var ch = m.now - m.start; h += '<div class="n">' + n(m.now) + '</div><div class="sn-d ' + (ch >= 0 ? 'up' : 'dn') + '">' + (ch > 0 ? '▲ ' : ch < 0 ? '▼ ' : '') + Math.abs(ch).toLocaleString('en-US') + '<span> from ' + n(m.start) + ' on Day 0</span></div>'; }
      el.innerHTML = h;
    });
  }
  plan(D.steps);
  if (!D.preview) fetch('/api/studio-progress?s=' + encodeURIComponent(D.slug)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j) return;
    if (j.steps && j.steps.length) plan(j.steps);
    if (j.metrics) tiles(j.metrics);
  }).catch(function () {});
})();
