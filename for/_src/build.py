#!/usr/bin/env python3
"""Build private creator studio pages.

    python3 for/_src/build.py            # every creator in for/_src/data/
    python3 for/_src/build.py alexa-melton

Reads for/_src/data/<slug>.json and writes for/<slug>-<code>/index.html.
Images and PDFs live next to the page (img/, img/v/<videoId>.jpg, files/).
Also writes netlify/functions/studios.mjs, the allowlist the yt-stats
function uses, so the API key only ever serves channels we built pages for.
(It is a JS module so Netlify needs no bundler settings to load it.)
No dependencies beyond the Python standard library.
"""
import html, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / "for" / "_src" / "data"
E = html.escape  # plain text fields are escaped; *_html fields are trusted markup we write


def tm(badge, thumb_html):
    u = f"<u>{E(badge)}</u>" if badge else ""
    return f'<div class="tm">{u}<b>{thumb_html}</b></div>'


def card_lock(x, msg="Unlocks when we start"):
    return (f'<div class="c lock"><div class="im" data-lock="{E(msg)}"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async"></div>'
            f'<div class="t">{E(x["title"])}<span>{E(x["text"])}</span></div></div>')


def card_open(x, url, note):
    tag = f'a href="{E(url)}" target="_blank" rel="noopener"' if url else "div"
    end = "a" if url else "div"
    return (f'<{tag} class="c"><div class="im"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async"></div>'
            f'<div class="t">{E(x["title"])}<span>{E(x["text"])}</span><span class="new">{E(note)}</span></div></{end}>')


VIEWS = ("cold", "warm", "full")
# What a locked area says, by access level. cold = before a call, warm = after the call.
GATES = {
    "cold": ("Unlocks after a 20-minute call", "Book a call and I'll walk you through it live. This opens right after.", "Book a call", "/book"),
    "warm": ("Unlocks when you start your founding month", "You're invited as one of 5 founding creators. Your first 30 days are free.", "Start your founding month", "/book"),
}


def gate(view, label, items):
    title, text, cta, url = GATES[view]
    lis = "".join(f"<li>{E(i)}</li>" for i in items)
    return (f'<div class="sec gate"><div class="glk" aria-hidden="true"></div><div class="lbl acc">{E(label)}</div><h2>{E(title)}</h2>'
            f'<p class="lead">{E(text)}</p><ul class="gl">{lis}</ul><a class="gbtn" href="{url}" target="_blank" rel="noopener">{E(cta)}</a></div>')


def render(d, view=None, base="", preview=False):
    view = view or d.get("access", "warm")
    assert view in VIEWS, view
    cold, warm, full = view == "cold", view == "warm", view == "full"
    s, se, ide, pl = d["stats"], d["series"], d["ideas"], d["plan"]
    w = d["welcome"]
    code_slug = f'{d["slug"]}-{d["code"]}'

    if w.get("youtube_id"):
        vbox = (f'<a class="vbox" href="https://www.youtube.com/watch?v={E(w["youtube_id"])}" data-yt="{E(w["youtube_id"])}" '
                f'style="background-image:url(\'img/hero.jpg\')" aria-label="Play a note from Morgan"><span class="pb"></span><span class="du">{E(w["duration"])}</span></a>')
        welcome = (f'<div class="sec vid">{vbox}<div><div class="lbl acc">A note from Morgan</div>'
                   f'<h3>{E(w["title"])}</h3><p>{E(w["text"])}</p></div></div>')
    else:
        welcome = ""  # no video yet: leave the section out rather than show a dead play button

    sent_small = "".join(
        f'<a class="c" href="#resources"><div class="im"><img src="img/{x["img"]}" alt=""></div><div class="t">{E(x["title"])}<span>{E(x["kind"])} · Sent {E(x["date"])}</span></div></a>'
        for x in d["sent"])
    idea_card = (f'<a class="c" href="#resources"><div class="im"><img src="img/{ide["items"][0]["img"]}" alt=""></div>'
                 f'<div class="t">{len(ide["items"])} video ideas<span class="new">New · {E(ide["date"])}</span></div></a>')
    if cold:
        ov_cards = sent_small + card_lock({"img": se["img"], "title": "Your series plan", "text": "Episode map and Ep. 1 thumbnail"}, "Unlocks after your call") \
            + card_lock({"img": ide["items"][0]["img"], "title": f'{len(ide["items"])} video ideas', "text": "Built on your best videos"}, "Unlocks after your call")
    elif warm:
        ov_cards = idea_card + sent_small + (card_lock(d["locked"][0], "Founding month") if d["locked"] else "")
    else:
        ov_cards = idea_card + sent_small + (card_open(d["locked"][0], d.get("handoff_url", ""), "Ready") if d["locked"] else "")

    def cu(r):
        text, when, link, hi = r
        t = f'<a href="{E(link)}" style="text-decoration:none">{E(text)}</a>' if link else f"<span>{E(text)}</span>"
        cls = ' class="acc"' if hi else ""
        return f'<div>{t}<span{cls}>{E(when)}</span></div>'
    rows = [["Book a 20-minute call with Morgan", "This week", "/book", True]] if cold else d["coming_up"]
    coming = "".join(cu(r) for r in rows)

    au, qw = d.get("audit"), d.get("quick_win")
    audit_sec = ""
    if au:
        bars = "".join(f'<div class="ar"><span>{E(a)}</span><i><b style="width:{int(v)}%"></b></i><em>{int(v)}</em></div>' for a, v in au["areas"])
        qwh = (f'<div class="qw"><div class="lbl acc">Quick win · {E(qw["effort"])} · {E(qw["when"])}</div><b>{E(qw["title"])}</b><p>{E(qw["text"])}</p></div>') if qw else ""
        audit_sec = (f'<div class="sec aud"><div class="audl"><div class="lbl">Your free audit · {E(au["date"])}</div>'
                     f'<div class="score"><span class="sn">{int(au["score"])}</span><span class="so">/ 100</span></div>'
                     f'<p class="lead">{E(au["line"])}</p>{qwh}</div><div class="audr">{bars}</div></div>')

    eps = "".join(f'<div class="ep"><div class="lbl">{E(a)}</div><b>{E(b)}</b><span>{E(c)}</span></div>' for a, b, c in se["episodes"])
    ideas = "".join(
        f'<div class="c"><div class="im" style="position:relative"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async">{tm(x["badge"], x["thumb_html"])}</div>'
        f'<div class="t">{E(x["title"])}<span>{E(x["text"])}</span><span class="why">{E(x["why"])}</span></div></div>'
        for x in ide["items"])
    sent = "".join(
        f'<a class="c" href="files/{E(x["file"])}" target="_blank" rel="noopener"><div class="im"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async"></div>'
        f'<div class="t">{E(x["title"])}<span>{E(x["kind"])} · {E(x["date"])} · Download PDF</span></div></a>'
        for x in d["sent"])
    locked = "".join(card_lock(x) for x in d["locked"])
    locked_note = f'<p class="lead">{E(d["locked_note"])}</p>' if d.get("locked_note") else ""
    locked_cls = " c3" if len(d["locked"]) % 3 == 0 else ""

    goals = "".join(
        f'<div class="goal"><div class="lbl">{E(g["label"])}</div><div class="n">{E(g["value"])} <span class="s">{E(g["of"])}</span></div>'
        f'<div class="track"><i style="width:{int(g["pct"])}%"></i></div><div class="s">{E(g["note"])}</div></div>'
        for g in pl["goals"])
    btns, panes = "", ""
    for i, p in enumerate(pl["phases"]):
        on = " on" if i == 0 else ""
        lk = "" if p["open"] else " lk"
        status = "Open now" if p["open"] else "Unlocks when we start"
        btns += (f'<button class="ph{on}{lk}" data-p="{i}"><span class="lbl">Phase {i+1}</span><span class="pd">{E(p["days"])}</span>'
                 f'<b>{E(p["title"])}</b><span class="s">{E(p["when"])} · {status}</span></button>')
        wks = "".join(
            f'<div class="wk"><div class="lbl">{E(a)}</div><div><b>{E(b)}</b><span class="s">{E(c)}</span></div><div>'
            + "".join(f'<span class="tagl">{E(t)}</span>' for t in tags) + "</div></div>"
            for a, b, c, tags in p["weeks"])
        lockmsg = "" if p["open"] else '<div class="lockmsg"><span>Unlocks when we start</span></div>'
        panes += (f'<div class="phd{on}{"" if p["open"] else " lockd"}" data-p="{i}"><div class="mh"><div class="lbl acc">Phase {i+1} · {E(p["days"])}</div>'
                  f'<h3>{E(p["title"])}</h3></div><div class="wks">{wks}</div>{lockmsg}</div>')

    fn = d.get("funnel")
    funnel = ""
    if fn:
        def fstat(st):
            if st.startswith("live:"):
                return f'<div class="n" data-live="{E(st[5:])}"></div>'
            return f'<div class="n">{E(st)}</div>' if st else ""
        steps = "".join(
            f'<div class="fs f-{E(x["state"])}"><div class="lbl">{i+1} · {E(x["label"])}</div>{fstat(x["stat"])}'
            f'<b>{E(x["title"])}</b><span class="s">{E(x["note"])}</span></div>'
            for i, x in enumerate(fn["steps"]))
        funnel = (f'<div class="sec"><div class="lbl acc">{E(fn["label"])}</div><h2>{fn["title_html"]}</h2>'
                  f'<p class="lead">{E(fn["lead"])}</p><div class="funnel">{steps}</div>'
                  '<div class="flegend"><span><i class="f-live"></i>Working now</span><span><i class="f-next"></i>Next up</span><span><i class="f-locked"></i>Unlocks when we start</span></div></div>')
    streams = "".join(f'<div class="st"><div class="lbl">{E(a)}</div><b>{E(b)}</b><p>{E(c)}</p></div>' for a, b, c in d["streams"])

    if cold:
        res_gate = gate("cold", "Your plan", ["Series plan: " + re_title(se["title_html"]) + ", " + str(len(se["episodes"])) + "-episode map", "Ep. 1 thumbnail mock", f'{len(ide["items"])} video ideas built on your best videos'])
        sch_gate = gate("cold", "Your 90-day plan", ["3 phases, built around your tournaments", "Week-by-week uploads, tests and launches", "Goals for subscribers, uploads and your email list"])
        earn_gate = gate("cold", "Earnings", ["Your fan funnel, from viewer to paying fan", "Which income stream to launch first", "An earnings tracker for memberships, sponsors and merch"])
    else:
        res_gate = sch_gate = ""
        earn_gate = gate("warm", "Earnings", ["Your Money plan: merch, memberships, sponsor one-pager", "Earnings tracker, monthly and annual", "Welcome emails and the support step of your funnel"]) if warm else ""
    if full:
        for p in pl["phases"]:
            p["open"] = True
        locked = "".join(card_open(x, d.get("handoff_url", ""), "Ready in your handoff folder") for x in d["locked"])
        locked_title = d.get("full_locked_title", "Your founding month files")
    else:
        locked = "".join(card_lock(x, "Founding month") for x in d["locked"])
        locked_title = d["locked_title"]
    if full:
        btns, panes = "", ""
        for i, p in enumerate(pl["phases"]):
            on = " on" if i == 0 else ""
            btns += (f'<button class="ph{on}" data-p="{i}"><span class="lbl">Phase {i+1}</span><span class="pd">{E(p["days"])}</span>'
                     f'<b>{E(p["title"])}</b><span class="s">{E(p["when"])} · Open</span></button>')
            wks = "".join(
                f'<div class="wk"><div class="lbl">{E(a)}</div><div><b>{E(b)}</b><span class="s">{E(c)}</span></div><div>'
                + "".join(f'<span class="tagl">{E(t)}</span>' for t in tags) + "</div></div>"
                for a, b, c, tags in p["weeks"])
            panes += (f'<div class="phd{on}" data-p="{i}"><div class="mh"><div class="lbl acc">Phase {i+1} · {E(p["days"])}</div>'
                      f'<h3>{E(p["title"])}</h3></div><div class="wks">{wks}</div></div>')

    chip = lambda t: f'<span class="chip">{t}</span>'
    n_streams_live = sum(1 for x in d["streams"] if x[0].lower() != "not set up")
    goal0 = pl["goals"][0] if pl["goals"] else None
    chips = {
        "resources": ([f'<b>{len(d["sent"])}</b> sent to you', 'Your plan opens after a call'] if cold else
                      [f'<b>{len(ide["items"]) + 1}</b> new · {E(ide["date"])}', f'<b>{len(d["sent"])}</b> sent to you',
                       (f'<b>{len(d["locked"])}</b> files ready' if full else f'<b>{len(d["locked"])}</b> unlock in your founding month')]),
        "performance": [f'<b>{len(d["videos"])}</b> long videos tracked', 'Public YouTube data, refreshed hourly'],
        "schedule": (['Opens after a 20-minute call'] if cold else
                     [f'Next · <b>{E(s["next_date"])}</b> {E(s["next_label"])}', 'All 3 phases · <b>open</b>' if full else 'Phase 1 · <b>open</b>'] + ([f'{E(goal0["label"])} · <b>{E(goal0["value"])}</b> {E(goal0["of"])}'] if goal0 else [])),
        "earnings": ([f'<b>{n_streams_live} of {len(d["streams"])}</b> streams live', 'Real numbers only, never estimates'] if full else
                     ['Opens after a 20-minute call' if cold else 'Opens in your founding month']),
    }
    titles = {"resources": "Resources", "performance": "Performance", "schedule": "Schedule", "earnings": "Earnings"}
    mini = ('<div class="mini"><img class="av" src="img/avatar.jpg" alt=""><div class="mt"><div class="lbl acc">' + E(d["name"]) + ' · Studio</div>'
            + "".join(f'<h1 data-t="{k}">{v}</h1>' for k, v in titles.items()) + '</div>'
            + "".join(f'<div class="chips" data-t="{k}">' + "".join(chip(c) for c in v) + '</div>' for k, v in chips.items()) + '</div>')
    page_data = {"slug": code_slug, "name": d["name"], "subs": s["subscribers"], "view": view,
                 "videos": d["videos"], "earnings": d.get("earnings", {}) if full else {},
                 "limit": 3 if cold else 0, "base": base, "preview": preview}
    hero_note = d.get("hero_note", {}).get(view, d["updated_note"])
    next_date, next_label = (("20 min", "Book a call with Morgan") if cold else (s["next_date"], s["next_label"]))
    data_js = json.dumps(page_data, ensure_ascii=False).replace("</", "<\\/")

    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>{E(d["name"])} · Studio · MKS Storyworks</title>
<link rel="icon" href="/favicon.ico">
<link rel="preload" href="/assets/fonts/inter-tight.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="img/hero.jpg" as="image" fetchpriority="high">
<link rel="stylesheet" href="/for/studio.css">
</head>
<body>
<div class="amb" style="background-image:url('img/hero.jpg')"></div>
<header class="nav" id="nav">
  <a class="mark" href="#overview">MKS Storyworks</a>
  <nav class="tabs" aria-label="Studio">
    <a href="#overview" data-t="overview">Overview</a>
    <a href="#resources" data-t="resources">Resources</a>
    <a href="#performance" data-t="performance">Performance</a>
    <a href="#schedule" data-t="schedule">Schedule</a>
    <a href="#earnings" data-t="earnings">Earnings</a>
  </nav>
  <a class="cta" href="/book" target="_blank" rel="noopener">Book a call</a>
</header>

<div class="hero" style="background-image:url('img/hero.jpg')">
  <div class="ht">
    <img class="av" src="img/avatar.jpg" alt="">
    <div>
      <div class="lbl acc">{E(d["name"])} · Studio</div>
      <h1>{d["title_html"]}</h1>
      <p>Updated {E(d["updated"])}. {E(hero_note)}</p>
    </div>
  </div>
</div>

{mini}

<div class="strip">
  <div><div class="lbl"><span class="live"></span>Subscribers · live</div><div class="n" id="subs">0</div><div class="s">{E(s["subscribers_note"])}</div></div>
  <div><div class="lbl">Typical views</div><div class="n" id="typ"></div><div class="s" id="typn"></div></div>
  <a class="mp" id="top" href="#" target="_blank" rel="noopener"><img alt=""><div><div class="lbl">Most popular</div><div class="n acc"></div><div class="s"></div></div></a>
  <div><div class="lbl">Next</div><div class="n">{E(next_date)}</div><div class="s">{E(next_label)}</div></div>
</div>

<main id="main">
<!-- OVERVIEW -->
<section class="pane" id="p-overview">
  {welcome}
  {audit_sec if cold else ""}
  <div class="sec"{' hidden' if cold else ''}>
    <div class="row"><div><div class="lbl acc">New this week</div></div></div>
    <a class="feat" href="#resources">
      <div class="im"><img src="img/{se["img"]}" alt="">{tm(se["badge"], se["thumb_html"])}</div>
      <div class="tx"><div class="lbl">{E(d["featured"]["label"])}</div><h3>{E(d["featured"]["title"])}</h3><p>{E(d["featured"]["text"])}</p><div class="go">Open in Resources</div></div>
    </a>
  </div>
  <div class="sec">
    <div class="row"><div class="lbl">Resources</div><a href="#resources">See all</a></div>
    <div class="cards">{ov_cards}</div>
  </div>
  <div class="sec two">
    <div>
      <div class="row"><div class="lbl">Coming up</div>{"" if cold else '<a href="#schedule">Full schedule</a>'}</div>
      <div class="list">{coming}</div>
    </div>
    <div>
      <div class="row"><div class="lbl">Earnings</div><a href="#earnings">Details</a></div>
      <div class="n" style="color:var(--mute)" id="esum">{"Not set up yet" if full else "Locked"}</div>
      <p class="s" style="margin-top:6px">{"Memberships, an email list and sponsors show up here once they're live." if full else E(GATES[view][0]) + "."}</p>
    </div>
  </div>
</section>

<!-- RESOURCES -->
<section class="pane" id="p-resources">
  {res_gate}
  <div class="sec"{' hidden' if cold else ''}>
    <div class="lbl acc">New · {E(se["date"])}</div>
    <h2>{se["title_html"]}</h2>
    <p class="lead">{E(se["lead"])}</p>
    <div class="feat" style="margin-top:20px">
      <div class="im"><img src="img/{se["img"]}" alt="" loading="lazy" decoding="async">{tm(se["badge"], se["thumb_html"])}</div>
      <div class="tx"><div class="lbl">{E(se["thumb_label"])}</div><h3>{E(se["thumb_title"])}</h3><p>{E(se["thumb_text"])}</p></div>
    </div>
    <div class="eps">{eps}</div>
  </div>
  <div class="sec"{' hidden' if cold else ''}>
    <div class="lbl acc">New · {E(ide["date"])}</div>
    <h2>{E(ide["title"])}</h2>
    <p class="lead">{E(ide["lead"])}</p>
    <div class="cards" style="grid-template-columns:repeat(3,1fr);margin-top:20px">{ideas}</div>
  </div>
  <div class="sec">
    <div class="lbl">Sent to you</div>
    <h2>Earlier work</h2>
    <div class="cards" style="margin-top:16px">{sent}</div>
  </div>
  <div class="sec">
    <div class="lbl">{"Your files" if full else "When we start"}</div>
    <h2>{E(locked_title)}</h2>
    {locked_note}
    <div class="cards{locked_cls}" style="margin-top:16px">{locked}</div>
  </div>
</section>

<!-- PERFORMANCE -->
<section class="pane" id="p-performance">
  <div class="sec">
    <div class="lbl">Performance</div>
    <h2>{d["performance"]["title_html"]}</h2>
    <p class="lead">{E(d["performance"]["lead"])}</p>
  </div>
  <div class="sec chart">
    <div class="row" style="margin:0"><div class="lbl">Views per long video, oldest to newest</div><div class="lbl"><span class="acc">■</span> 30%+ above typical</div></div>
    <div class="bars" id="bars"></div>
    <div class="axis"><span id="ax0"></span><span id="ax1"></span></div>
  </div>
  <div class="sec">
    <div class="row"><div class="lbl">Every long video · outlier score vs. your typical <span id="typ2"></span> · click to watch</div><div class="seg" id="sort"><button class="on" data-s="i">Newest</button><button data-s="v">Most viewed</button><button data-s="x">Outliers</button></div></div>
    <div class="vgrid" id="vgrid"></div>
    {gate("cold", "Every video", [f'All {len(d["videos"])} long videos with outlier scores', "Why your best videos worked", "Click-through rate and retention from your YouTube Studio"]) if cold else ""}
    <p class="src">Outlier score = a video's views divided by your typical views. 2x or more means it broke out. Public YouTube data, refreshed hourly. Once we work together, this tab adds click-through rate, retention and returning viewers from your YouTube Studio.</p>
  </div>
</section>

<!-- SCHEDULE -->
<section class="pane" id="p-schedule">
  {sch_gate}
  <div class="sec"{' hidden' if cold else ''}>
    <div class="lbl acc">{E(pl["label"])}</div>
    <h2>{pl["title_html"]}</h2>
    <p class="lead">{E(pl.get("lead_full", pl["lead"]) if full else pl["lead"])}</p>
    <div class="upn"><span class="lbl">Up next</span><b>{E(pl["up_next"])}</b><span class="s">{E(pl["done"])}</span></div>
  </div>
  <div class="sec goals"{' hidden' if cold else ''}>{goals}</div>
  <div class="sec"{' hidden' if cold else ''}>
    <div class="phs">{btns}</div>
    <div class="phwrap">{panes}</div>
  </div>
</section>

<!-- EARNINGS -->
<section class="pane" id="p-earnings">
  {earn_gate}
  <div class="sec"{'' if full else ' hidden'}>
    <div class="lbl">Earnings</div>
    <h2>Income beyond YouTube ads</h2>
  </div>
  <div class="sec ech"{'' if full else ' hidden'}>
    <div class="row" style="margin:0"><div><div class="lbl" id="etitle"></div><div class="n" style="color:var(--mute)" id="etotal">$0</div></div><div class="seg" id="eseg"><button class="on" data-m="m">Monthly</button><button data-m="y">Annual</button></div></div>
    <div class="ebars" id="ebars"></div>
    <div class="exl" id="exl"></div>
    <div class="legend"><span><i style="background:var(--acc)"></i>Memberships</span><span><i style="background:#c9b27c"></i>Sponsors</span><span><i style="background:#8aa4c8"></i>Merch</span><span><i style="background:#b6b3ae"></i>Email and other</span></div>
  </div>
  {"" if cold else funnel}
  <div class="sec"{'' if full else ' hidden'}>
    <div class="lbl">Streams</div>
    <div class="streams" style="margin-top:14px">{streams}</div>
  </div>
  <div class="sec"{'' if full else ' hidden'}>
    <div class="lbl">How fans pay you back</div>
    <h2>Memberships, in plain English</h2>
    <div class="exp" style="margin-top:16px">
      <div><b>What it is</b><p>A Join button on your channel. Fans pick a monthly tier you set and get perks like badges, members-only posts and early videos.</p></div>
      <div><b>What you give</b><p>Easy perks you already have: an early cut of each episode, a monthly Q&amp;A, behind-the-scenes from tournament weeks.</p></div>
      <div><b>Where it goes next</b><p>An email list so you own the relationship, then merch and sponsors once the series has a season behind it.</p></div>
    </div>
  </div>
</section>
</main>

<footer><span>Prepared by Morgan at MKS Storyworks for {E(d["name"])}. Private link, please don't share publicly.</span><span>mksstoryworks.com</span></footer>

<!-- Open alert: Netlify Forms emails Morgan once per visit. No cookies, no personal data. -->
<form name="studio-open" method="POST" data-netlify="true" netlify-honeypot="bot-field" hidden>
  <input type="hidden" name="form-name" value="studio-open"><input name="studio"><input name="bot-field">
</form>
<script id="studio-data" type="application/json">{data_js}</script>
<script src="/for/studio.js" defer></script>
</body>
</html>
"""
    page = strip_hidden(page)  # locked sections are left out of the page entirely, not just hidden
    if base:  # preview copies live two folders down and share the page's images and files
        page = page.replace("'img/", f"'{base}img/").replace('"img/', f'"{base}img/').replace('"files/', f'"{base}files/')
    return page


def strip_hidden(page):
    import re
    out, pos = [], 0
    for m in re.finditer(r'<div class="sec[^"]*" hidden>', page):
        if m.start() < pos:
            continue
        depth, i = 0, m.start()
        for t in re.finditer(r"<div\b|</div>", page[m.start():]):
            depth += 1 if t.group().startswith("<div") else -1
            if depth == 0:
                i = m.start() + t.end()
                break
        out.append(page[pos:m.start()])
        pos = i
    out.append(page[pos:])
    return "".join(out)


def re_title(h):
    import re
    return re.sub(r"<[^>]+>", "", h).replace("The series: ", "")


def main(args):
    files = [DATA / f"{a}.json" for a in args] if args else sorted(DATA.glob("*.json"))
    allow = {}
    for f in sorted(DATA.glob("*.json")):
        d = json.loads(f.read_text())
        allow[f'{d["slug"]}-{d["code"]}'] = {"channel": d["channel_id"], "videos": [v["id"] for v in d["videos"]]}
    for f in files:
        d = json.loads(f.read_text())
        out = ROOT / "for" / f'{d["slug"]}-{d["code"]}' / "index.html"
        page = render(d)
        assert "\u2014" not in page, "no em dashes in site code"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page)
        print("wrote", out.relative_to(ROOT), f"{len(page)//1024} KB ({d.get('access', 'warm')} view)")
        # Morgan's previews of every access level, at an unguessable path under the page
        if d.get("preview_code"):
            for v in VIEWS:
                pv = out.parent / "views" / f'{v}-{d["preview_code"]}' / "index.html"
                pv.parent.mkdir(parents=True, exist_ok=True)
                pv.write_text(render(json.loads(f.read_text()), v, "../../", True))
                print("wrote", pv.relative_to(ROOT), f"({v} preview)")
    fn = ROOT / "netlify" / "functions" / "studios.mjs"
    fn.write_text("// Written by for/_src/build.py. Do not edit by hand.\nexport default " + json.dumps(allow, indent=1) + ";\n")
    print("wrote", fn.relative_to(ROOT))


if __name__ == "__main__":
    main(sys.argv[1:])
