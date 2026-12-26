/* Creator studio pages. Tabs by URL hash, live YouTube numbers, video sort,
   earnings chart, 90-day plan phases, cookie-free open alert. */
(function () {
  var D = JSON.parse(document.getElementById('studio-data').textContent);
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; };

  /* ---------- tabs ---------- */
  var tabs = $$('.tabs a');
  function show() {
    var t = (location.hash || '#overview').slice(1);
    if (!document.getElementById('p-' + t)) t = 'overview';
    document.body.dataset.tab = t;
    $$('.pane').forEach(function (p) { p.classList.toggle('on', p.id === 'p-' + t); });
    if ($('#mcur')) $('#mcur').textContent = (tabs.filter(function (a) { return a.dataset.t === t; })[0] || {}).textContent || 'Overview';
    tabs.forEach(function (a) {
      a.classList.toggle('on', a.dataset.t === t);
      if (a.dataset.t === t) a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.offsetLeft - 16; // keep the active tab visible on phones
    });
  }
  /* phones: the tab list folds into one menu button that names the current tab */
  var mtog = $('.mtog');
  function setMenu(open) { $('#nav').classList.toggle('open', open); if (mtog) mtog.setAttribute('aria-expanded', open ? 'true' : 'false'); }
  if (mtog) mtog.addEventListener('click', function () { setMenu(!$('#nav').classList.contains('open')); });
  tabs.forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  document.addEventListener('click', function (e) { if (!e.target.closest('#nav')) setMenu(false); });
  window.addEventListener('hashchange', function () {
    show();
    var y = $('#main').getBoundingClientRect().top + scrollY - $('#nav').offsetHeight - 28;
    if (scrollY > y) window.scrollTo({ top: y, behavior: 'smooth' });
  });
  show();
  var nav = $('#nav');
  window.addEventListener('scroll', function () { nav.classList.toggle('stuck', scrollY > 40); }, { passive: true });

  /* ---------- numbers ---------- */
  function k(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1e5) return Math.round(n / 1000) + 'K';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.round(n));
  }
  function ago(iso) {
    var d = (Date.now() - new Date(iso + 'T12:00:00Z')) / 864e5;
    if (d < 1) return 'today';
    if (d < 14) return Math.floor(d) + 'd ago';
    if (d < 60) return Math.floor(d / 7) + 'w ago';
    if (d < 365) return Math.floor(d / 30.4) + 'mo ago';
    return Math.floor(d / 365) + 'y ago';
  }
  function monthYear(iso) {
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  var subsEl = $('#subs'), shown = 0;
  function countTo(N) {
    var from = shown, t0 = null;
    function step(ts) {
      if (!t0) t0 = ts;
      var p = Math.min((ts - t0) / 1400, 1), e = 1 - Math.pow(1 - p, 3), v = from + (N - from) * e;
      subsEl.textContent = v >= 1000 ? (v / 1000).toFixed(1) + 'K' : Math.round(v);
      if (p < 1) requestAnimationFrame(step); else { shown = N; $$('[data-live=subs]').forEach(function (el) { el.textContent = subsEl.textContent; }); }
    }
    requestAnimationFrame(step);
  }

  /* ---------- performance ---------- */
  var sortKey = 'i';
  function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function pct(x) { var p = Math.round((x - 1) * 100); return (p >= 0 ? '+' : '-') + Math.abs(p) + '%'; }
  function drawVideos() {
    var V = D.videos.slice().sort(function (a, b) { return a.published < b.published ? 1 : -1; });
    if (!V.length) return;
    var med = median(V.map(function (v) { return v.views; })) || 1;
    var top = V.reduce(function (a, b) { return b.views > a.views ? b : a; });
    var mx = top.views || 1;
    var url = function (v) { return 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id); };
    var img = function (v) { return (D.base || '') + 'img/v/' + encodeURIComponent(v.id) + '.jpg'; };

    $('#typ').textContent = k(med); if ($('#typ2')) $('#typ2').textContent = k(med);
    $$('[data-live=typ]').forEach(function (el) { el.textContent = k(med); });
    $('#typn').textContent = 'median of your last ' + V.length + ' long videos';
    var tp = $('#top'); tp.href = url(top); $('img', tp).src = img(top);
    $('.n', tp).textContent = k(top.views); $('.s', tp).textContent = (top.views / med).toFixed(1) + 'x your typical · Watch';

    $('#bars').innerHTML = V.slice().reverse().map(function (v) {
      return '<a class="b" href="' + url(v) + '" target="_blank" rel="noopener" title="' + esc(v.title) + '"><div class="bv' + (v.views > med * 1.3 ? ' hi' : '') +
        '" style="height:' + Math.round(v.views / mx * 100) + '%"><span>' + k(v.views) + '</span></div></a>';
    }).join('');
    var py = '';
    $('.axis', $('#bars').parentNode).innerHTML = V.slice().reverse().map(function (v) {
      var dt = new Date(v.published + 'T12:00:00Z'), y = String(dt.getUTCFullYear());
      var md = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      var yl = y !== py ? y : ''; py = y;
      return '<span><b>' + md + '</b>' + (yl ? '<i>' + yl + '</i>' : '') + '</span>';
    }).join('');

    score(V, med);
    var G = V.map(function (v, i) { v._i = i; return v; });
    if (D.limit) G = G.slice().sort(function (a, b) { return b._x - a._x; }).slice(0, D.limit);
    $('#vgrid').innerHTML = G.map(function (v) { var i = v._i;
      var vx = v.views / med, x = v._x, cls = x >= 1.3 ? 'up' : (x < 0.9 ? 'dn' : '');
      var eng = (v.likes ? ' · ' + (v.likes / v.views * 100).toFixed(1) + '% likes' : '') +
        (v.comments != null ? ' · ' + k(v.comments) + ' comments' : '') +
        (v.deep ? ' · ' + Math.round(v.deep.n / v.deep.of * 100) + '% meaningful' : '') +
        (v.ctr ? ' · ' + v.ctr.toFixed(1) + '% CTR' : '');
      return '<a class="vc" href="' + url(v) + '" target="_blank" rel="noopener" data-i="' + i + '" data-v="' + v.views + '" data-x="' + x.toFixed(3) + '" title="Outlier score ' + x.toFixed(1) + 'x: ' + esc(v._why) + '">' +
        '<div class="vim"><img src="' + img(v) + '" alt="" loading="lazy" decoding="async"><span class="play"></span><span class="ox ' + cls + '">' + x.toFixed(1) + 'x</span></div>' +
        '<div class="vt"><b>' + esc(v.title) + '</b><span>' + k(v.views) + ' views <em class="pct ' + (vx >= 1 ? 'pos' : 'neg') + '">' + pct(vx) + '</em>' + eng + ' · <time datetime="' + v.published + '">' + ago(v.published) + '</time></span>' +
        (v._best ? '<span class="vwhy">Why it\'s here: ' + v._best.r.toFixed(1) + 'x your usual ' + ({ views: 'views', likes: 'likes per view', comments: 'comments per view', 'meaningful comments': 'real comments', CTR: 'click-through' })[v._best.n] + '</span>' : '') + '</div></a>';
    }).join('');
    sortGrid();
  }
  /* Outlier score: not just views. Each signal is compared with this channel's own median,
     capped at 3x so one number can't carry a video, then weighted:
     views 30%, like rate 20%, comment rate 20%, meaningful comments 20%, plus click-through
     rate 20% when it comes from YouTube Studio (ctr in the creator JSON). Missing signals drop out. */
  function score(V) {
    var S = [
      { w: .3, f: function (v) { return v.views; }, n: 'views' },
      { w: .2, f: function (v) { return v.likes ? v.likes / v.views : null; }, n: 'likes' },
      { w: .2, f: function (v) { return v.comments != null ? v.comments / v.views : null; }, n: 'comments' },
      { w: .2, f: function (v) { return v.deep && v.deep.of >= 10 ? v.deep.n / v.deep.of : null; }, n: 'meaningful comments' },
      { w: .2, f: function (v) { return v.ctr || null; }, n: 'CTR' }
    ];
    S.forEach(function (s) {
      var vals = V.map(s.f).filter(function (x) { return x != null && x > 0; });
      s.m = vals.length >= 3 ? median(vals) : 0;
    });
    V.forEach(function (v) {
      var tw = 0, t = 0, parts = [];
      S.forEach(function (s) {
        var x = s.f(v); if (!s.m || x == null) return;
        var r = Math.min(x / s.m, 3); tw += s.w; t += s.w * r; parts.push(s.n + ' ' + r.toFixed(1) + 'x');
        if (!v._best || r > v._best.r) v._best = { n: s.n, r: r };
      });
      v._x = tw ? t / tw : 1; v._why = parts.join(', ') + ' vs your typical';
    });
  }
  function sortGrid() {
    var g = $('#vgrid'), items = [].slice.call(g.children);
    items.sort(function (a, c) { return sortKey === 'i' ? (+a.dataset.i) - (+c.dataset.i) : (+c.dataset[sortKey]) - (+a.dataset[sortKey]); });
    items.forEach(function (x) { g.appendChild(x); });
  }
  if (D.limit) { $('#sort').style.display = 'none'; sortKey = 'x'; }
  $$('#sort button').forEach(function (b) {
    b.onclick = function () {
      $$('#sort button').forEach(function (x) { x.classList.toggle('on', x === b); });
      sortKey = b.dataset.s; sortGrid();
    };
  });
  drawVideos();
  if (subsEl) countTo(D.subs);

  /* live numbers: public counts from the YouTube Data API, cached an hour on Netlify */
  if (D.kind !== 'instagram') fetch('/.netlify/functions/yt-stats?s=' + encodeURIComponent(D.slug))
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j) return;
      if (j.subscribers) countTo(j.subscribers);
      if (j.views) {
        D.videos.forEach(function (v) {
          if (j.views[v.id] != null) v.views = j.views[v.id];
          if (j.likes && j.likes[v.id] != null) v.likes = j.likes[v.id];
          if (j.comments && j.comments[v.id] != null) v.comments = j.comments[v.id];
          if (j.deep && j.deep[v.id]) v.deep = j.deep[v.id];
        });
        drawVideos();
      }
    })
    .catch(function () {});

  /* ---------- earnings ---------- */
  /* Three groups Morgan tracks: YouTube (AdSense, from Connect YouTube), Sponsors, Other (memberships, merch, email, products).
     All = the three stacked; each toggle shows one group on its own. */
  var GROUPS = { youtube: ['youtube'], sponsors: ['sponsors'], other: ['memberships', 'merch', 'other', 'products', 'email'] };
  var COLORS = { youtube: '#d96c5f', sponsors: '#c9b27c', other: '#8aa4c8' };
  var GLABEL = { all: 'All income', youtube: 'YouTube', sponsors: 'Sponsors', other: 'Other' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var EARN = D.earnings || {};
  var keys = Object.keys(EARN).sort();
  var thisYear = new Date().getFullYear();
  var year = keys.length ? +keys[keys.length - 1].slice(0, 4) : thisYear;
  var eMode = 'm', eSrc = 'all';
  function grp(o, g) { var t = 0; GROUPS[g].forEach(function (s) { t += +o[s] || 0; }); return t; }
  function sum(o) { var t = 0; for (var g in GROUPS) t += grp(o, g); return t; }
  function pick(o) { return eSrc === 'all' ? sum(o) : grp(o, eSrc); }
  var money = function (n) { return '$' + Math.round(n).toLocaleString('en-US'); };
  function drawE(mode) {
    if (mode) eMode = mode;
    if (!$('#ebars')) return;
    var cols = [];
    if (eMode === 'm') {
      for (var m = 1; m <= 12; m++) { var key = year + '-' + (m < 10 ? '0' : '') + m; cols.push({ l: MONTHS[m - 1], v: EARN[key] || {} }); }
    } else {
      var years = {};
      keys.forEach(function (kk) { var y = kk.slice(0, 4); years[y] = years[y] || {}; for (var s in EARN[kk]) years[y][s] = (years[y][s] || 0) + (+EARN[kk][s] || 0); });
      var y0 = keys.length ? +keys[0].slice(0, 4) : thisYear - 1;
      for (var y = Math.min(y0, thisYear - 1); y <= Math.max(year, thisYear); y++) cols.push({ l: String(y), v: years[y] || {} });
    }
    var total = cols.reduce(function (a, c) { return a + pick(c.v); }, 0);
    var mx = Math.max.apply(null, cols.map(function (c) { return pick(c.v); })) || 1;
    $('#etitle').textContent = GLABEL[eSrc] + ' · ' + (eMode === 'm' ? 'Monthly · ' + year : 'Annual');
    $('#etotal').textContent = money(total);
    $('#etotal').style.color = total ? 'var(--paper)' : 'var(--mute)';
    var gs = eSrc === 'all' ? Object.keys(GROUPS) : [eSrc];
    $('#ebars').innerHTML = cols.map(function (c) {
      var t = pick(c.v);
      if (!t) return '<div class="eb"><i></i></div>';
      var segs = gs.map(function (g) { var n = grp(c.v, g); return n ? '<i style="height:' + (n / t * 100) + '%;background:' + COLORS[g] + '"></i>' : ''; }).join('');
      return '<div class="eb" title="' + money(t) + '"><div class="stk" style="height:' + (t / mx * 100) + '%">' + segs + '</div></div>';
    }).join('') + (total ? '' : '<div class="empty">' + (eSrc === 'all' ? 'Nothing to show yet. Your first YouTube payout, sponsor deal or sale lands here.' : 'No ' + GLABEL[eSrc].toLowerCase() + ' income logged yet.') + '</div>');
    $('#exl').innerHTML = cols.map(function (c) { return '<span>' + c.l + '</span>'; }).join('');
    $$('#elegend span').forEach(function (x) { x.style.opacity = eSrc === 'all' || x.dataset.g === eSrc ? '' : '.35'; });
  }
  $$('#eseg button').forEach(function (b) {
    b.onclick = function () { $$('#eseg button').forEach(function (x) { x.classList.toggle('on', x === b); }); drawE(b.dataset.m); };
  });
  $$('#esrc button').forEach(function (b) {
    b.onclick = function () { $$('#esrc button').forEach(function (x) { x.classList.toggle('on', x === b); }); eSrc = b.dataset.g; drawE(); };
  });
  drawE('m');


  /* ---------- YouTube Studio numbers on the Performance tab (founding month, after Connect YouTube) ---------- */
  function retSvg(c, w, h) {
    if (!c || !c.length) return '';
    var mx = Math.max(1, Math.max.apply(null, c)), pts = c.map(function (v, i) { return [i / (c.length - 1) * w, h - Math.min(v, mx) / mx * h]; });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var half = h - 0.5 / mx * h;
    return '<svg viewBox="0 0 ' + w + ' ' + (h + 2) + '" preserveAspectRatio="none" class="rsv"><path d="' + line + ' L' + w + ' ' + h + ' L0 ' + h + 'Z" fill="rgba(120,183,149,.16)"/><path d="' + line + '" fill="none" stroke="#78b795" stroke-width="2" vector-effect="non-scaling-stroke"/>' +
      '<line x1="0" x2="' + w + '" y1="' + half + '" y2="' + half + '" stroke="rgba(255,255,255,.25)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/></svg>';
  }
  function studioPerf(y) {
    var el = $('#yst'); if (!el || !y) return;
    var n = function (v) { v = +v || 0; return v >= 1e4 ? Math.round(v / 1e3) + 'K' : Math.round(v).toLocaleString('en-US'); };
    var T = y.totals || {}, C = y.ctr || {}, V = (y.videos || []).filter(function (v) { return v.curve; }).slice(0, 3), F = y.formats || [];
    var tiles = [['Click-through', C.videoThumbnailImpressionsClickRate != null ? (+C.videoThumbnailImpressionsClickRate).toFixed(1) + '%' : '-', 'of people who saw a thumbnail clicked'],
      ['Watched, on average', T.averageViewPercentage != null ? Math.round(T.averageViewPercentage) + '%' : '-', 'of each video'],
      ['Views', n(T.views), 'last 28 days'], ['New subscribers', n((T.subscribersGained || 0) - (T.subscribersLost || 0)), 'last 28 days']];
    var tr = (y.traffic || []).slice(0, 6), tmax = Math.max.apply(null, [1].concat(tr.map(function (r) { return r.views; })));
    var fm = function (k) { return F.filter(function (x) { return (x.creatorContentType || '').toUpperCase() === k; })[0] || {}; };
    var lg = fm('VIDEO_ON_DEMAND'), sh = fm('SHORTS');
    el.innerHTML = '<div class="lbl acc">Straight from your YouTube Studio</div><h2>What your viewers actually do</h2><p class="lead">Last 28 days, from your own YouTube numbers. Only you and Morgan see this.</p>' +
      '<div class="ystt">' + tiles.map(function (t) { return '<div><div class="lbl">' + t[0] + '</div><div class="n">' + t[1] + '</div><small>' + t[2] + '</small></div>'; }).join('') + '</div>' +
      (V.length ? '<div class="lbl" style="margin-top:28px">How long people watch · your top videos</div><div class="yrc">' + V.map(function (v) {
        return '<div class="yr"><img src="https://i.ytimg.com/vi/' + esc(v.video) + '/mqdefault.jpg" alt=""><b>' + esc(v.title || '') + '</b>' + retSvg(v.curve, 300, 90) +
          '<div class="yrl"><span>Start</span><span>' + (v.half != null && v.half < 100 ? 'Half gone at ' + v.half + '%' : 'Most stay to the end') + '</span><span>End</span></div></div>';
      }).join('') + '</div><p class="src">The line is the share of viewers still watching. The dashed line is half.</p>' : '') +
      '<div class="yst2"><div><div class="lbl">Where your views come from</div>' + tr.map(function (r) { return '<div class="ysb"><span>' + esc(r.label) + '</span><i><b style="width:' + Math.round(r.views / tmax * 100) + '%"></b></i><em>' + n(r.views) + '</em></div>'; }).join('') +
      ((lg.views || sh.views) ? '<div class="lbl" style="margin-top:22px">Long videos vs Shorts</div><div class="ysb"><span>Long: ' + n(lg.views) + ' views</span><em>+' + n(lg.subscribersGained) + ' subs</em></div><div class="ysb"><span>Shorts: ' + n(sh.views) + ' views</span><em>+' + n(sh.subscribersGained) + ' subs</em></div>' : '') + '</div>' +
      '<div><div class="lbl">What people searched to find you</div>' + ((y.search || []).length ? '<ol class="yss">' + y.search.slice(0, 8).map(function (r) { return '<li><span>' + esc(r.insightTrafficSourceDetail) + '</span><em>' + n(r.views) + '</em></li>'; }).join('') + '</ol>' : '<p class="src">No search views yet.</p>') + '</div></div>';
    el.hidden = false;
  }

  /* ---------- Connect YouTube (partners): revenue, RPM, views, watch time from YouTube Analytics ---------- */
  var ytc = $('#ytc');
  if (ytc && !D.preview && !/[?&]preview\b/.test(location.search)) {
    fetch('/api/yt-connect/data?s=' + encodeURIComponent(ytc.dataset.s)).then(function (r) { return r.json(); }).then(function (y) {
      if (!y || !y.connected) return;
      var b = $('#ytc-b');
      if (y.error === 'reconnect') { $('#ytc-h').textContent = 'Reconnect your YouTube'; b.textContent = 'Reconnect'; return; }
      if (!y.months) { $('#ytc-h').textContent = 'YouTube connected'; $('#ytc-p').textContent = 'Your numbers load here within a day.'; b.style.display = 'none'; return; }
      ytc.classList.add('on');
      $('#ytc-h').textContent = 'YouTube connected';
      $('#ytc-p').textContent = 'Last 28 days, straight from YouTube. Revenue shows about 2 days behind.';
      b.style.display = 'none';
      var l = y.last28 || {}, n = function (v) { return (+v || 0).toLocaleString('en-US'); };
      var tiles = [['Revenue', money(l.revenue || 0)], ['RPM', '$' + (+l.rpm || 0).toFixed(2)], ['Views', n(l.views)], ['Watch hours', n(l.hours)]];
      if (l.ctr != null) tiles.push(['Click-through', l.ctr + '%']);
      var st = $('#ytc-s'); st.hidden = false;
      st.innerHTML = tiles.map(function (t) { return '<div><div class="lbl">' + t[0] + '</div><div class="n">' + t[1] + '</div></div>'; }).join('');
      if (y.studio) studioPerf(y.studio);
      for (var k in y.months) { EARN[k] = EARN[k] || {}; EARN[k].youtube = y.months[k].youtube; }
      keys = Object.keys(EARN).sort(); year = +keys[keys.length - 1].slice(0, 4);
      drawE();
    }).catch(function () {});
  }
  /* income Morgan logs in admin (sponsor deals, merch, memberships) */
  if ($('#ebars') && D.view === 'full' && !D.preview && !/[?&]preview\b/.test(location.search)) {
    fetch('/api/studio-docs?what=income&s=' + encodeURIComponent(D.slug)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.months || !Object.keys(j.months).length) return;
      for (var k in j.months) { EARN[k] = EARN[k] || {}; for (var g in j.months[k]) EARN[k][g] = (+EARN[k][g] || 0) + j.months[k][g]; }
      keys = Object.keys(EARN).sort(); year = +keys[keys.length - 1].slice(0, 4);
      drawE();
    }).catch(function () {});
  }
  if (keys.length && $('#esum')) { var last = EARN[keys[keys.length - 1]]; $('#esum').textContent = money(sum(last)) + ' last month'; $('#esum').style.color = ''; }

  /* ---------- How you compare: crew, top of golf YouTube, similar size ---------- */
  var PG = D.peers;
  if (PG && $('#pgs')) {
    var pgMode = 'typical';
    var pesc = function (t) { var x = document.createElement('i'); x.textContent = t == null ? '' : String(t); return x.innerHTML; };
    var fmt = function (k, v) {
      if (v == null) return '–';
      if (k === 'per_sub') return (+v).toFixed(2) + 'x';
      if (k === 'uploads_30d') return v >= 30 ? '30+' : String(v);
      return v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : String(Math.round(v));
    };
    var pgAll = function () { return [PG.me].concat.apply([], PG.groups.map(function (g) { return g.rows; })); };
    var drawPG = function () {
      var k = pgMode, vals = pgAll().map(function (r) { return +r[k] || 0; }), mx = Math.max.apply(null, vals) || 1;
      var sc = function (v) { return k === 'typical' ? Math.sqrt(v / mx) * 100 : v / mx * 100; };
      var mine = +PG.me[k] || 0, meX = sc(mine);
      var row = function (r, me) {
        var v = +r[k] || 0, cls = me ? ' me' : v > mine ? ' up' : ' dn';
        return '<div class="pg-r' + cls + '"><span>' + pesc(r.name) + '</span><i><b style="width:' + Math.max(1.5, sc(v)).toFixed(1) + '%"></b>' +
          (me ? '' : '<s style="left:' + meX.toFixed(1) + '%"></s>') + '</i><em>' + fmt(k, r[k]) + '</em></div>';
      };
      $('#pgs').innerHTML = '<div class="pg pg-me">' + row(PG.me, true) + '</div>' + PG.groups.map(function (g) {
        return '<div class="pg"><div class="pg-h"><b>' + pesc(g.label) + '</b><span>' + pesc(g.lead) + '</span></div>' + g.rows.map(function (r) { return row(r); }).join('') + '</div>';
      }).join('');
    };
    $$('#pgm button').forEach(function (b) {
      b.onclick = function () { $$('#pgm button').forEach(function (x) { x.classList.toggle('on', x === b); }); pgMode = b.dataset.m; drawPG(); };
    });
    drawPG();
    if (!D.preview && !/[?&]preview\b/.test(location.search)) {
      fetch('/api/studio-peers?s=' + encodeURIComponent(D.slug)).then(function (r) { return r.json(); }).then(function (j) {
        var R = (j && j.rows) || {}, n = 0;
        pgAll().forEach(function (r) {
          var x = R[r.channel]; if (!x) return; n++;
          ['subs', 'typical', 'per_sub', 'uploads_30d'].forEach(function (f) { if (x[f] != null) r[f] = x[f]; });
        });
        if (n) drawPG();
      }).catch(function () {});
    }
  }

  /* ---------- Since we started: Day 0 vs now (founding month). Typical views, subscribers and monthly
     revenue always show; any extra metric Morgan ticks Share on in admin is added after them. ---------- */
  var SN = { subs: ['Subscribers', 'n'], typical: ['Typical views', 'n'], per_sub: ['Views per subscriber', 'x'], uploads_30d: ['Long videos, last 30 days', 'i'],
    like_rate: ['Like rate', 'p'], comment_rate: ['Comment rate', 'p'], yt_revenue: ['Monthly revenue', '$'], yt_rpm: ['Pay per 1,000 views', '$2'],
    yt_views: ['Views, 28 days', 'n'], yt_hours: ['Watch hours, 28 days', 'n'], yt_ctr: ['Thumbnail click-through', 'p'] };
  var TILE = { subs: 'subs', typical: 'typical', yt_revenue: 'mrr' };
  var snf = function (f, v) {
    if (f === 'n') return v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'K' : Math.round(v).toLocaleString('en-US');
    if (f === 'x') return (+v).toFixed(2) + 'x';
    if (f === 'p') return (+v).toFixed(1) + '%';
    if (f === '$') return '$' + Math.round(v).toLocaleString('en-US');
    if (f === '$2') return '$' + (+v).toFixed(2);
    return String(v);
  };
  var drawSince = function (j) {
    var M = (j && j.metrics) || {};
    if (j && j.trial_start) {  // mark this week in "This month" on the Overview
      var wk = Math.floor((Date.now() - Date.parse(j.trial_start)) / 6048e5) + 1, row = $('[data-w="' + wk + '"]');
      if (row) { row.classList.add('wnow'); var sp = row.lastElementChild; if (sp) { sp.textContent = 'This week'; sp.className = 'acc'; } }
    }
    if (j && j.day0) $('#since-src').textContent = 'Day 0 = ' + new Date(j.day0 + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ', the day your free trial started. Updated daily.';
    Object.keys(M).forEach(function (k) {
      if (!SN[k]) return;
      var m = M[k], f = SN[k][1], el = TILE[k] && $('.snc[data-k="' + TILE[k] + '"]');
      if (!el) { el = document.createElement('div'); el.className = 'snc'; $('#sncs').appendChild(el); }
      var html = '<div class="lbl">' + SN[k][0] + '</div>';
      if (m.now == null) html += '<div class="n">' + snf(f, m.start) + '</div><div class="sn-d"><span>Day 0</span></div>';
      else {
        var ch = m.start ? (m.now - m.start) / Math.abs(m.start) * 100 : 0;
        html += '<div class="n">' + snf(f, m.now) + '</div><div class="sn-d ' + (ch >= 0 ? 'up' : 'dn') + '">' + (ch >= 0 ? '▲ ' : '▼ ') + Math.abs(ch).toFixed(0) + '%<span> from ' + snf(f, m.start) + ' on Day 0</span></div>';
      }
      el.innerHTML = html;
    });
  };
  if ($('#since') && !D.preview && !/[?&]preview\b/.test(location.search))
    fetch('/api/studio-progress?s=' + encodeURIComponent(D.slug)).then(function (r) { return r.json(); }).then(drawSince).catch(function () {});

  /* ---------- top 3 videos by outlier score (Performance, after booking) ---------- */
  if ($('#top3') && D.videos && D.videos.length) {
    var t3 = function () {
      var cards = [].slice.call(document.querySelectorAll('#vgrid .vc')).sort(function (a, b) { return (+b.dataset.x) - (+a.dataset.x); }).slice(0, 3);
      $('#top3').innerHTML = cards.map(function (c) { return c.outerHTML; }).join('');
    };
    t3();
    var mo = new MutationObserver(function () { if (!$('#top3').dataset.busy) { $('#top3').dataset.busy = 1; t3(); delete $('#top3').dataset.busy; } });
    mo.observe($('#vgrid'), { childList: true });
  }

  /* ---------- 90-day plan phases ---------- */
  $$('.ph').forEach(function (b) {
    b.onclick = function () {
      $$('.ph').forEach(function (x) { x.classList.toggle('on', x === b); });
      $$('.phd').forEach(function (x) { x.classList.toggle('on', x.dataset.p === b.dataset.p); });
    };
  });

  /* ---------- welcome video: poster until clicked, then the YouTube player ---------- */
  var vb = $('.vbox[data-yt]');
  if (vb) vb.addEventListener('click', function (e) {
    e.preventDefault();
    var box = document.createElement('div');
    box.className = 'vbox';
    box.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(vb.dataset.yt) +
      '?autoplay=1&rel=0" title="A note from Morgan" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
    vb.parentNode.replaceChild(box, vb);
  });

  /* ---------- page activity for Morgan's admin page ----------
     Anonymous and cookie-free: a random visit id lives in sessionStorage only, and the server keeps
     counts, the tabs opened, clicks by kind and time on page. No names, IPs or locations.
     Skipped with ?preview. */
  var LIVE = !D.preview && !/[?&]preview\b/.test(location.search);
  var VID = '';
  try {
    VID = sessionStorage.getItem('studio-visit') || '';
    if (LIVE && !VID) { VID = Math.random().toString(36).slice(2, 12).padEnd(10, '0'); sessionStorage.setItem('studio-visit', VID); var FRESH = true; }
  } catch (x) {}
  function ping(e, extra, beacon) {
    if (!LIVE || !VID) return Promise.resolve();
    var body = JSON.stringify(Object.assign({ s: D.slug, v: VID, e: e }, extra || {}));
    try {
      if (beacon && navigator.sendBeacon) { navigator.sendBeacon('/api/studio-ping', new Blob([body], { type: 'text/plain' })); return Promise.resolve(); }
      return fetch('/api/studio-ping', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () {});
    } catch (x) { return Promise.resolve(); }
  }
  var seenTabs = {};
  function tabPing() { var t = (location.hash || '#overview').slice(1); if (!seenTabs[t]) { seenTabs[t] = 1; ping('tab', { t: t }); } }
  window.addEventListener('hashchange', tabPing);
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a'); if (!a) return;
    var h = a.getAttribute('href') || '';
    var k = /calendly\.com/.test(h) ? 'book' : /youtube\.com\/watch|youtu\.be/.test(h) ? 'video' : /\.pdf($|\?)|\/files\//.test(h) || a.hasAttribute('download') ? 'file' : '';
    if (k) ping('click', { k: k }, true);
  });
  /* time on page: only while the tab is visible */
  var active = 0, since = document.visibilityState === 'visible' ? Date.now() : 0;
  try { active = +sessionStorage.getItem('studio-ms') || 0; } catch (x) {}
  function flush() {
    if (since) { active += Date.now() - since; since = 0; }
    try { sessionStorage.setItem('studio-ms', String(active)); } catch (x) {}
    if (active > 1500) ping('time', { sec: Math.round(active / 1000) }, true);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(); else since = Date.now();
  });
  window.addEventListener('pagehide', flush);

  /* ---------- open alert: one ping per browser session, skipped with ?preview ---------- */
  try {
    if (LIVE && FRESH) {
      /* the tab ping waits for the open ping, so the two never race and overwrite each other */
      ping('open', { m: matchMedia('(max-width: 760px)').matches ? 'phone' : 'desktop' }).then(tabPing, tabPing);
      fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'form-name=studio-open&studio=' + encodeURIComponent(D.name + ' (' + D.slug + ')')
      }).catch(function () {});
    } else if (LIVE) { tabPing(); }
  } catch (e) {}
})();

/* ---------- files open inside the page: PDFs as pages, videos in a player, always with Download ---------- */
(function () {
  var box = null;
  function close() { if (!box) return; box.remove(); box = null; document.documentElement.style.overflow = ''; }
  function open(a) {
    var kind = a.dataset.view, href = a.getAttribute('href'), title = a.dataset.title || '';
    var name = href.split('/').pop();
    var body = '';
    if (kind === 'pdf' && +a.dataset.pages) {
      for (var i = 1; i <= +a.dataset.pages; i++) body += '<img src="' + a.dataset.base + 'p-' + i + '.jpg" alt="Page ' + i + '" loading="' + (i < 3 ? 'eager' : 'lazy') + '">';
    } else if (kind === 'pdf') {
      body = '<iframe src="' + href + '#view=FitH" title="' + title.replace(/"/g, '') + '"></iframe>';
    } else if (kind === 'cal') {
      var u = href + (href.indexOf('?') < 0 ? '?' : '&') + 'embed_domain=' + encodeURIComponent(location.hostname) +
        '&embed_type=Inline&hide_gdpr_banner=1&background_color=17181b&text_color=e9e9e6&primary_color=78b795';
      body = '<iframe src="' + u + '" title="Book a call with Morgan"></iframe>';
    } else if (kind === 'video') {
      body = '<video src="' + href + '" controls playsinline autoplay allowfullscreen></video>';
    } else {
      body = '<img src="' + href + '" alt="">';
    }
    box = document.createElement('div');
    box.className = 'fv'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    box.innerHTML = '<div class="fv-bar"><div class="fv-t"></div>' + (kind === 'cal' ? '' : '<a class="fv-dl" href="' + href + '" download="' + name + '">Download</a>') + '<button class="fv-x" aria-label="Close">Close</button></div>'
      + '<div class="fv-body fv-' + kind + '">' + body + '</div>';
    box.querySelector('.fv-t').textContent = title;
    box.addEventListener('click', function (e) { if (e.target === box || e.target.closest('.fv-x')) close(); });
    document.body.appendChild(box); document.documentElement.style.overflow = 'hidden';
    box.querySelector('.fv-x').focus();
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-view]');
    var c = !a && e.target.closest && e.target.closest('a[href*="calendly.com"]');
    if (c && !e.metaKey && !e.ctrlKey) {  // booking opens inside the page too
      e.preventDefault(); c.dataset.view = 'cal'; c.dataset.title = c.dataset.title || 'Book your 20-minute call'; open(c); return;
    }
    if (!a || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); open(a);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  /* idea carousels (phone) */
  [].forEach.call(document.querySelectorAll('.icw'), function (w) {
    var c = w.querySelector('.icar'), n = c.children.length, dots = w.querySelector('.icn');
    dots.innerHTML = new Array(n + 1).join('<i></i>');
    function idx() { return Math.round(c.scrollLeft / (c.clientWidth || 1)); }
    function upd() { var i = idx(); [].forEach.call(dots.children, function (d, k) { d.className = k === i ? 'on' : ''; });
      w.querySelector('.prev').disabled = i <= 0; w.querySelector('.next').disabled = i >= n - 1; }
    function go(d) { c.scrollTo({ left: (idx() + d) * c.clientWidth, behavior: 'smooth' }); }
    w.querySelector('.prev').onclick = function () { go(-1); };
    w.querySelector('.next').onclick = function () { go(1); };
    c.addEventListener('scroll', function () { clearTimeout(c._t); c._t = setTimeout(upd, 60); });
    upd();
  });
  /* ---------- kickoff form + file uploads (founding month) ---------- */
  (function () {
    var D = JSON.parse(document.getElementById('studio-data').textContent);
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
    var form = $('#kform');
    if (!form) return;
    var LIVE = !D.preview && !/[?&]preview\b/.test(location.search);
    var API = '/api/studio-docs', total = +form.dataset.total, saveT = null, received = null, savedAt = null;
    var MON = function (iso) { return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
    function post(o) {
      o.s = D.slug;
      return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
    }
    function read() {
      var out = {};
      $$('.koq', form).forEach(function (q) {
        var id = q.dataset.q, t = q.dataset.type;
        if (t === 'multi' || t === 'choice') {
          var v = $$('input:checked', q).map(function (i) { return i.value === '__other' ? 'Other: ' + ($('.kother', q).value || '').trim() : i.value; });
          if (v.length) out[id] = t === 'multi' ? v : v[0];
        } else { var x = $('.koin', q).value; if (x.trim()) out[id] = x; }
      });
      return out;
    }
    function fill(a) {
      $$('.koq', form).forEach(function (q) {
        var v = a[q.dataset.q]; if (v == null) return;
        if (q.dataset.type === 'multi' || q.dataset.type === 'choice') {
          [].concat(v).forEach(function (x) {
            var m = /^Other: /.test(x), i = $('input[value="' + (m ? '__other' : x.replace(/"/g, '\\"')) + '"]', q);
            if (i) i.checked = true;
            if (m) { $('.kother', q).value = x.slice(7); $('.kother', q).hidden = false; }
          });
        } else $('.koin', q).value = v;
      });
    }
    function progress() {
      var a = read(), n = Object.keys(a).length;
      $('#kbar').style.width = Math.round(n / total * 100) + '%';
      $('#kcount').textContent = n + ' of ' + total + ' answered';
      $$('.kos', form).forEach(function (s) {
        var qs = $$('.koq', s), d = qs.filter(function (q) { return a[q.dataset.q] != null; }).length;
        $('.kosc', s).textContent = d + ' / ' + qs.length; $('.kosc', s).classList.toggle('done', d === qs.length);
      });
      if ($('#kcn')) $('#kcn').textContent = received ? 'Sent ' + MON(received) : n ? n + ' of ' + total + ' answered' : 'Not started';
      return a;
    }
    function state(t, cls) { ['#kstate', '#kstate2'].forEach(function (id) { var el = $(id); el.textContent = t; el.className = 'kst ' + (cls || ''); }); }
    function sentLabel() { if (received) { state('Sent to Morgan ' + MON(received) + '. You can still edit and send again.', 'ok'); $('#ksend').textContent = 'Send updates'; } }
    function save() {
      var a = progress();
      if (!LIVE) { state('Preview: answers are not saved'); return; }
      state('Saving...');
      post({ action: 'save', answers: a }).then(function () { received ? sentLabel() : state('Saved'); }).catch(function () { state('Not saved. Check your connection.', 'bad'); });
    }
    form.addEventListener('input', function (e) {
      if (e.target.type === 'checkbox' || e.target.type === 'radio') {
        var q = e.target.closest('.koq'), max = +q.dataset.max;
        if (max && $$('input:checked', q).length > max) e.target.checked = false;
        var o = $('.kother', q); if (o) o.hidden = !$('input[value=__other]:checked', q);
      }
      progress(); clearTimeout(saveT); saveT = setTimeout(save, 1200); state('Editing...');
    });
    $('#ksend').addEventListener('click', function () {
      var a = progress(), b = this;
      if (!LIVE) { state('Preview: this would send your answers to Morgan', 'ok'); return; }
      b.disabled = true; state('Sending...');
      post({ action: 'submit', answers: a }).then(function (j) { received = j.received; sentLabel(); b.disabled = false; })
        .catch(function () { state('Not sent. Check your connection and try again.', 'bad'); b.disabled = false; });
    });

    /* uploads: the file goes from this browser straight to Morgan's Google Drive */
    var list = $('#kfiles'), err = $('#kuperr'), nfiles = 0;
    var size = function (n) { return n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; };
    function row(name, n, done) {
      var r = document.createElement('div'); r.className = 'kf' + (done ? ' done' : '');
      r.innerHTML = '<span class="kfn"></span><span class="kfs">' + size(n) + '</span><i><b></b></i><span class="kfst">' + (done ? 'Sent' : 'Waiting') + '</span>';
      $('.kfn', r).textContent = name; list.appendChild(r); return r;
    }
    function count() { $('#kfc').textContent = nfiles ? nfiles + ' file' + (nfiles > 1 ? 's' : '') : ''; $('#kfc').classList.toggle('done', nfiles > 0); }
    function upload(f) {
      var r = row(f.name, f.size);
      if (!LIVE) { $('.kfst', r).textContent = 'Preview only'; return Promise.resolve(); }
      return post({ action: 'upload', name: f.name, type: f.type, size: f.size }).then(function (j) {
        return new Promise(function (res, rej) {
          var x = new XMLHttpRequest(); x.open('PUT', j.upload);
          x.upload.onprogress = function (e) { if (e.lengthComputable) { $('i b', r).style.width = Math.round(e.loaded / e.total * 100) + '%'; $('.kfst', r).textContent = Math.round(e.loaded / e.total * 100) + '%'; } };
          x.onload = function () { if (x.status >= 200 && x.status < 300) res(JSON.parse(x.responseText)); else rej({ error: 'Upload stopped (' + x.status + ')' }); };
          x.onerror = function () { rej({ error: 'Upload stopped. Check your connection and try again.' }); };
          x.send(f);
        });
      }).then(function (d) { return post({ action: 'uploaded', id: d.id }); })
        .then(function () { r.classList.add('done'); $('.kfst', r).textContent = 'Sent'; nfiles++; count(); })
        .catch(function (e) { r.classList.add('bad'); $('.kfst', r).textContent = 'Not sent'; err.hidden = false; err.textContent = (e && e.error) || 'Upload failed.'; });
    }
    function take(files) { err.hidden = true; [].reduce.call(files, function (p, f) { return p.then(function () { return upload(f); }); }, Promise.resolve()); }
    var drop = $('#kdrop');
    $('#kfile').addEventListener('change', function () { take(this.files); this.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { take(e.dataTransfer.files); });
    $('#klinkb').addEventListener('click', function () {
      var v = $('#klink').value.trim(), b = this;
      if (!LIVE) { b.textContent = 'Saved (preview)'; return; }
      post({ action: 'link', url: v }).then(function () { b.textContent = 'Saved'; }).catch(function (e) { err.hidden = false; err.textContent = (e && e.error) || 'Could not save the link.'; });
    });

    $('#knone').addEventListener('change', function () {
      var on = this.checked; drop.classList.toggle('off', on);
      if (on) { $('#kfc').textContent = 'Nothing to upload'; $('#kfc').classList.add('done'); } else count();
      if (LIVE) post({ action: 'none', on: on }).catch(function () {});
    });

    /* load what they already saved; mark Opened when they reach the form */
    var opened = false;
    function seen() { if (!opened && LIVE && document.body.dataset.tab === 'kickoff') { opened = true; post({ action: 'open', doc: /doc=assets/.test(location.search) ? 'assets' : 'kickoff' }).catch(function () {}); } }
    window.addEventListener('hashchange', seen);
    if (/doc=assets/.test(location.search)) setTimeout(function () { $('#kickoff-files').scrollIntoView({ behavior: 'smooth' }); }, 300);
    if (!LIVE) { progress(); state('Preview: answers are not saved'); return; }
    fetch(API + '?s=' + encodeURIComponent(D.slug)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j) {
        fill(j.kickoff.answers || {}); received = j.kickoff.received; savedAt = j.kickoff.saved;
        (j.assets.files || []).forEach(function (f) { row(f.name, f.size, true); nfiles++; });
        if (j.assets.link) $('#klink').value = j.assets.link;
        count();
        if (j.assets.none && !nfiles) { $('#knone').checked = true; drop.classList.add('off'); $('#kfc').textContent = 'Nothing to upload'; $('#kfc').classList.add('done'); }
        if (received) sentLabel(); else if (savedAt) state('Saved ' + MON(savedAt));
      }
      progress(); seen();
    }).catch(function () { progress(); });
  })();
})();
