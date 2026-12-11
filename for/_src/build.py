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


def card_lock(x):
    return (f'<div class="c lock"><div class="im"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async"></div>'
            f'<div class="t">{E(x["title"])}<span>{E(x["text"])}</span></div></div>')


def render(d):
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
    ov_cards = (f'<a class="c" href="#resources"><div class="im"><img src="img/{ide["items"][0]["img"]}" alt=""></div>'
                f'<div class="t">{len(ide["items"])} video ideas<span class="new">New · {E(ide["date"])}</span></div></a>'
                + sent_small + (card_lock(d["locked"][0]) if d["locked"] else ""))

    def cu(r):
        text, when, link, hi = r
        t = f'<a href="{E(link)}" style="text-decoration:none">{E(text)}</a>' if link else f"<span>{E(text)}</span>"
        cls = ' class="acc"' if hi else ""
        return f'<div>{t}<span{cls}>{E(when)}</span></div>'
    coming = "".join(cu(r) for r in d["coming_up"])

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

    chip = lambda t: f'<span class="chip">{t}</span>'
    n_streams_live = sum(1 for x in d["streams"] if x[0].lower() != "not set up")
    goal0 = pl["goals"][0] if pl["goals"] else None
    chips = {
        "resources": [f'<b>{len(ide["items"]) + 1}</b> new · {E(ide["date"])}', f'<b>{len(d["sent"])}</b> sent to you', f'<b>{len(d["locked"])}</b> unlock when we start'],
        "performance": [f'<b>{len(d["videos"])}</b> long videos tracked', 'Public YouTube data, refreshed hourly'],
        "schedule": [f'Next · <b>{E(s["next_date"])}</b> {E(s["next_label"])}', f'Phase 1 · <b>open</b>'] + ([f'{E(goal0["label"])} · <b>{E(goal0["value"])}</b> {E(goal0["of"])}'] if goal0 else []),
        "earnings": [f'<b>{n_streams_live} of {len(d["streams"])}</b> streams live', 'Real numbers only, never estimates'],
    }
    titles = {"resources": "Resources", "performance": "Performance", "schedule": "Schedule", "earnings": "Earnings"}
    mini = ('<div class="mini"><img class="av" src="img/avatar.jpg" alt=""><div class="mt"><div class="lbl acc">' + E(d["name"]) + ' · Studio</div>'
            + "".join(f'<h1 data-t="{k}">{v}</h1>' for k, v in titles.items()) + '</div>'
            + "".join(f'<div class="chips" data-t="{k}">' + "".join(chip(c) for c in v) + '</div>' for k, v in chips.items()) + '</div>')
    page_data = {"slug": code_slug, "name": d["name"], "subs": s["subscribers"],
                 "videos": d["videos"], "earnings": d.get("earnings", {})}
    data_js = json.dumps(page_data, ensure_ascii=False).replace("</", "<\\/")

    return f"""<!DOCTYPE html>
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
      <p>Updated {E(d["updated"])}. {E(d["updated_note"])}</p>
    </div>
  </div>
</div>

{mini}

<div class="strip">
  <div><div class="lbl"><span class="live"></span>Subscribers · live</div><div class="n" id="subs">0</div><div class="s">{E(s["subscribers_note"])}</div></div>
  <div><div class="lbl">Typical views</div><div class="n" id="typ"></div><div class="s" id="typn"></div></div>
  <a class="mp" id="top" href="#" target="_blank" rel="noopener"><img alt=""><div><div class="lbl">Most popular</div><div class="n acc"></div><div class="s"></div></div></a>
  <div><div class="lbl">Next</div><div class="n">{E(s["next_date"])}</div><div class="s">{E(s["next_label"])}</div></div>
</div>

<main id="main">
<!-- OVERVIEW -->
<section class="pane" id="p-overview">
  {welcome}
  <div class="sec">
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
      <div class="row"><div class="lbl">Coming up</div><a href="#schedule">Full schedule</a></div>
      <div class="list">{coming}</div>
    </div>
    <div>
      <div class="row"><div class="lbl">Earnings</div><a href="#earnings">Details</a></div>
      <div class="n" style="color:var(--mute)" id="esum">Not set up yet</div>
      <p class="s" style="margin-top:6px">Memberships, an email list and sponsors show up here once they're live.</p>
    </div>
  </div>
</section>

<!-- RESOURCES -->
<section class="pane" id="p-resources">
  <div class="sec">
    <div class="lbl acc">New · {E(se["date"])}</div>
    <h2>{se["title_html"]}</h2>
    <p class="lead">{E(se["lead"])}</p>
    <div class="feat" style="margin-top:20px">
      <div class="im"><img src="img/{se["img"]}" alt="" loading="lazy" decoding="async">{tm(se["badge"], se["thumb_html"])}</div>
      <div class="tx"><div class="lbl">{E(se["thumb_label"])}</div><h3>{E(se["thumb_title"])}</h3><p>{E(se["thumb_text"])}</p></div>
    </div>
    <div class="eps">{eps}</div>
  </div>
  <div class="sec">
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
    <div class="lbl">When we start</div>
    <h2>{E(d["locked_title"])}</h2>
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
    <p class="src">Outlier score = a video's views divided by your typical views. 2x or more means it broke out. Public YouTube data, refreshed hourly. Once we work together, this tab adds click-through rate, retention and returning viewers from your YouTube Studio.</p>
  </div>
</section>

<!-- SCHEDULE -->
<section class="pane" id="p-schedule">
  <div class="sec">
    <div class="lbl acc">{E(pl["label"])}</div>
    <h2>{pl["title_html"]}</h2>
    <p class="lead">{E(pl["lead"])}</p>
    <div class="upn"><span class="lbl">Up next</span><b>{E(pl["up_next"])}</b><span class="s">{E(pl["done"])}</span></div>
  </div>
  <div class="sec goals">{goals}</div>
  <div class="sec">
    <div class="phs">{btns}</div>
    <div class="phwrap">{panes}</div>
  </div>
</section>

<!-- EARNINGS -->
<section class="pane" id="p-earnings">
  <div class="sec">
    <div class="lbl">Earnings</div>
    <h2>Income beyond YouTube ads</h2>
  </div>
  <div class="sec ech">
    <div class="row" style="margin:0"><div><div class="lbl" id="etitle"></div><div class="n" style="color:var(--mute)" id="etotal">$0</div></div><div class="seg" id="eseg"><button class="on" data-m="m">Monthly</button><button data-m="y">Annual</button></div></div>
    <div class="ebars" id="ebars"></div>
    <div class="exl" id="exl"></div>
    <div class="legend"><span><i style="background:var(--acc)"></i>Memberships</span><span><i style="background:#c9b27c"></i>Sponsors</span><span><i style="background:#8aa4c8"></i>Merch</span><span><i style="background:#b6b3ae"></i>Email and other</span></div>
  </div>
  {funnel}
  <div class="sec">
    <div class="lbl">Streams</div>
    <div class="streams" style="margin-top:14px">{streams}</div>
  </div>
  <div class="sec">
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
        print("wrote", out.relative_to(ROOT), f"{len(page)//1024} KB")
    fn = ROOT / "netlify" / "functions" / "studios.mjs"
    fn.write_text("// Written by for/_src/build.py. Do not edit by hand.\nexport default " + json.dumps(allow, indent=1) + ";\n")
    print("wrote", fn.relative_to(ROOT))


if __name__ == "__main__":
    main(sys.argv[1:])
