"""The client page for Instagram and website clients ("kind": "instagram" in their JSON).

Same look as the creator studio pages, without anything YouTube: Overview, Your plan, Instagram, Files, Access.
Every stage shows the same page, because these pages are made after the client has started.
Numbers and the plan refresh from /api/studio-progress (see for/studio-ig.js).
"""
import html, json, statistics
from datetime import date, timedelta

E = html.escape


def k(n):
    return f"{n / 1000:.1f}K".replace(".0K", "K") if n >= 1000 else str(n)


def nice(d):
    return f"{d:%b} {d.day}"


def render_ig(d, book, base="", preview=False):
    sc = f'{d["slug"]}-{d["code"]}'
    t0 = date.fromisoformat(d["trial_start"])
    due = {s["id"]: t0 + timedelta(days=s["day"]) for s in d["steps"]}
    end = t0 + timedelta(days=d["trial_days"])
    steps = [{"id": s["id"], "t": s["t"], "who": s.get("who", "mks"), "due": due[s["id"]].isoformat(), "done": s["id"] == "portal"} for s in d["steps"]]
    ig0 = d["ig0"]
    day0 = date.fromisoformat(ig0["date"])
    ig_url = f'https://www.instagram.com/{d["instagram"]}/'
    when = lambda sid: f'<span class="new" data-due="{E(sid)}">{nice(due[sid])}</span>'

    tile = lambda key, label, v: f'<div class="snc" data-k="{key}"><div class="lbl">{label}</div><div class="n">{k(v)}</div><div class="sn-d"><span>Day 0</span></div></div>'
    since = ('<div class="sec"><div class="lbl acc">Since we started</div><h2>Where you started, and where you are <em>now.</em></h2>'
             '<div class="sncs" id="igt" style="margin-top:16px">' + tile("followers", "Instagram followers", ig0["followers"]) + tile("reel_views", "Typical Reel views", ig0["reel_views"]) + '</div>'
             f'<p class="src">Day 0 is {nice(day0)}, {day0.year}. Typical means the middle of your last {len(d["reels"])} Reels. Morgan updates these as we go.</p></div>')
    ask = ('<a class="sec kcard" href="#kickoff"><div><div class="lbl acc">What I need from you</div><h3>Two invites and your testimonials</h3>'
           '<p>Squarespace and Instagram access, plus anything your clients have said about working with you.</p></div>'
           '<div class="kcr"><span class="kcn" id="igneed"></span><span class="go">Show me how</span></div></a>')
    cards = "".join(f'<a class="c" href="#schedule"><div class="im"><img src="img/{E(x["img"])}" alt="" loading="lazy"></div><div class="t">{E(x["title"])}<span>{E(x["text"])}</span>{when(x["step"])}</div></a>' for x in d["building"])
    overview = (f'<div class="sec"><div class="lbl acc">The goal</div><h2 class="iggoal">{E(d["goal"])}</h2></div>' + ask + since
                + f'<div class="sec"><div class="lbl">What we\'re building</div><div class="cards c3" style="margin-top:14px">{cards}</div></div>'
                '<div class="sec"><div class="row"><div class="lbl">Coming up</div><a href="#schedule">Full plan</a></div><div class="list" id="ignext"></div></div>')

    plan = (f'<div class="sec"><div class="lbl acc">Your {d["trial_days"]} days</div><h2>{nice(t0)} to {nice(end)}, <em>step by step.</em></h2>'
            f'<p class="lead">What lands when, and who has it.</p><div class="igp" id="igplan"></div></div>')

    mx = max(r["views"] for r in d["reels"])
    typ = statistics.median(r["views"] for r in d["reels"])
    reels = "".join(
        f'<a class="igr{" hi" if r["views"] >= 2 * typ else ""}" href="https://www.instagram.com/reel/{E(r["id"])}/" target="_blank" rel="noopener"><img src="img/r/{E(r["id"])}.jpg" alt="Reel from {nice(date.fromisoformat(r["date"]))}" loading="lazy">'
        f'<div><b>{k(r["views"])}</b><span>{nice(date.fromisoformat(r["date"]))}, {r["date"][:4]}</span><i><em style="width:{max(2, round(r["views"] / mx * 100))}%"></em></i></div></a>' for r in d["reels"])
    ins = "".join(f'<div class="ins"><div class="n acc">{E(x["n"])}</div><b>{E(x["title"])}</b><p>{E(x["text"])}</p></div>' for x in d["insights"])
    insta = (f'<div class="sec"><div class="lbl acc">Instagram · Day 0</div><h2>What your page <em>tells us.</em></h2><div class="inss">{ins}</div></div>'
             f'<div class="sec"><div class="row"><div class="lbl">Your last {len(d["reels"])} Reels</div><a href="{E(ig_url)}" target="_blank" rel="noopener">@{E(d["instagram"])}</a></div>'
             f'<div class="igrs">{reels}</div><p class="src">{E(d["reels_note"])}</p></div>')

    rows = "".join(
        (f'<a class="mv" href="files/{E(x["file"])}" data-view="{"pdf" if x["file"].endswith(".pdf") else "image"}" data-title="{E(x["title"])}">' if x.get("file") else '<div class="mv">')
        + f'<div class="mvt"><b>{E(x["title"])}</b><span>{E(x["text"])}</span></div>'
        + ('<span class="due">Open</span></a>' if x.get("file") else f'<span class="due" data-due="{E(x["step"])}">{nice(due[x["step"]])}</span></div>') for x in d["files"])
    files = f'<div class="sec"><div class="lbl acc">Your files</div><h2>Everything lands <em>here.</em></h2><p class="lead">Each one opens on this page the day it\'s ready.</p><div class="mvs">{rows}</div></div>'

    acc = "".join(
        f'<div class="sec igacc" data-step="{E(c["step"])}"><div class="row"><h3 class="h3">{E(c["title"])}</h3><span class="kcn" data-st>Waiting for you</span></div><p class="lead">{E(c["lead"])}</p>'
        '<ol class="igol">' + "".join(f"<li>{E(s)}</li>" for s in c["steps"]) + '</ol></div>' for c in d["access_cards"])
    up = d["upload"]
    # studio.js drives the upload box and expects a kickoff form next to it; these clients have no questionnaire, so it is empty and hidden
    upload = ('<div hidden><form id="kform" data-total="0"></form><b id="kbar"></b><span id="kcount"></span><span id="kstate"></span><span id="kstate2"></span><button type="button" id="ksend"></button><input type="checkbox" id="knone"></div>'
              f'<div class="sec kos kup" id="kickoff-files"><div class="row"><h3 class="h3">{E(up["title"])}</h3><span class="kosc" id="kfc"></span></div><p class="lead">{E(up["lead"])}</p>'
              '<div class="kchk">' + "".join(f"<span>{E(c)}</span>" for c in up["checklist"]) + '</div>'
              '<label class="kdrop" id="kdrop"><input type="file" id="kfile" multiple hidden><span class="kdi" aria-hidden="true"></span><b>Drop files here or tap to choose</b><span>Screenshots, photos, PDFs, video clips. Up to 10 GB each.</span></label>'
              '<div class="kfiles" id="kfiles"></div><p class="koerr" id="kuperr" hidden></p>'
              '<label class="koq" style="margin-top:18px"><span class="kol">Or paste a Google Drive or Dropbox folder link</span><div class="klink"><input class="koin" id="klink" placeholder="https://drive.google.com/..." autocomplete="off"><button type="button" class="kbtn2" id="klinkb">Save link</button></div></label></div>')
    access = ('<div class="sec"><div class="lbl acc">What I need from you</div><h2>Access, <em>without passwords.</em></h2>'
              f'<p class="lead">Please never send a password. Both invites take about two minutes, and you can remove me any time.</p></div><div class="ig2">{acc}</div>' + upload)

    tabs = [("overview", "Overview", overview), ("schedule", "Your plan", plan), ("performance", "Instagram", insta), ("resources", "Files", files), ("kickoff", "Access", access)]
    chips = {"schedule": [f'Ends <b>{nice(end)}</b>', '<span id="igdone"></span>'], "performance": [f'<b>{k(ig0["followers"])}</b> followers', f'<b>{len(d["reels"])}</b> Reels checked'],
             "resources": [f'<b>{len(d["files"])}</b> files planned'], "kickoff": ["Invites only, no passwords"]}
    mini = (f'<div class="mini"><img class="av" src="img/avatar.jpg" alt=""><div class="mt"><div class="lbl acc">{E(d["name"])} · Studio</div>'
            + "".join(f'<h1 data-t="{t}">{E(n)}</h1>' for t, n, _ in tabs[1:]) + '</div>'
            + "".join(f'<div class="chips" data-t="{t}">' + "".join(f'<span class="chip">{c}</span>' for c in v) + '</div>' for t, v in chips.items()) + '</div>')
    data = json.dumps({"kind": "instagram", "slug": sc, "name": d["name"], "first": d["first"], "view": "full", "videos": [], "steps": steps, "base": base, "preview": preview}, ensure_ascii=False).replace("</", "<\\/")
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<title>{E(d["name"])} · Studio · MKS Storyworks</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="MKS Storyworks">
<meta property="og:title" content="{E(d["name"])} · Studio">
<meta property="og:description" content="Your plan, your Instagram and your files, in one place.">
<meta property="og:image" content="https://mksstoryworks.com/for/{sc}/img/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico">
<link rel="preload" href="/assets/fonts/inter-tight.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/for/studio.css">
</head>
<body data-level="full">
<div class="amb" style="background-image:url('img/hero.jpg')"></div>
<header class="nav" id="nav">
  <a class="mark" href="#overview"><img src="/assets/img/brand/mks-logo-horizontal-white.svg" alt="MKS Storyworks" width="132" height="34"></a>
  <button class="mtog" type="button" aria-expanded="false" aria-controls="tabs" aria-label="Menu"><span id="mcur">Overview</span></button>
  <nav class="tabs" id="tabs" aria-label="Studio">{"".join(f'<a href="#{t}" data-t="{t}">{E(n)}</a>' for t, n, _ in tabs)}</nav>
  <a class="cta" href="{E(book)}" target="_blank" rel="noopener">Book a call</a>
</header>
<div class="hero hm" style="background-image:url('img/hero.jpg');background-position:{E(d["hero_pos"])};--him:url('/for/{d["slug"]}-{d["code"]}/img/hero-m.jpg')">
  <div class="ht"><img class="av" src="img/avatar.jpg" alt=""><div><div class="lbl acc">{E(d["name"])} · Studio</div><h1>{d["title_html"]}</h1>
  <p>Your {d["trial_days"]}-day trial, {nice(t0)} to {nice(end)}. Updated {E(d["updated"])}.</p></div></div>
</div>
{mini}
<main id="main">
{"".join(f'<section class="pane" id="p-{t}">{body}</section>' for t, _, body in tabs)}
</main>
<footer><span>Prepared by Morgan at MKS Storyworks for {E(d["name"])}. Private link, please don't share publicly.</span><span>mksstoryworks.com</span></footer>
<form name="studio-open" method="POST" data-netlify="true" netlify-honeypot="bot-field" hidden>
  <input type="hidden" name="form-name" value="studio-open"><input name="studio"><input name="bot-field">
</form>
<script id="studio-data" type="application/json">{data}</script>
<script src="/for/studio.js" defer></script>
<script src="/for/studio-ig.js" defer></script>
</body>
</html>
"""
    assert "\u2014" not in page, "no em dashes in site code"
    return page
