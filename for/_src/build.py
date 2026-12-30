#!/usr/bin/env python3
"""Build private creator studio pages.

    python3 for/_src/build.py            # every creator in for/_src/data/
    python3 for/_src/build.py alexa-melton

Reads for/_src/data/<slug>.json and writes:
  for/<slug>-<code>/index.html                 static copy at the creator's starting access level
  for/<slug>-<code>/views/<level>-<preview>/   Morgan's previews of every level
  netlify/functions/studio-page/pages.mjs      every level of every page, served by the studio-page
                                               function at the real URL, so the page a creator sees
                                               follows their current access level
  netlify/functions/*/studios.mjs              the list of studios the functions answer for

Access levels: cold (before booking), warm (after booking), full (founding month).
Locked areas are left out of the HTML entirely. Teasers behind locks are placeholders.
Standard library only.
"""
import html, json, os, pathlib, re, sys

from ig_page import render_ig

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / "for" / "_src" / "data"
FUNCS = ROOT / "netlify" / "functions"
KICKOFF = json.loads((ROOT / "for" / "_src" / "kickoff.json").read_text())
E = html.escape  # plain text fields are escaped; *_html fields are trusted markup we write
VIEWS = ("cold", "warm", "full")
# founding spots shown on the end card; set SPOTS_LEFT to a number only while it is true
SPOTS_TOTAL, SPOTS_LEFT = 5, 2
# free trial length: 14 days, except creators promised the original 30 ("trial_days": 30 in their JSON)
TRIAL_DAYS = 14


def after_trial(d, x):
    """14-day creators: the money plan and the kits come with the retainer, not the trial."""
    if d.get("trial_days", TRIAL_DAYS) >= 30:
        return False
    tl = x["title"].lower()
    return "money" in tl or "kit" in tl or "graphics" in tl


def trial_files(d):
    """14-day creators: the file cards show what the free trial delivers (Free trial SOP), then what comes after it."""
    if d.get("trial_days", TRIAL_DAYS) >= 30 or not d.get("locked"):
        return
    new = {"brand deck": ("Refreshed brand identity", "Up to 3 options built around you. You pick 1"),
           "performance report": ("Channel refresh", "Banner, bio, links and playlists, live on your channel"),
           "90-day calendar": ("Starter plan", "One page to run with: 5 video ideas and a series for later")}
    out = [dict(x, title=new[x["title"].lower()][0], text=new[x["title"].lower()][1]) if x["title"].lower() in new and not x.get("file") else x for x in d["locked"]]
    d["locked"] = sorted(out, key=lambda x: after_trial(d, x))


def trialize(html, d):
    """14-day creators: the 30-day founding month copy becomes the 14-day free trial."""
    if d.get("trial_days", TRIAL_DAYS) >= 30:
        return html
    for a, b in [
        ("Week 1: your brand deck and series kit. Weeks 2 and 3: two videos packaged and thumbnail-tested. Week 4: your money plan and sponsor one-pager. The first 30 days are on me.",
         f"Week 1: your brand audit and a refreshed brand identity. Week 2: your channel refresh{d.get('trial_extra', '')} and a one-page starter plan. On day 14 we compare before and after. The first 14 days are on me."),
        ("Claim free 30 days", "Claim free 14 days"), ("first 30 days", "first 14 days"),
        ("Founding month", "Free trial"), ("founding month", "free trial"),
        # money plan and kits come after the trial
        ("Your series kit: thumbnail template, end cards and IG covers, your 90-day calendar and money tracker.",
         "Your refreshed brand identity, your channel refresh and a one-page starter plan."),
        ("Money · in your free trial", "Money · after the trial"),
    ]:
        html = html.replace(a, b)
    html = re.sub(r'(<div class="lbl acc">Money</div><h[23]>)Unlocks when you start your free trial(</h[23]>)<p( class="lead")?>[^<]*</p>',
                  lambda m: f'{m.group(1)}Opens after your free trial{m.group(2)}<p{m.group(3) or ""}>Your money plan and earnings tracker come with the monthly plan, once the trial shows what works.</p>', html)
    return html
CALENDLY = "https://calendly.com/morgan-mksstoryworks/20min"


def share_image(d, folder):
    """img/share.jpg (1200x630) for link previews, cut from the hero at the same focus point."""
    try:
        from PIL import Image
        src = os.path.join(folder, "img", "hero.jpg")
        if not os.path.exists(src): return
        im = Image.open(src).convert("RGB"); W, H = 1200, 630
        r = max(W / im.width, H / im.height); im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
        px, py = [float(x.strip("%")) / 100 for x in (d.get("hero_pos") or "50% 50%").split()[:2]]
        x, y = round((im.width - W) * px), round((im.height - H) * py)
        im.crop((x, y, x + W, y + H)).save(os.path.join(folder, "img", "share.jpg"), quality=84)
        hc = d.get("hero_crop_m")  # phone: [left, top, right, bottom] as fractions of hero.jpg, shown above the title
        if hc:
            im = Image.open(src).convert("RGB")
            box = [round(hc[0] * im.width), round(hc[1] * im.height), round(hc[2] * im.width), round(hc[3] * im.height)]
            im.crop(box).resize((900, round(900 * .78)), Image.LANCZOS).save(os.path.join(folder, "img", "hero-m.jpg"), quality=84)
    except Exception as e:
        print("share image skipped:", e)


def book_url(slug_code):
    # utm_content tells the Calendly webhook which studio to unlock
    return f"{CALENDLY}?utm_source=studio&utm_content={slug_code}"


def tm(badge, thumb_html):
    u = f"<u>{E(badge)}</u>" if badge else ""
    return f'<div class="tm">{u}<b>{thumb_html}</b></div>'


def card_lock(x, msg):
    return (f'<div class="c lock"><div class="im" data-lock="{E(msg)}"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async"></div>'
            f'<div class="t">{E(x["title"])}<span>{E(x["text"])}</span></div></div>')


def pdf_pages(slug_dir, name):
    """Render a PDF in files/ to page images once, so it reads inside the page on any device."""
    import glob, subprocess
    src = os.path.join(slug_dir, "files", name)
    out = os.path.join(slug_dir, "files", "pages", os.path.splitext(name)[0])
    if not os.path.exists(src): return 0
    if not glob.glob(out + "/p-*.jpg"):
        os.makedirs(out, exist_ok=True)
        subprocess.run(["pdftoppm", "-r", "110", "-jpeg", "-jpegopt", "quality=78", src, out + "/p"], check=True)
        for f in glob.glob(out + "/p-*.jpg"):   # p-01.jpg / p-1.jpg -> p-1.jpg
            n = int(os.path.basename(f)[2:-4]); os.rename(f, f"{out}/p-{n}.jpg")
    return len(glob.glob(out + "/p-*.jpg"))


VIEW_DIR = None   # set per creator in build(): for/<slug>-<code>


def k_(n):
    if not n:
        return "-"
    n = float(n)
    return f"{n / 1e6:.2f}M" if n >= 1e6 else f"{round(n / 1e3)}K" if n >= 1e4 else f"{int(n):,}"


def grade(score):
    """Letter grade, same scale as the audit PDFs: A 90+, B 80+, C 70+, D 60+, else F."""
    for g, cut in (("A", 90), ("B", 80), ("C", 70), ("D", 60)):
        if score >= cut:
            return g
    return "F"


def view_attrs(name, title):
    """Attributes that open a file in the in-page viewer instead of a new tab."""
    kind = "video" if name.endswith(".mp4") else "pdf" if name.endswith(".pdf") else "image"
    pages = pdf_pages(VIEW_DIR, name) if kind == "pdf" and VIEW_DIR else 0
    return (f'href="files/{E(name)}" data-view="{kind}" data-title="{E(title)}"'
            + (f' data-pages="{pages}" data-base="files/pages/{E(os.path.splitext(name)[0])}/"' if pages else ""))


def card_open(x, url, note):
    if x.get("file"):
        tag, end = (f'a {view_attrs(x["file"], x["title"])}', "a")
    else:
        tag, end, note = "div", "div", note if not url else note
    return (f'<{tag} class="c"><div class="im"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async"></div>'
            f'<div class="t">{E(x["title"])}<span>{E(x["text"])}</span><span class="new">{E(note)}</span></div></{end}>')


# ---------- placeholder teasers that sit blurred behind a lock (no real locked data) ----------
def tz_calendar():
    pills = {1: ("Plan the month", "e"), 2: ("Long video", ""), 4: ("Shorts", "s"), 6: ("Thumbnail test", "e"), 9: ("Long video", ""),
             11: ("Shorts", "s"), 12: ("Email", "e"), 16: ("Long video", ""), 18: ("Shorts", "s"), 20: ("Community post", "e"),
             23: ("Long video", ""), 25: ("Email", "e"), 26: ("Shorts", "s"), 30: ("Long video", ""), 32: ("Monthly report", "e")}
    cells = "".join(f'<div class="tzd"><span>{i + 1 if i < 31 else i - 30}</span>' + (f'<i class="{pills[i][1]}">{pills[i][0]}</i>' if i in pills else "") + "</div>" for i in range(35))
    days = "".join(f"<b>{d}</b>" for d in ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
    return f'<div class="tz tz-cal"><div class="tzh">January</div><div class="tzw">{days}</div><div class="tzg">{cells}</div></div>'


def phase_calendar(pl, ph):
    """Phase 1 as a real month: each week's tags placed on days (long video Tue, Shorts Thu, the rest Mon/Wed/Sat)."""
    import calendar as _c
    from datetime import date
    months = {m: i for i, m in enumerate(_c.month_name) if m}
    mo = months.get(str(ph.get("when", "")).split()[0], 1)
    yr = int((re.search(r"20\d\d", pl.get("label", "")) or re.search(r"20\d\d", "2027")).group())
    first = date(yr, mo, 1)
    lead = first.weekday()  # Monday = 0
    ndays = _c.monthrange(yr, mo)[1]
    mon1 = 1 + (7 - lead) % 7  # first Monday
    pills = {}
    for wi, w in enumerate(ph.get("weeks", [])[:5]):
        base = mon1 + 7 * wi
        other = iter([0, 2, 5, 1, 3])
        for t in w[3] if len(w) > 3 else []:
            tl = t.lower()
            if "long video" in tl:
                off, cls = 1, ""
            elif "short" in tl:
                off, cls = 3, "s"
            elif "film" in tl:
                off, cls = 5, "e"
            else:
                off, cls = next(other, 0), "e"
            day = base + off
            while day in pills:
                day += 1
            if day <= ndays:
                pills[day] = (t, cls)
        if base <= ndays and base not in pills:
            pills[base] = (f"Week {wi + 1}", "w")
    cells = "".join('<div class="tzd o"></div>' for _ in range(lead))
    cells += "".join(f'<div class="tzd"><span>{n}</span>' + (f'<i class="{pills[n][1]}">{E(pills[n][0])}</i>' if n in pills else "") + "</div>" for n in range(1, ndays + 1))
    cells += "".join('<div class="tzd o"></div>' for _ in range((-(lead + ndays)) % 7))
    days = "".join(f"<b>{x}</b>" for x in ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])
    return (f'<div class="sec"><div class="lbl acc">Your content calendar · Phase 1</div><h2>{_c.month_name[mo]} {yr}, <em>day by day.</em></h2>'
            f'<p class="lead">Phase 1 on a calendar. February and March fill in as we go.</p>'
            f'<div class="tz tz-cal tz-open" style="margin-top:18px"><div class="tzw">{days}</div><div class="tzg">{cells}</div></div>'
            '<div class="flegend"><span><i style="background:rgba(120,183,149,.6)"></i>Long video</span><span><i style="background:rgba(201,178,124,.7)"></i>Shorts</span><span><i style="background:rgba(138,164,200,.7)"></i>Brand, email, filming</span></div></div>')


def money_flow(fl):
    """A creator's own money map: nodes on a grid (col, row), arrows between them, loops drawn as curves.
    Desktop = SVG; phone = the same nodes as a numbered list with the loop called out."""
    import textwrap
    N = fl["nodes"]
    W, H, GX, GY, X0, Y0 = 196, 96, 250, 128, 22, 6
    pos = {k: (X0 + v["col"] * GX, Y0 + v["row"] * GY) for k, v in N.items()}
    maxc = max(v["col"] for v in N.values()); maxr = max(v["row"] for v in N.values())
    vw, vh = X0 * 2 + maxc * GX + W, Y0 + maxr * GY + H + 64
    st = {"live": ("#78b795", "none", "1"), "next": ("#78b795", "6 5", ".85"), "locked": ("rgba(255,255,255,.28)", "4 5", ".6")}
    g = []
    for i, e in enumerate(fl["edges"]):
        a, b = e[0], e[1]
        kind = e[2] if len(e) > 2 else ""
        (ax, ay), (bx, by) = pos[a], pos[b]
        col = "rgba(201,178,124,.85)" if N[b].get("who") == "brand" else "rgba(255,255,255,.55)"
        if kind == "loop":  # back to an earlier node: swing under the row
            sx, sy, ex, ey = ax + W / 2, ay + H, bx + W / 2, by + H
            low = max(ay, by) + H + 52
            d = f"M{sx},{sy} C{sx},{low} {ex},{low} {ex},{ey + 8}"
            col = "#78b795"
        elif abs(ax - bx) < 1:  # same column: straight up or down
            d = (f"M{ax + W/2},{ay} L{bx + W/2},{by + H + 8}" if ay > by else f"M{ax + W/2},{ay + H} L{bx + W/2},{by - 8}")
        elif abs(ay - by) < 1:
            d = f"M{ax + W},{ay + H/2} L{bx - 8},{by + H/2}"
        else:
            sx, sy, ex, ey = ax + W, ay + H / 2, bx - 8, by + H / 2
            mx = (sx + ex) / 2
            d = f"M{sx},{sy} C{mx},{sy} {mx},{ey} {ex},{ey}"
        dash = ' stroke-dasharray="5 6"' if kind == "dash" else ""
        g.append(f'<path d="{d}" fill="none" stroke="{col}" stroke-width="2"{dash} marker-end="url(#mfa{"g" if kind == "loop" else ("b" if col.startswith("rgba(201") else "w")})"/>')
        if len(e) > 3:
            if kind == "loop":
                lx, ly = (ax + bx + W) / 2, max(ay, by) + H + 50
            else:
                lx, ly = (ax + W + bx) / 2, (ay + by) / 2 + H / 2 - 10
            g.append(f'<text x="{lx}" y="{ly}" text-anchor="middle" class="mfl">{E(e[3])}</text>')
    for k, v in N.items():
        x, y = pos[k]
        stroke, dash, op = st.get(v.get("state", "live"))
        if v.get("who") == "brand" and v.get("state") != "locked":
            stroke = "#c9b27c"
        fill = "rgba(120,183,149,.12)" if v.get("hub") else "rgba(255,255,255,.04)"
        lines = textwrap.wrap(v.get("s", ""), 27)[:3]
        sub = "".join(f'<tspan x="{x + 16}" dy="{17 if j else 0}">{E(t)}</tspan>' for j, t in enumerate(lines))
        tag = {"brand": "Brands", "fan": "Fans"}.get(v.get("who"), "")
        g.append(f'<g opacity="{op}"><rect x="{x}" y="{y}" width="{W}" height="{H}" rx="16" fill="{fill}" stroke="{stroke}" stroke-width="{2 if v.get("hub") else 1.3}"'
                 + (f' stroke-dasharray="{dash}"' if dash != "none" else "") + '/>'
                 + (f'<text x="{x + W - 14}" y="{y + 22}" text-anchor="end" class="mft {"b" if tag == "Brands" else "f"}">{tag}</text>' if tag else "")
                 + f'<text x="{x + 16}" y="{y + 30}" class="mfh">{E(v["t"])}</text><text x="{x + 16}" y="{y + 54}" class="mfs">{sub}</text></g>')
    defs = "".join(f'<marker id="mfa{n}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>'
                   for n, c in (("w", "rgba(255,255,255,.7)"), ("b", "#c9b27c"), ("g", "#78b795")))
    svg = f'<svg class="mf" viewBox="0 0 {vw:.0f} {vh:.0f}" role="img" aria-label="{E(fl["title_plain"])}"><defs>{defs}</defs>{"".join(g)}</svg>'
    order = fl.get("phone_order", list(N))
    lis = "".join(f'<li class="f-{E(N[k].get("state", "live"))}{" br" if N[k].get("who") == "brand" else ""}"><b>{E(N[k]["t"])}</b><span>{E(N[k].get("s", ""))}</span>'
                  + (f'<em>{E(N[k]["phone_note"])}</em>' if N[k].get("phone_note") else "") + '</li>' for k in order)
    return (f'<div class="sec"><div class="lbl acc">{E(fl["label"])}</div><h2>{fl["title_html"]}</h2><p class="lead">{E(fl["lead"])}</p>'
            f'<div class="mfw">{svg}</div><ol class="mfp">{lis}</ol>'
            '<div class="flegend"><span><i class="f-live"></i>Working now</span><span><i class="f-next"></i>Next up</span><span><i class="f-locked"></i>We build it together</span></div></div>')


def tz_chart():
    hs = [18, 26, 22, 34, 41, 38, 52, 47, 61, 58, 72, 80]
    bars = "".join(f'<div class="tzb"><i style="height:{h * .45:.0f}%;background:#d96c5f"></i><i style="height:{h * .35:.0f}%;background:#c9b27c"></i><i style="height:{h * .2:.0f}%;background:#8aa4c8"></i></div>' for h in hs)
    return (f'<div class="tz tz-chart"><div class="tzk"><span class="lbl">Monthly</span><div class="n">$0,000</div></div>'
            f'<div class="tzbars">{bars}</div><div class="tzf"><span></span><span></span><span></span><span></span><span></span></div></div>')


def tz_cards(imgs):
    cards = "".join(f'<div class="tzc"><img src="img/{i}" alt="" loading="lazy"><b></b><s></s></div>' for i in imgs)
    return f'<div class="tz tz-cards"><div class="tzt"></div><div class="tzs"></div>{cards}</div>'


def gate(view, label, items, teaser, slug_code):
    if view == "cold":
        title, text, cta, url = ("Unlocks when you book a call",
                                 "Free trial: book a 20-minute call to get started. This opens as soon as your booking comes through.",
                                 "Claim free 30 days", book_url(slug_code))
    else:
        title, text, cta, url = ("Unlocks when you start your founding month",
                                 "You're invited as one of 5 founding creators. Your first 30 days are free.",
                                 "Claim free 30 days", book_url(slug_code))
    lis = "".join(f"<li>{E(i)}</li>" for i in items)
    if "tz-cal" in teaser:
        return (f'<div class="sec gate cal">{teaser}<div class="gin gban"><div class="glk" aria-hidden="true"></div>'
                f'<div class="gbt"><div class="lbl acc">{E(label)}</div><h3>{E(title)}</h3><p>{E(text)}</p></div>'
                f'<a class="gbtn" href="{E(url)}" target="_blank" rel="noopener">{E(cta)}</a></div></div>')
    return (f'<div class="sec gate">{teaser}<div class="gin"><div class="glk" aria-hidden="true"></div><div class="lbl acc">{E(label)}</div>'
            f'<h2>{E(title)}</h2><p class="lead">{E(text)}</p><ul class="gl">{lis}</ul>'
            f'<a class="gbtn" href="{E(url)}" target="_blank" rel="noopener">{E(cta)}</a></div></div>')


def qlock(label, items):
    """Before booking: one quiet line instead of a blurred paywall."""
    lis = ", ".join(i[0].lower() + i[1:] for i in items)
    return (f'<div class="sec qlk"><span class="qli" aria-hidden="true"></span><div><div class="lbl">{E(label)} · in your free trial</div>'
            f'<p>{E(lis[0].upper() + lis[1:])}.</p></div></div>')


def tz_store():
    # placeholder only: no real store data ships behind the lock
    hs = [22, 30, 26, 44, 38, 57, 49, 66, 60, 74, 69, 88]
    bars = "".join(f'<div class="tzb"><i style="height:{h * .6:.0f}%;background:var(--acc)"></i><i style="height:{h * .4:.0f}%;background:#c9b27c"></i></div>' for h in hs)
    tiles = "".join(f'<div class="tzk"><span class="lbl">{t}</span><div class="n">{v}</div></div>' for t, v in (("Drops", "0"), ("Orders", "000"), ("From videos", "00%")))
    return f'<div class="tz tz-chart"><div class="tzrow">{tiles}</div><div class="tzbars">{bars}</div><div class="tzf"><span></span><span></span><span></span><span></span><span></span></div></div>'


def brand_dash(b, url):
    """A separate dashboard for the creator's own brand. Locked at every level until Morgan opens it by hand."""
    lis = "".join(f"<li>{E(i)}</li>" for i in b["items"])
    return (f'<div class="sec gate bdash">{tz_store()}<div class="gin"><div class="glk" aria-hidden="true"></div>'
            f'<div class="lbl acc">{E(b["label"])}</div><h2>{E(b["title"])}</h2><p class="lead">{E(b["text"])}</p><ul class="gl">{lis}</ul>'
            f'<a class="gbtn" href="{E(url)}" target="_blank" rel="noopener">{E(b.get("cta", "Ask Morgan about it"))}</a></div></div>')


def k(n):
    return f"{n / 1000:.1f}K".replace(".0K", "K") if n < 100000 else f"{round(n / 1000)}K"



def insights_tab(d):
    """Insights: what the channel's own public data says, in plain words, each with a next step."""
    import statistics as st
    from datetime import date
    vids = [v for v in d["videos"] if v.get("views")]
    if len(vids) < 4:
        return '<div class="sec"><div class="lbl">Insights</div><h2>Not enough videos yet.</h2></div>'
    med = st.median(v["views"] for v in vids)
    has_c = sum(1 for v in vids if v.get("comments")) >= len(vids) // 2
    lr = lambda v: (v.get("likes") or 0) / v["views"] * 100
    cr = lambda v: (v.get("comments") or 0) / v["views"] * 1000
    pats = [
        ("A rival or guest in the title", r"\bvs\.?\b|\bft\.?\b|\bfeat|\bw/|\bwith (?!me\b)|\bagainst\b|\bme and\b"),
        ("A match or the crew", r"\bwe\b|\bour\b|match|major|championship|crew|lads|boys|team|\d+ ?man\b|\bvs\.?\b"),
        ("Stakes or a challenge", r"can (i|we)|\bbeat\b|\bwin\b|\blose\b|break \d+|challenge|\$|money|punish|bet\b|decides|settle"),
        ("A question in the title", r"\?"),
        ("A number in the title", r"\d"),
    ]
    rows, best = [], None
    for name, rx in pats:
        yes = [v["views"] for v in vids if re.search(rx, v["title"], re.I)]
        no = [v["views"] for v in vids if not re.search(rx, v["title"], re.I)]
        if len(yes) >= 3 and len(no) >= 3:
            a, b = st.median(yes), st.median(no)
            lift = a / b - 1 if b else 0
            rows.append((name, a, b, len(yes), len(no), lift))
            if lift >= .2 and (best is None or lift > best[5]):
                best = rows[-1]
    out = sorted([v for v in vids if v["views"] >= 1.5 * med], key=lambda v: -v["views"])[:3]

    def why(v):
        tags = [n for n, rx in pats[:3] if re.search(rx, v["title"], re.I)]
        if lr(v) >= 1.2 * st.median(lr(x) for x in vids):
            tags.append("More likes per view than usual")
        if has_c and cr(v) >= 1.5 * st.median(cr(x) for x in vids):
            tags.append("People talked about it")
        return tags
    ds = sorted(date.fromisoformat(v["published"]) for v in vids if v.get("published"))
    gaps = [(b - a).days for a, b in zip(ds, ds[1:])]
    longest = max(gaps) if gaps else 0
    lg_i = gaps.index(longest) if gaps else 0
    after_gap = None
    if gaps and longest >= 45:
        nxt = sorted([v for v in vids if v.get("published")], key=lambda v: v["published"])[lg_i + 1]
        after_gap = nxt["views"] / med
    recent = [x for x in ds if (ds[-1] - x).days <= 90]
    per_month = len(recent) / 3
    k = lambda n: f"{n/1e6:.1f}M" if n >= 1e6 else (f"{n/1e3:.1f}K".replace(".0K", "K") if n >= 1e3 else str(int(n)))

    # three takeaways, each with a next step
    tk = []
    if out:
        o = out[0]
        tk.append((f"{o['views']/med:.1f}x", "Your best recent video", f"“{o['title']}” got {k(o['views'])} views, {o['views']/med:.1f} times your typical video.",
                   d.get("insights_best_tip") or "Make a follow-up to it: same setup, new stakes, and say it's a part 2 in the title."))
    if best:
        tk.append((f"+{best[5]*100:.0f}%", best[0], f"Videos with {best[0].lower()} get {k(best[1])} views. The rest get {k(best[2])}.",
                   f"Put {best[0].lower()} in every title for the next 4 uploads, then compare."))
    if longest >= 45:
        tk.append((f"{longest} days", "Your longest break", f"Your longest gap between long videos was {longest} days. Every break makes YouTube and your fans start over.",
                   "Film 3 videos before the next one goes up, so there's always one ready."))
    elif per_month:
        tk.append((f"{per_month:.1f}", "Long videos a month", f"You posted {len(recent)} long videos in the last 90 days.",
                   "Pick one day a week and keep it. A steady day trains fans to come back."))
    while len(tk) < 3:
        m = st.median(lr(v) for v in vids)
        tk.append((f"{m:.1f}%", "Like rate", f"About {m:.1f} of every 100 viewers press like on a typical video.",
                   "Ask for the like at the moment the video pays off, not at the start."))
        break
    tk_html = "".join(f'<div class="ik"><div class="n acc">{E(a)}</div><b>{E(b)}</b><p>{E(c)}</p><div class="do"><span>Try this</span>{E(t)}</div></div>' for a, b, c, t in tk[:3])

    oc = "".join(f'<a class="oc" href="https://www.youtube.com/watch?v={E(v["id"])}" target="_blank" rel="noopener"><div class="im"><img src="img/v/{E(v["id"])}.jpg" alt="" loading="lazy"><span class="x">{v["views"]/med:.1f}x</span></div>'
                 f'<div class="t"><b>{E(v["title"])}</b><span>{k(v["views"])} views · {lr(v):.1f}% likes{f" · {int(v.get('comments') or 0)} comments" if has_c else ""}</span>'
                 f'<div class="tags">' + "".join(f'<i>{E(t)}</i>' for t in why(v)) + '</div></div></a>' for v in out)
    mx = max([max(r[1], r[2]) for r in rows] or [1])
    pr = "".join(f'<div class="ip"><b>{E(n)}</b><div class="ipb"><div><span>With</span><i><em style="width:{a/mx*100:.0f}%"></em></i><u>{k(a)}</u></div>'
                 f'<div class="no"><span>Without</span><i><em style="width:{b/mx*100:.0f}%"></em></i><u>{k(b)}</u></div></div>'
                 f'<p>{"Worth doing more" if l >= .2 else ("Doesn’t move views much" if l > -.2 else "Views drop with it")} · {ny} vs {nn} videos</p></div>' for n, a, b, ny, nn, l in rows)
    gap_line = (f"Your longest break was {longest} days. The video after it got {after_gap:.1f}x your typical views." if after_gap is not None
                else f"Your longest break between long videos was {longest} days.")
    ml, mc = st.median(lr(v) for v in vids), st.median(cr(v) for v in vids)
    bl = max(vids, key=lr)
    hand = ""
    if d.get("insights"):
        hand = "".join(f'<div class="ins"><div class="n acc">{E(x["n"])}</div><b>{E(x["title"])}</b><p>{E(x["text"])}</p></div>' for x in d["insights"])
        hand = f'<div class="sec"><div class="lbl">From your audit</div><h2>{E(d.get("insights_title", "What the data shows"))}</h2><div class="inss">{hand}</div></div>'
    return (f'<div class="sec"><div class="lbl acc">Insights · your last {len(vids)} long videos</div><h2>What the data <em>tells us.</em></h2>'
            f'<p class="lead">Everything here comes from your public YouTube numbers. Each one ends with something to try on your next upload.</p><div class="iks">{tk_html}</div></div>'
            + (f'<div class="sec"><div class="lbl">Your outliers</div><h2>The videos that beat your typical {k(med)}</h2><p class="lead">What they have in common is the recipe for the next one.</p><div class="ocs">{oc}</div></div>' if oc else "")
            + (f'<div class="sec"><div class="lbl">What your titles tell us</div><h2>Typical views, with and without</h2><div class="ips">{pr}</div><p class="src">Middle (median) views of your last {len(vids)} long videos, grouped by what’s in the title.</p></div>' if pr else "")
            + f'<div class="sec two2"><div><div class="lbl">Posting rhythm</div><h3 class="h3">{per_month:.1f} long videos a month</h3><p class="s">{E(gap_line)} In the last 90 days you posted {len(recent)}.</p></div>'
            f'<div><div class="lbl">How fans react</div><h3 class="h3">{ml:.1f}% like rate{f" · {mc:.1f} comments per 1,000 views" if has_c else ""}</h3><p class="s">Your most-liked video by rate: “{E(bl["title"])}” at {lr(bl):.1f}%.</p></div></div>'
            + hand)


def kickoff_tab(d):
    """Founding month: the kickoff questionnaire and the file upload box (for/_src/kickoff.json)."""
    K, n = KICKOFF, sum(len(x["qs"]) for x in KICKOFF["sections"])
    def field(q):
        qid, t = q["id"], q["type"]
        hint = f'<span class="koh">{E(q["hint"])}</span>' if q.get("hint") else ""
        if t in ("choice", "multi"):
            typ = "radio" if t == "choice" else "checkbox"
            opts = "".join(f'<label class="kopt"><input type="{typ}" name="{qid}" value="{E(o)}"><span>{E(o)}</span></label>' for o in q["opts"])
            if q.get("other"):
                opts += f'<label class="kopt koth"><input type="{typ}" name="{qid}" value="__other"><span>Other</span></label><input class="koin kother" data-for="{qid}" placeholder="Describe it" hidden>'
            return (f'<fieldset class="koq" data-q="{qid}" data-type="{t}"' + (f' data-max="{q["max"]}"' if q.get("max") else "") +
                    f'><legend>{E(q["q"])}</legend>{hint}<div class="kopts">{opts}</div></fieldset>')
        inp = (f'<textarea class="koin" name="{qid}" rows="3"></textarea>' if t == "long" else f'<input class="koin" name="{qid}" autocomplete="off">')
        return f'<label class="koq" data-q="{qid}" data-type="{t}"><span class="kol">{E(q["q"])}</span>{hint}{inp}</label>'
    secs = "".join(
        f'<div class="sec kos" id="ks-{x["id"]}"><div class="kosh"><span class="kon">{i + 1}</span><div><h3>{E(x["title"])}</h3>'
        + (f'<p>{E(x["sub"])}</p>' if x.get("sub") else "") + f'</div><span class="kosc" data-sec="{x["id"]}"></span></div>'
        + "".join(field(q) for q in x["qs"]) + '</div>'
        for i, x in enumerate(K["sections"]))
    up = K["uploads"]
    files = (f'<div class="sec kos kup" id="kickoff-files"><div class="kosh"><span class="kon">{len(K["sections"]) + 1}</span><div><h3>{E(up["title"])}</h3><p>{E(up["lead"])}</p></div><span class="kosc" id="kfc"></span></div>'
             '<div class="kchk">' + "".join(f'<span>{E(c)}</span>' for c in up["checklist"]) + '</div>'
             '<label class="kdrop" id="kdrop"><input type="file" id="kfile" multiple hidden><span class="kdi" aria-hidden="true"></span>'
             '<b>Drop files here or tap to choose</b><span>Photos, logos, PDFs, fonts, video clips. Up to 10 GB each.</span></label>'
             '<div class="kfiles" id="kfiles"></div><p class="koerr" id="kuperr" hidden></p>'
             '<label class="knone"><input type="checkbox" id="knone"><span>I have nothing to upload right now</span></label>'
             f'<label class="koq" style="margin-top:18px"><span class="kol">{E(up["link_q"])}</span><div class="klink"><input class="koin" id="klink" placeholder="https://drive.google.com/..." autocomplete="off"><button type="button" class="kbtn2" id="klinkb">Save link</button></div></label></div>')
    return (f'<div class="sec kohd"><div class="lbl acc">Before our kickoff</div><h2>{E(K["title"])}</h2><p class="lead">{E(K["intro"])}</p>'
            f'<div class="kprog"><i><b id="kbar"></b></i><span id="kcount">0 of {n} answered</span><span id="kstate" class="kst"></span></div></div>'
            f'<form id="kform" data-total="{n}" novalidate>{secs}</form>{files}'
            f'<div class="sec kend"><p class="lead">{E(K["outro"])}</p><div class="kbar"><span id="kstate2" class="kst"></span><button type="button" class="kbtn" id="ksend">Send to Morgan</button></div></div>')


def render(d, view=None, base="", preview=False):
    trial_files(d)
    global VIEW_DIR
    VIEW_DIR = str(ROOT / "for" / f"{d['slug']}-{d['code']}")
    view = view or d.get("access", "warm")
    assert view in VIEWS, view
    cold, warm, full = view == "cold", view == "warm", view == "full"
    sc = f'{d["slug"]}-{d["code"]}'
    s, se, ide, pl = d["stats"], d["series"], d["ideas"], d["plan"]
    au, qw = d.get("audit"), d.get("quick_win")
    G = (lambda label, items, teaser: qlock(label, items)) if cold else (lambda label, items, teaser: gate(view, label, items, teaser, sc))
    book = book_url(sc)
    vimg = [f'v/{v["id"]}.jpg' for v in d["videos"]]

    # ---------- shared pieces ----------
    w = d["welcome"]
    welcome = ""
    if w.get("youtube_id"):
        welcome = (f'<div class="sec vid"><a class="vbox" href="https://www.youtube.com/watch?v={E(w["youtube_id"])}" data-yt="{E(w["youtube_id"])}" '
                   f'style="background-image:url(\'img/hero.jpg\')" aria-label="Play a note from Morgan"><span class="pb"></span><span class="du">{E(w["duration"])}</span></a>'
                   f'<div><div class="lbl acc">A note from Morgan</div><h3>{E(w["title"])}</h3><p>{E(w["text"])}</p></div></div>')
    note = ""
    if cold and d.get("note") and not w.get("youtube_id"):
        note = f'<div class="sec note"><div class="lbl acc">A note from Morgan</div><h3>{E(d["note"]["title"])}</h3><p class="lead">{E(d["note"]["text"])}</p></div>'

    audit_card = ""
    if au:
        bars = "".join(f'<div class="ar"><span>{E(a)}</span><i><b style="width:{int(v)}%"></b></i><em>{int(v)} · <span class="g{grade(int(v))}">{grade(int(v))}</span></em></div>' for a, v in au["areas"])
        qwh = (f'<div class="qw"><div class="lbl acc">Quick win · {E(qw["effort"])} · {E(qw["when"])}</div><b>{E(qw["title"])}</b><p>{E(qw["text"])}</p></div>') if qw else ""
        audit_card = (f'<div class="sec aud"><div class="audl"><div class="lbl">Your free audit · {E(au["date"])}</div>'
                      f'<div class="score"><span class="sn">{int(au["score"])}</span><span class="so">/ 100</span><span class="sg g{grade(int(au["score"]))}" title="Grade">{grade(int(au["score"]))}</span></div>'
                      f'<p class="lead">{E(au["line"])}</p>{qwh}</div><div class="audr">{bars}</div></div>')

    sent_small = "".join(
        f'<a class="c" href="#resources"><div class="im"><img src="img/{x["img"]}" alt=""></div><div class="t">{E(x["title"])}<span>{E(x["kind"])} · {E(x.get("date_label") or "Sent " + x["date"])}</span></div></a>'
        for x in d["sent"])
    sent = "".join(
        f'<a class="c" {view_attrs(x["file"], x["title"])}><div class="im"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async"></div>'
        f'<div class="t">{E(x["title"])}<span>{E(x["kind"])} · {E(x["date"])} · {"Watch" if x["file"].endswith(".mp4") else "View or download"}</span></div></a>'
        for x in d["sent"])
    ic_img = ide["items"][0]["img"] if ide.get("card_title") else ((d.get("packaging") or {}).get("try_img") or se["img"])
    idea_card = (f'<a class="c" href="#resources"><div class="im"><img src="img/{ic_img}" alt=""></div>'
                 f'<div class="t">{E(ide.get("card_title") or ("Your series plan" if d.get("has_series") else "Your first series"))}<span>{E(d.get("series_name", ""))}</span><span class="new">New · {E(ide["date"])}</span></div></a>')
    if full:
        files = "".join(card_open(x, "", "After the trial" if after_trial(d, x) and not x.get("file") else "Open here" if x.get("file") else "Being made · lands here") for x in d["locked"])
        files_title, files_lbl = d.get("full_locked_title", "Your founding month files"), "Your files"
    else:
        files = "".join(card_open(x, "", "Already sent · open here") if x.get("open_now") and x.get("file") else card_lock(x, "After the trial" if after_trial(d, x) else "Founding month") for x in d["locked"])
        files_title, files_lbl = d["locked_title"], "When we start"
    files_sec = (f'<div class="sec"><div class="lbl">{files_lbl}</div><h2>{E(files_title)}</h2>'
                 + (f'<p class="lead">{E(d["locked_note"])}</p>' if d.get("locked_note") else "")
                 + f'<div class="cards{" c3" if len(d["locked"]) % 3 == 0 else ""}" style="margin-top:16px">{files}</div></div>')

    # ---------- OVERVIEW ----------
    if cold:
        ov_cards = idea_card + "".join(
            f'<a class="c" {view_attrs(x["file"], x["title"])}><div class="im"><img src="img/{x["img"]}" alt=""></div><div class="t">{E(x["title"])}<span>{E(x["kind"])} · Open here</span></div></a>'
            for x in d["sent"])
        rows = []
        hb = "".join(f"<li>{E(x)}</li>" for x in d.get("holding_back", []))
        diy = [t for t in d.get("targets", [])[1 if qw else 0:] if t[2].strip().upper() != "MKS"][:4]
        dl = "".join(f'<div class="mv"><span class="mvn">{i + 1}</span><div class="mvt"><b>{E(a)}</b><span>{E(b)}</span></div><span class="due">{E(dd)}</span></div>' for i, (a, b, c, dd) in enumerate(diy))
        arep = next((x for x in d["sent"] if "audit" in (x["title"] + x["kind"]).lower() or x["kind"].lower().startswith("report")), None)
        arep_card = (f'<a class="arep" {view_attrs(arep["file"], arep["title"])}><img src="img/{arep["img"]}" alt=""><div><div class="lbl acc">Your audit report</div><b>{E(arep["title"])}</b><span>{E(arep["kind"])} · Open here</span></div></a>') if arep else ""
        gaps = (f'<div class="sec two gaps"><div><div class="lbl">What\'s holding you back</div><ol class="hb hbn">{hb}</ol>{arep_card}<a class="more" href="#performance">See every check</a></div>'
                f'<div><div class="lbl acc">What you can do right now</div><div class="mvs">{dl}</div><a class="more" href="#schedule">All first moves</a></div></div>') if hb or dl else ""
        overview = welcome + note + audit_card + gaps
    else:
        ov_cards = idea_card + sent_small + (card_lock(d["locked"][0], "Founding month") if warm else card_open(d["locked"][0], "", "Open here" if d["locked"][0].get("file") else "Being made"))
        rows = d["coming_up"]
        if full and pl.get("phases"):  # founding month: that month's weekly deliverables, current week marked live
            rows = [(f'{w[0]}: {w[1]}', ", ".join(w[3]) if len(w) > 3 else "", "#schedule", False) for w in pl["phases"][0]["weeks"]]
        ft = d["featured"]
        feat_im = (f'<div class="im"><img src="img/{E(ft["img"])}" alt="">' + (f'<span class="ftag">{E(ft["tag"])}</span>' if ft.get("tag") else "") + '</div>' if ft.get("img")
                   else f'<div class="im"><img src="img/{se["img"]}" alt="">{tm(se["badge"], se["thumb_html"])}</div>')
        since = ('<div class="sec since" id="since"><div class="lbl acc">Since we started</div><h3 id="since-h">Where we started, and where you are now</h3>'
                 '<div class="sncs" id="sncs">'
                 + "".join(f'<div class="snc" data-k="{k}"><div class="lbl">{lab}</div><div class="n">{val}</div><div class="sn-d"><span>{sub}</span></div></div>'
                           for k, lab, val, sub in (("typical", "Typical views", k_(sorted(v["views"] for v in d["videos"])[len(d["videos"]) // 2] if d["videos"] else 0), "Day 0 · per long video"),
                                                    ("subs", "Subscribers", k_(s.get("subscribers")), "Day 0"),
                                                    ("mrr", "Monthly revenue", "-", "Shows once you connect YouTube")))
                 + '</div><p class="src" id="since-src">Day 0 is the day your free trial started. Updated daily.</p></div>') if full else ""
        kcard = ('<a class="sec kcard" href="#kickoff"><div><div class="lbl acc">Before our kickoff</div><h3>Your kickoff form and files</h3>'
                 '<p>Take your time. Tell me about you, your viewers and your look, and drop in your logo, photos and clips.</p></div>'
                 '<div class="kcr"><span class="kcn" id="kcn">Not started</span><span class="go">Open the form</span></div></a>') if full else ""
        overview = kcard + since + welcome + ("" if full else f'<div class="sec"><div class="row"><div class="lbl acc">{E(ft.get("header", "New this week"))}</div></div><a class="feat" href="{E(ft.get("link", "#resources"))}">'
                              f'{feat_im}'
                              f'<div class="tx"><div class="lbl">{E(d["featured"]["label"])}</div><h3>{E(d["featured"]["title"])}</h3><p>{E(d["featured"]["text"])}</p><div class="go">{E(ft.get("cta", "Open in Resources"))}</div></div></a></div>')
    def cu(r):
        text, when, link, hi = r
        t = (f'<a href="{E(link)}"' + (' target="_blank" rel="noopener"' if link.startswith("http") else "") + f' style="text-decoration:none">{E(text)}</a>') if link else f"<span>{E(text)}</span>"
        wk = text.split(":")[0].replace("Week ", "") if text.startswith("Week ") else ""
        return f'<div{f" data-w={wk}" if wk else ""}>{t}<span{" class=acc" if hi else ""}>{E(when)}</span></div>'
    coming = "".join(cu(r) for r in rows)
    earn_small = ("Not set up yet", "Memberships, an email list and sponsors show up here once they're live.") if full else \
                 ("Locked", "Opens when you book a call." if cold else "Opens in your founding month.")
    if warm:  # a key number: shown high on the Overview, locked with a placeholder teaser
        overview += G("Money", ["Memberships, sponsors and merch, tracked month by month", ("Your money map: where fans and brands go next" if d.get("flow") else "Your fan funnel, from viewer to paying fan"),
                                   "Which income stream to launch first"], tz_chart()).replace('class="sec gate"', 'class="sec gate ov-earn"', 1)
    overview += (("" if full else f'<div class="sec"><div class="row"><div class="lbl">Resources</div><a href="#resources">See all</a></div><div class="cards">{ov_cards}</div></div>')
                 + ("" if cold else f'<div class="sec{" two" if full else ""}"><div><div class="row"><div class="lbl">{"This month" if full else "Coming up"}</div><a href=#schedule>Full schedule</a></div><div class="list">{coming}</div></div>'
                 + (f'<div><div class="row"><div class="lbl">Money</div><a href="#earnings">Details</a></div><div class="n" style="color:var(--mute)" id="esum">{earn_small[0]}</div>'
                    f'<p class="s" style="margin-top:6px">{earn_small[1]}</p></div>' if full else "") + '</div>'))
    spots = SPOTS_LEFT if d.get("trial_days", TRIAL_DAYS) < 30 else None  # Harry and Alexa: page left as it was
    spot_line = (f'{spots} of {SPOTS_TOTAL} founding spots left for 2027.' if spots is not None else f'{SPOTS_TOTAL} founding creator spots for 2027.')
    ep1 = (se["episodes"][0][1] if se.get("episodes") else "your first episode")
    if cold:
        overview += (f'<div class="sec endc"><div><div class="lbl acc">Free 20-minute call</div><h2>Map your series with me.</h2>'
                     f'<p class="lead">In 20 minutes we map {E(d.get("series_name") or re.sub(r"<[^>]+>", "", se.get("title_html", "")).replace("The series: ", "") or ("your series" if d.get("has_series") else "your first series"))} together, and you leave with your Ep. 1 thumbnail for “{E(ep1)}”. '
                     f'If you want to keep going, your first 30 days are free.</p><p class="spots">{E(spot_line)}</p></div>'
                     f'<a class="gbtn" href="{E(book)}" target="_blank" rel="noopener">Claim free 30 days</a></div>')
    elif warm:
        overview += (f'<div class="sec endc"><div><div class="lbl acc">Your founding month</div><h2>Ready when you are.</h2>'
                     f'<p class="lead">Week 1: your brand deck and series kit. Weeks 2 and 3: two videos packaged and thumbnail-tested. Week 4: your money plan and sponsor one-pager. The first 30 days are on me.</p>'
                     f'<p class="spots">{E(spot_line)}</p></div>'
                     f'<a class="gbtn" href="{E(book)}" target="_blank" rel="noopener">Book your kickoff call</a></div>')

    # ---------- RESOURCES ----------
    if False:
        resources = G("Your plan", [(f'Series plan: {d.get("series_name", "Road to the LPGA")}, {len(se["episodes"])}-episode map' if se["episodes"] else "Your first series, mapped out with Morgan"), "Ep. 1 thumbnail mock and the packaging fix",
                                    f'{len(ide["items"])} video ideas built on your best videos', d.get("support_gate_line", "How fans follow and support the journey")],
                      tz_cards(vimg[2:5]))
    else:
        eps = "".join(f'<div class="ep"><div class="lbl">{E(a)}</div><b>{E(b)}</b><span>{E(c)}</span></div>' for a, b, c in se["episodes"])
        pillars = "".join(f'<div class="pil"><div class="lbl acc">{E(a)}</div><b>{E(b)}</b><p>{E(c)}</p></div>' for a, b, c in se.get("pillars", []))
        resources = (f'<div class="sec"><div class="lbl acc">New · {E(se["date"])}</div><h2>{se["title_html"]}</h2><p class="lead">{E(se["lead"])}</p>'
                     f'<div class="feat" style="margin-top:20px"><div class="im"><img src="img/{se["img"]}" alt="" loading="lazy" decoding="async">{tm(se["badge"], se["thumb_html"])}</div>'
                     f'<div class="tx"><div class="lbl">{E(se["thumb_label"])}</div><h3>{E(se["thumb_title"])}</h3><p>{E(se["thumb_text"])}</p></div></div>'
                     + (f'<div class="pils">{pillars}</div>' if pillars else '') + (f'<div class="lbl" style="margin-top:26px">Episode map</div><div class="eps">{eps}</div>' if eps else '')
                     + (f'<p class="howto"><b>How:</b> {E(se["how"])}</p>' if se.get("how") else "") + '</div>')
        pk = d.get("packaging")
        if pk:
            resources += (f'<div class="sec"><div class="lbl">Packaging</div><h2>{E(pk["title"])}</h2><div class="nt">'
                          f'<div class="ntc"><div class="lbl">Now</div><div class="im"><img src="img/{pk["now_img"]}" alt="" loading="lazy"></div><p>{E(pk["now"])}</p></div>'
                          f'<div class="ntc try"><div class="lbl acc">Try</div><div class="im" style="position:relative">{(f'<img src="img/{pk["try_img"]}" alt="" loading="lazy">') if pk.get("try_img") else (f'<img src="img/{se["img"]}" alt="" loading="lazy">' + tm(se["badge"], se["thumb_html"]))}</div><p>{E(pk["try"])}</p></div></div></div>')
        ideas = "".join(
            f'<div class="c"><div class="im" style="position:relative"><img src="img/{x["img"]}" alt="" loading="lazy" decoding="async">{tm(x["badge"], x["thumb_html"])}</div>'
            f'<div class="t">{E(x["title"])}<span>{E(x["text"])}</span><span class="why">{E(x["why"])}</span></div></div>' for x in ide["items"])
        resources += (f'<div class="sec"><div class="lbl acc">New · {E(ide["date"])}</div><h2>{E(ide["title"])}</h2><p class="lead">{E(ide["lead"])}</p>'
                      f'<div class="icw"><div class="cards icar" style="grid-template-columns:repeat(3,1fr);margin-top:20px">{ideas}</div>'
                      '<button class="ica prev" type="button" aria-label="Previous idea"></button><button class="ica next" type="button" aria-label="Next idea"></button><div class="icn"></div></div></div>')
        sp = d.get("support")
        if sp:
            items = "".join(f'<div class="st"><b>{E(a)}</b><p>{E(b)}</p></div>' for a, b in sp["items"])
            resources += f'<div class="sec"><div class="lbl">Fans and income</div><h2>{E(sp["title"])}</h2><div class="streams" style="margin-top:16px">{items}</div></div>'
        if cold:
            resources += qlock("Made for you", ["Your series kit: thumbnail template, end cards and IG covers", "your 90-day calendar and money tracker"])
    if d["sent"]:
        sent_sec = f'<div class="sec"><div class="lbl acc">{E(d.get("sent_label", "Sent to you"))}</div><h2>{E("Your audit and deck" if cold else d.get("sent_title", "Earlier work"))}</h2>' + ('<p class="lead">Everything from your report and deck, open here. Read it on the page or download it.</p>' if cold else '') + f'<div class="cards" style="margin-top:16px">{sent}</div></div>'
        resources = (sent_sec + resources) if cold else (resources + sent_sec)
    if not cold:
        resources += files_sec

    # ---------- PERFORMANCE ----------
    perf = f'<div class="sec"><div class="lbl">Performance</div><h2>{d["performance"]["title_html"]}</h2><p class="lead">{E(d["performance"]["lead"])}</p></div>'
    if full:  # filled by studio.js from YouTube Studio once they press Connect YouTube
        perf += '<div class="sec yst" id="yst" hidden></div>'
    if True:
        perf += '<div class="sec"><div class="row"><div class="lbl">Your top 3 videos · by outlier score</div><a href="#vgrid">All videos</a></div><div class="vgrid top3" id="top3"></div></div>'
    pg = d.get("peer_groups")
    if pg:
        perf += (f'<div class="sec peers"><div class="row" style="margin:0;align-items:flex-end"><div><div class="lbl">{E(pg["title"])}</div><h2>{E(pg["h2"])}</h2></div>'
                 '<div class="seg" id="pgm"><button class="on" data-m="typical">Normal views</button><button data-m="per_sub">Per subscriber</button><button data-m="uploads_30d">Videos, 30 days</button></div></div>'
                 f'<p class="lead">{E(pg["lead"])}</p><div id="pgs" class="pgs"></div>'
                 f'<p class="src" id="pgsrc">Normal views = the middle of your last 12 long videos (3 minutes or longer). Public YouTube numbers from {E(pg["date"])}, refreshed daily. The line in each bar is you.</p></div>')
    perf += ('<div class="sec chart"><div class="row" style="margin:0"><div class="lbl">Views per long video, oldest to newest</div><div class="lbl"><span class="acc">■</span> 30%+ above typical</div></div>'
            '<div class="bars" id="bars"></div><div class="axis"><span id="ax0"></span><span id="ax1"></span></div></div>')
    if False:
        ins = "".join(f'<div class="ins"><div class="n acc">{E(x["n"])}</div><b>{E(x["title"])}</b><p>{E(x["text"])}</p></div>' for x in d["insights"])
        perf += f'<div class="sec"><div class="lbl">What the data shows</div><h2>{E(d.get("insights_title", "People came for you, then had to wait."))}</h2><div class="inss">{ins}</div></div>'
    fm, pe = d.get("formats"), d.get("peers")
    rv = d.get("rivals")
    if rv:
        km = lambda n: f"{n / 1e6:.2f}M".replace("0M", "M") if n >= 1e6 else k(n)
        fmt = [km, km, lambda v: f"{v:.2f}", lambda v: f"{v:.1f}", km]
        rows = rv["rows"]
        best = [max(r[2 + j] for r in rows) for j in range(5)]
        def rank(j, v):
            n = 1 + sum(1 for r in rows if r[2 + j] > v)
            return {1: "1st", 2: "2nd", 3: "3rd"}.get(n, f"{n}th")
        def rrow(r):
            me = r[0] == d["name"]
            cells = "".join(f'<td class="{"top" if r[2 + j] == best[j] else ""}">{fmt[j](r[2 + j])}' + (f'<small>{rank(j, r[2 + j])} of {len(rows)}</small>' if me else "") + "</td>" for j in range(5))
            tag = f'<span class="rvt">{E(r[7])}</span>' if r[7] else ""
            return f'<tr class="{"me" if me else ""}"><th><b>{E(r[0])}</b>{tag}<span>{E(r[1])}</span></th>{cells}</tr>'
        hd = "".join(f"<th>{E(c)}</th>" for c in rv["cols"])
        perf += (f'<div class="sec"><div class="lbl">Competitors</div><h2>{E(rv["title"])}</h2><p class="lead">{E(rv["lead"])}</p>'
                 f'<div class="rvw"><table class="rv"><thead><tr><th></th>{hd}</tr></thead><tbody>{"".join(rrow(r) for r in rows)}</tbody></table></div>'
                 f'<p class="src">{E(rv["note"])}</p></div>')
        pe = None
    if fm or pe:
        perf += '<div class="sec two2">'
        if fm:
            mx = max(r[2] for r in fm["rows"])
            rws = "".join(f'<div class="fr"><div class="frt"><b>{E(a)}</b><span>{E(b)}</span></div><div class="frb"><i style="width:{c / mx * 100:.0f}%"><em>{k(c)}</em></i></div><p>{E(t)}</p></div>' for a, b, c, t in fm["rows"])
            perf += f'<div><div class="lbl">What drives views</div><h3 class="h3">{E(fm["title"])}</h3>{rws}<p class="src">Median views. Grouped by title.</p></div>'
        if pe:
            mx = max(r[1] for r in pe["rows"])
            rws = "".join(f'<div class="pr{" me" if a in (d["name"], d.get("peer_name")) else ""}"><span>{E(a)}</span><i><b style="width:{v / mx * 100:.0f}%"></b></i><em>{v:.2f}</em></div>' for a, v in pe["rows"])
            perf += f'<div><div class="lbl">How you compare</div><h3 class="h3">{E(pe["title"])}</h3><p class="s" style="margin-bottom:12px">{E(pe["lead"])}</p>{rws}<p class="src">{E(pe["note"])}</p></div>'
        perf += '</div>'
    perf += ('<div class="sec"><div class="row"><div class="lbl">' + ('Every long video · outlier score vs. your typical <span id="typ2"></span> · click to watch') + '</div>'
             '<div class="seg" id="sort"><button class="on" data-s="i">Newest</button><button data-s="v">Most viewed</button><button data-s="x">Outliers</button></div></div><div class="vgrid" id="vgrid"></div>'
             + ('<p class="src">Outlier score blends views (30%), like rate, comment rate and the share of meaningful comments (8+ words or a real conversation), each compared with your own typical video. Click-through rate joins it once we connect your YouTube Studio. The +/- % next to views is views alone. Like rate = likes divided by views. Public YouTube data, refreshed hourly. Once we work together, this tab adds click-through rate, retention and returning viewers from your YouTube Studio.</p>')
             + '</div>')
    if False:
        perf += G("Every video", [f'All {len(d["videos"])} long videos with outlier scores', "Why your best videos worked", "Your full brand audit, check by check"], tz_cards(vimg[3:9]))
    if au:
        hb = "".join(f"<li>{E(x)}</li>" for x in d.get("holding_back", []))
        bars = "".join(f'<div class="ar"><span>{E(a)}</span><i><b style="width:{int(v)}%"></b></i><em>{int(v)} · <span class="g{grade(int(v))}">{grade(int(v))}</span></em></div>' for a, v in au["areas"])
        mark = {"pass": "Pass", "fail": "Fix", "partial": "Partial", "unknown": "Not checked"}
        chk = "".join(f'<div class="ckg"><div class="lbl">{E(a)}</div>' + "".join(
            f'<div class="ck"><span class="mk {E(m)}">{mark.get(m, m)}</span><b>{E(i)}</b><p>{E(ev)}</p></div>' for i, m, ev in cs) + "</div>" for a, cs in d.get("checks", []))
        perf += (f'<div class="sec"><div class="lbl">Your brand audit · {E(au["date"])}</div><div class="aud2"><div><div class="score"><span class="sn">{int(au["score"])}</span><span class="so">/ 100</span><span class="sg g{grade(int(au["score"]))}" title="Grade">{grade(int(au["score"]))}</span></div>{bars}</div>'
                 f'<div><div class="lbl">What\'s holding it back</div><ol class="hb">{hb}</ol></div></div>'
                 + (f'<details class="cks"><summary>See every check ({sum(len(c) for _, c in d.get("checks", []))})</summary>{chk}'
                    + (f'<p class="src">Not checked yet: {E(au.get("not_checked", ""))}</p>' if au.get("not_checked") else "") + '</details>' if d.get("checks") else "")
                 + '</div>')

    # ---------- SCHEDULE ----------
    def moves():
        tg = "".join(f'<div class="mv"><span class="mvn">{i + 1}</span><div class="mvt"><b>{E(a)}</b><span>{E(c)} · {E(b)}</span></div><span class="due">{"Due " if dd[:3] in ("Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec") else ""}{E(dd)}</span></div>'
                     for i, (a, b, c, dd) in enumerate(d.get("targets", [])))
        return f'<div class="sec"><div class="lbl acc">Your first moves</div><h2>One step at a time.</h2><div class="mvs">{tg}</div></div>' if tg else ""
    if (cold or warm) and not pl.get("phases"):
        schedule = moves() + G("Your content calendar", ["Every upload, Short and launch, day by day"], tz_calendar())
    else:
        phases = [dict(p, open=True) for p in pl["phases"]] if full else pl["phases"]
        btns, panes = "", ""
        for i, p in enumerate(phases):
            on, lk = (" on" if i == 0 else ""), ("" if p["open"] else " lk")
            status = "Open" if p["open"] else "Founding month"
            btns += (f'<button class="ph{on}{lk}" data-p="{i}"><span class="lbl">Phase {i+1}</span><span class="pd">{E(p["days"])}</span>'
                     f'<b>{E(p["title"])}</b><span class="s">{E(p["when"])} · {status}</span></button>')
            if p["open"]:
                wks = "".join(f'<div class="wk"><div class="lbl">{E(a)}</div><div><b>{E(b)}</b><span class="s">{E(c)}</span></div><div>'
                              + "".join(f'<span class="tagl">{E(t)}</span>' for t in tags) + "</div></div>" for a, b, c, tags in p["weeks"])
                panes += (f'<div class="phd{on}" data-p="{i}"><div class="mh"><div class="lbl acc">Phase {i+1} · {E(p["days"])}</div>'
                          f'<h3>{E(p["title"])}</h3></div><div class="wks">{wks}</div></div>')
            else:  # placeholder rows only: the real weeks don't ship until the founding month
                fake = "".join(f'<div class="wk"><div class="lbl">Week {j}</div><div><b>Planned week</b><span class="s">Uploads, tests and launches for this week.</span></div><div><span class="tagl">Long video</span></div></div>' for j in range(i * 4 + 1, i * 4 + 5))
                panes += (f'<div class="phd lockd" data-p="{i}"><div class="mh"><div class="lbl acc">Phase {i+1} · {E(p["days"])}</div><h3>{E(p["title"])}</h3></div>'
                          f'<div class="wks">{fake}</div><div class="lockmsg"><span>Unlocks in your free trial</span><a class="gbtn sm" href="{E(book)}" target="_blank" rel="noopener">Claim free 30 days</a></div></div>')
        goals = "".join(f'<div class="goal"><div class="lbl">{E(g["label"])}</div><div class="n">{E(g["value"])} <span class="s">{E(g["of"])}</span></div>'
                        f'<div class="track"><i style="width:{int(g["pct"])}%"></i></div><div class="s">{E(g["note"])}</div></div>' for g in pl["goals"])
        tg = "".join(f'<div class="tg"><span class="tn">{i + 1}</span><b>{E(a)}</b><span>{E(b)}</span><span>{E(c)}</span><span class="acc">{E(dd)}</span></div>' for i, (a, b, c, dd) in enumerate(d.get("targets", [])))
        cal = phase_calendar(pl, phases[0])
        if cold or warm:  # before the founding month: first moves, the 3 phase cards, then phase 1 as a calendar
            schedule = (moves() + f'<div class="sec"><div class="lbl acc">{E(pl["label"])}</div><h2>{pl["title_html"]}</h2><p class="lead">{E(pl["lead"])}</p>'
                        f'<div class="phs" style="margin-top:20px">{btns}</div><div class="phwrap">{panes}</div></div>' + cal)
        else:
          schedule = (f'<div class="sec"><div class="lbl acc">{E(pl["label"])}</div><h2>{pl["title_html"]}</h2>'
                    f'<p class="lead">{E(pl.get("lead_full", pl["lead"]) if full else pl["lead"])}</p>'
                    f'<div class="upn"><span class="lbl">Up next</span><b>{E(pl.get("up_next_booked", pl["up_next"]) if warm else pl["up_next"])}</b><span class="s">{E(pl["done"])}</span></div></div>'
                    + (f'<div class="sec"><div class="lbl">Your first moves, in order</div><div class="tgs"><div class="tg th"><span></span><span>Move</span><span>Effort</span><span>Who</span><span>When</span></div>{tg}</div></div>' if tg else "")
                    + f'<div class="sec goals">{goals}</div><div class="sec"><div class="phs">{btns}</div><div class="phwrap">{panes}</div></div>' + cal)

    # ---------- EARNINGS ----------
    fn = d.get("funnel")
    funnel = ""
    if d.get("flow"):
        funnel = money_flow(d["flow"])
    elif fn:
        def fstat(st):
            if st.startswith("live:"):
                return f'<div class="n" data-live="{E(st[5:])}"></div>'
            return f'<div class="n">{E(st)}</div>' if st else ""
        steps = "".join(f'<div class="fs f-{E(x["state"])}"><div class="lbl">{i+1} · {E(x["label"])}</div>{fstat(x["stat"])}<b>{E(x["title"])}</b><span class="s">{E(x["note"])}</span></div>'
                        for i, x in enumerate(fn["steps"]))
        funnel = (f'<div class="sec"><div class="lbl acc">{E(fn["label"])}</div><h2>{fn["title_html"]}</h2><p class="lead">{E(fn["lead"])}</p><div class="funnel">{steps}</div>'
                  '<div class="flegend"><span><i class="f-live"></i>Working now</span><span><i class="f-next"></i>Next up</span><span><i class="f-locked"></i>Founding month</span></div></div>')
    # ---------- Connect YouTube: open for partners (full), shown locked before ----------
    yt_lock_note = "Unlocks in your free trial"
    ytc_locked = ('<div class="sec ytc ytc-lk"><div class="ytl"><div class="glk" aria-hidden="true"></div><div><div class="lbl acc">YouTube Studio</div>'
                  '<h3>Connect your YouTube</h3><p>Once you partner with MKS, one sign-in pulls your YouTube revenue, RPM, views and watch time into this page every day. Read-only.</p></div></div>'
                  f'<span class="ytbtn off" aria-disabled="true">Connect YouTube</span><span class="ytnote">{E(yt_lock_note)}</span></div>')
    ytc_open = (f'<div class="sec ytc" id="ytc" data-s="{E(sc)}"><div class="ytl"><div class="ytic" aria-hidden="true"></div><div><div class="lbl acc">YouTube Studio</div>'
                '<h3 id="ytc-h">Connect your YouTube</h3><p id="ytc-p">One sign-in with Google pulls your YouTube revenue, RPM, views and watch time into this page every day. '
                'Read-only: nothing on your channel can be changed, and you can remove access any time in your Google account.</p></div></div>'
                f'<a class="ytbtn" id="ytc-b" href="/api/yt-connect?s={E(sc)}">Connect YouTube</a>'
                '<div class="ytstats" id="ytc-s" hidden></div></div>')
    if cold:
        earnings = funnel + G("Money", ["Your money plan: which income stream to launch first", "An earnings tracker for YouTube, sponsors and other income", "Connect YouTube for live revenue"], "")
    elif warm:
        earnings = ((funnel if d.get("flow") else "") + G("Money", ["Your Money plan: merch, memberships, sponsor one-pager", "Earnings tracker: YouTube, sponsors and other, monthly and annual", "The welcome emails and support steps of your funnel"], tz_chart())
                    + ytc_locked + ("" if d.get("flow") else funnel))
    else:
        streams = "".join(f'<div class="st"><div class="lbl">{E(a)}</div><b>{E(b)}</b><p>{E(c)}</p></div>' for a, b, c in d["streams"])
        earnings = ('<div class="sec"><div class="lbl">Money</div><h2>Every income stream, in one place</h2></div>' + ytc_open +
                    '<div class="sec ech"><div class="row" style="margin:0"><div><div class="lbl" id="etitle"></div><div class="n" style="color:var(--mute)" id="etotal">$0</div></div>'
                    '<div class="esegs"><div class="seg" id="esrc"><button class="on" data-g="all">All</button><button data-g="youtube">YouTube</button><button data-g="sponsors">Sponsors</button><button data-g="other">Other</button></div>'
                    '<div class="seg" id="eseg"><button class="on" data-m="m">Monthly</button><button data-m="y">Annual</button></div></div></div><div class="ebars" id="ebars"></div><div class="exl" id="exl"></div>'
                    '<div class="legend" id="elegend"><span data-g="youtube"><i style="background:#d96c5f"></i>YouTube</span><span data-g="sponsors"><i style="background:#c9b27c"></i>Sponsors</span><span data-g="other"><i style="background:#8aa4c8"></i>Other: memberships, merch, email</span></div></div>'
                    + funnel + f'<div class="sec"><div class="lbl">Streams</div><div class="streams" style="margin-top:14px">{streams}</div></div>'
                    '<div class="sec"><div class="lbl">How fans pay you back</div><h2>Memberships, in plain English</h2><div class="exp" style="margin-top:16px">'
                    '<div><b>What it is</b><p>A Join button on your channel. Fans pick a monthly tier you set and get perks like badges, members-only posts and early videos.</p></div>'
                    f'<div><b>What you give</b><p>{E(d.get("memberships_give", "Easy perks you already have: an early cut of each episode, a monthly Q&A, behind-the-scenes from tournament weeks."))}</p></div>'
                    '<div><b>Where it goes next</b><p>An email list so you own the relationship, then merch and sponsors once the series has a season behind it.</p></div></div></div>')

    if d.get("brand_dash"):
        earnings += brand_dash(d["brand_dash"], book)

    # ---------- slim header chips ----------
    chip = lambda t: f'<span class="chip">{t}</span>'
    goal0 = pl["goals"][0] if pl["goals"] else None
    n_live = sum(1 for x in d["streams"] if x[0].lower() not in ("not set up", "not checked"))
    chips = {
        "resources": ([f'<b>{len(ide["items"]) + 1}</b> new · {E(ide["date"])}', f'<b>{len(d["sent"])}</b> {E(d.get("sent_chip", "sent to you"))}'] if cold else
                      [f'<b>{len(ide["items"]) + 1}</b> new · {E(ide["date"])}', f'<b>{len(d["sent"])}</b> {E(d.get("sent_chip", "sent to you"))}',
                       f'<b>{len(d["locked"])}</b> files ready' if full else f'<b>{len(d["locked"])}</b> unlock in your founding month']),
        "performance": [f'<b>{len(d["videos"])}</b> long videos tracked', "Public YouTube data, refreshed hourly"],
        "insights": ["What your numbers say", "Each with a next step"],
        "schedule": ([f'<b>{len(d.get("targets", []))}</b> first moves'] if cold else
                     ([f'<b>{len(d.get("targets", []))}</b> first moves', f'Next due · <b>{E(d["targets"][0][3])}</b>', ("Phase 1 · <b>open</b>" if pl.get("phases") else "Calendar opens in your founding month")] if warm and d.get("targets") else
                      [f'Next · <b>{E(s.get("next_date_booked", s["next_date"]) if warm else s["next_date"])}</b> {E(s["next_label"])}', "All 3 phases · <b>open</b>" if full else "Phase 1 · <b>open</b>"])
                     + ([f'{E(goal0["label"])} · <b>{E(goal0["value"])}</b> {E(goal0["of"])}'] if goal0 else [])),
        "earnings": ([f'<b>{n_live} of {len(d["streams"])}</b> streams live', "Real numbers only, never estimates"] if full else
                     ["Your fan funnel today" if cold else "Opens in your founding month"]),
    }
    if not d["sent"]:
        chips["resources"] = [c for c in chips["resources"] if "sent to you" not in c and d.get("sent_chip", "sent to you") not in c]
    if full:
        chips["kickoff"] = ["Take your time", "Saves as you type", "Files go to Morgan's Drive"]
    titles = ({"kickoff": "Kickoff"} if full else {}) | {"resources": "Resources", "performance": "Performance", "insights": "Insights", "schedule": "Schedule", "earnings": "Money"}
    mini = ('<div class="mini"><img class="av" src="img/avatar.jpg" alt=""><div class="mt"><div class="lbl acc">' + E(d["name"]) + ' · Studio</div>'
            + "".join(f'<h1 data-t="{t}">{v}</h1>' for t, v in titles.items()) + '</div>'
            + "".join(f'<div class="chips" data-t="{t}">' + "".join(chip(c) for c in v) + '</div>' for t, v in chips.items()) + '</div>')

    page_data = {"slug": sc, "name": d["name"], "subs": s["subscribers"], "view": view, "videos": d["videos"],
                 "earnings": d.get("earnings", {}) if full else {}, "peers": d.get("peer_groups"), "limit": 0, "base": base, "preview": preview}
    data_js = json.dumps(page_data, ensure_ascii=False).replace("</", "<\\/")
    hero_note = d.get("hero_note", {}).get(view, d["updated_note"])
    next_date, next_label = ((qw["effort"], qw["title"]) if cold and qw else ("Free trial", "Book a call to get started") if cold else
                             (s.get("next_date_booked", s["next_date"]), s["next_label"]) if warm else (s["next_date"], s["next_label"]))
    level = d.get("access_labels", {}).get(view, view)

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
<meta property="og:description" content="Your free audit, your channel numbers and {"your series plan" if d.get("has_series") else "your first series"}, in one place.">
<meta property="og:image" content="https://mksstoryworks.com/for/{sc}/img/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://mksstoryworks.com/for/{sc}/img/share.jpg">
<link rel="icon" href="/favicon.ico">
<link rel="preload" href="/assets/fonts/inter-tight.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="img/hero.jpg" as="image" fetchpriority="high">
<link rel="stylesheet" href="/for/studio.css">
</head>
<body data-level="{view}">
<!-- access level: {E(level)} -->
<div class="amb" style="background-image:url('img/hero.jpg')"></div>
<header class="nav" id="nav">
  <a class="mark" href="#overview"><img src="/assets/img/brand/mks-logo-horizontal-white.svg" alt="MKS Storyworks" width="132" height="34"></a>
  <button class="mtog" type="button" aria-expanded="false" aria-controls="tabs" aria-label="Menu"><span id="mcur">Overview</span></button>
  <nav class="tabs" id="tabs" aria-label="Studio">
    <a href="#overview" data-t="overview">Overview</a>
{'    <a href="#kickoff" data-t="kickoff">Kickoff</a>' + chr(10) if full else ''}    <a href="#resources" data-t="resources">Resources</a>
    <a href="#performance" data-t="performance">Performance</a>
    <a href="#insights" data-t="insights">Insights</a>
    <a href="#schedule" data-t="schedule">Schedule</a>
    <a href="#earnings" data-t="earnings">Money</a>
  </nav>
  <a class="cta" href="{E(book)}" target="_blank" rel="noopener">{"Book a call" if view == "full" else "Claim free 30 days"}</a>
</header>

<div class="hero{' hm' if d.get('hero_crop_m') else ''}" style="background-image:url('img/hero.jpg'){';background-position:' + E(d['hero_pos']) if d.get('hero_pos') else ''}{(";--him:url('/for/" + sc + "/img/hero-m.jpg')") if d.get('hero_crop_m') else ''}">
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

<div class="strip"{" hidden" if full else ""}>
  <div><div class="lbl"><span class="live"></span>Subscribers · live</div><div class="n" id="subs">0</div><div class="s">{E(s["subscribers_note"])}</div></div>
  <div><div class="lbl">Typical views</div><div class="n" id="typ"></div><div class="s" id="typn"></div></div>
  <a class="mp" id="top" href="#" target="_blank" rel="noopener"><img alt=""><div><div class="lbl">Most popular</div><div class="n acc"></div><div class="s"></div></div></a>
  <div><div class="lbl">Next</div><div class="n">{E(next_date)}</div><div class="s">{E(next_label)}</div></div>
</div>

<main id="main">
<section class="pane" id="p-overview">{overview}</section>
{f'<section class="pane" id="p-kickoff">{kickoff_tab(d)}</section>' + chr(10) if full else ''}<section class="pane" id="p-resources">{resources}</section>
<section class="pane" id="p-performance">{perf}</section>
<section class="pane" id="p-insights">{insights_tab(d)}</section>
<section class="pane" id="p-schedule">{schedule}</section>
<section class="pane" id="p-earnings">{earnings}</section>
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
    assert "—" not in page, "no em dashes in site code"
    if base:  # preview copies live two folders down and share the page's images and files
        page = page.replace("'img/", f"'{base}img/").replace('"img/', f'"{base}img/').replace('"files/', f'"{base}files/')
    return trialize(page, d)


def main(args):
    all_files = sorted(DATA.glob("*.json"))
    files = [DATA / f"{a}.json" for a in args] if args else all_files
    allow, pages = {}, {}
    for f in all_files:
        d = json.loads(f.read_text())
        sc = f'{d["slug"]}-{d["code"]}'
        if d.get("kind") == "instagram":  # no YouTube channel: same page at every stage, plus the client's own steps
            allow[sc] = {"channel": "", "videos": [], "default": d["access"], "name": d["name"], "first": d["first"], "trial_days": d["trial_days"],
                         "preview": "", "handle": "", "peers": [], "kind": "instagram", "instagram": d["instagram"], "trial_start": d["trial_start"],
                         "ig0": d["ig0"], "steps": d["steps"]}
            pages[sc] = dict.fromkeys(VIEWS, render_ig(d, book_url(sc)))
            continue
        allow[sc] = {"channel": d["channel_id"], "videos": [v["id"] for v in d["videos"]], "default": d.get("access", "warm"),
                   "name": d["name"], "first": d.get("first") or d["name"].split()[0], "trial_days": d.get("trial_days", TRIAL_DAYS),
                   "preview": d.get("preview_code", ""), "handle": d.get("handle", ""),
                   "peers": [r["channel"] for g in d.get("peer_groups", {}).get("groups", []) for r in g["rows"] if r.get("channel")]}
        pages[sc] = {v: render(json.loads(f.read_text()), v) for v in VIEWS}
    for f in files:
        d = json.loads(f.read_text())
        sc = f'{d["slug"]}-{d["code"]}'
        out = ROOT / "for" / sc / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        share_image(d, out.parent)
        out.write_text(pages[sc][d.get("access", "warm")])
        print("wrote", out.relative_to(ROOT), f'({d.get("access", "warm")})')
        if d.get("preview_code"):
            for v in VIEWS:
                pv = out.parent / "views" / f'{v}-{d["preview_code"]}' / "index.html"
                pv.parent.mkdir(parents=True, exist_ok=True)
                pv.write_text(render(json.loads(f.read_text()), v, "../../", True))
                print("wrote", pv.relative_to(ROOT), f"({v} preview)")
    head = "// Written by for/_src/build.py. Do not edit by hand.\n"
    for fn in ("yt-stats", "calendly-webhook", "studio-access", "studio-page", "studio-ping", "yt-connect", "studio-daily", "studio-data", "studio-docs"):
        (FUNCS / fn).mkdir(parents=True, exist_ok=True)
        (FUNCS / fn / "studios.mjs").write_text(head + "export default " + json.dumps(allow, indent=1) + ";\n")
    mail = (ROOT / "for" / "_src" / "mail.mjs").read_text()
    metrics = (ROOT / "for" / "_src" / "metrics.mjs").read_text()
    for fn in ("studio-daily", "studio-data", "studio-access"):
        (FUNCS / fn / "metrics.mjs").write_text("// Copied from for/_src/metrics.mjs by for/_src/build.py. Edit it there.\n" + metrics)
    client = (ROOT / "for" / "_src" / "client.mjs").read_text()
    for fn in ("studio-access", "studio-data"):
        (FUNCS / fn / "client.mjs").write_text("// Copied from for/_src/client.mjs by for/_src/build.py. Edit it there.\n" + client)
    for fn in ("calendly-webhook", "studio-access"):
        (FUNCS / fn / "mail.mjs").write_text("// Copied from for/_src/mail.mjs by for/_src/build.py. Edit it there.\n" + mail)
    docs_src = (ROOT / "for" / "_src" / "docs.mjs").read_text()
    for fn in ("studio-access", "studio-docs"):
        (FUNCS / fn / "docs.mjs").write_text("// Copied from for/_src/docs.mjs by for/_src/build.py. Edit it there.\n" + docs_src)
        (FUNCS / fn / "kickoff.mjs").write_text("// Written from for/_src/kickoff.json by for/_src/build.py. Edit it there.\nexport default " + json.dumps(KICKOFF, indent=1, ensure_ascii=False) + ";\n")
    (FUNCS / "yt-connect" / "docs.mjs").write_text("// Copied from for/_src/docs.mjs by for/_src/build.py. Edit it there.\n" + docs_src)
    (FUNCS / "studio-page" / "pages.mjs").write_text(head + "export default " + json.dumps(pages, ensure_ascii=False) + ";\n")
    # the studio-page function answers at each real studio URL; its config must be a literal
    paths = sorted(p for sc in allow for p in (f"/for/{sc}/", f"/for/{sc}"))
    src = (FUNCS / "studio-page" / "studio-page.mjs").read_text()
    src = re.sub(r"export const config = \{[^}]*\};", "export const config = { path: " + json.dumps(paths) + " };", src)
    (FUNCS / "studio-page" / "studio-page.mjs").write_text(src)
    print("wrote netlify/functions/*/studios.mjs, studio-page/pages.mjs, studio-page paths")


if __name__ == "__main__":
    main(sys.argv[1:])
