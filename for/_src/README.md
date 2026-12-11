# Creator studio pages

Private pages at `mksstoryworks.com/for/<slug>-<code>/`, shared by link only.

- Kept out of search: `noindex` meta and `X-Robots-Tag` header, `Disallow: /for/` in robots.txt, not in sitemap.xml, never linked from the site.
- This folder (`for/_src/`) returns 404 on the live site (see `_redirects`).
- Rules: no prices, no em dashes, public numbers only, no call notes.

## Add a creator

1. Copy `data/alexa-melton.json` to `data/<slug>.json`. Pick a new random 4-character `code`.
2. Put images in `for/<slug>-<code>/img/` (`hero.jpg`, `avatar.jpg`, the names the JSON uses) and video thumbnails in `img/v/<videoId>.jpg` (YouTube `maxresdefault`, about 1280 wide, JPEG quality ~82). PDFs go in `files/`.
3. Run `python3 for/_src/build.py <slug>`. It writes `for/<slug>-<code>/index.html` and refreshes `netlify/functions/studios.mjs`.

A new drop = edit the JSON (and `updated`, `updated_note`), add images, rebuild.

## Fields worth knowing

- `welcome.youtube_id`: Morgan's 30-second unlisted video. Empty = the section is hidden.
- `videos[]`: `id`, `title`, `published` (YYYY-MM-DD), `views`. Live views replace these on load when the API key is set.
- `earnings`: `{"2027-01": {"memberships": 0, "sponsors": 0, "merch": 0, "other": 0}}`. Real numbers only, never estimates. Empty shows the empty state.
- `plan.phases[].open`: `false` blurs the phase with "Unlocks when we start".

## Live numbers

`netlify/functions/yt-stats.mjs` reads `YOUTUBE_API_KEY` from Netlify environment variables (never commit the key). Without it, the page shows the numbers from the JSON. Responses are cached on Netlify for an hour.

## Open alert

Each page posts once per browser session to the Netlify form `studio-open` (no cookies, no personal data). Turn on an email notification for that form in Netlify (Forms, Form notifications). Add `?preview` to the URL to look at a page without triggering it.

## Access levels

Set `access` in the creator JSON and rebuild:

- `cold`: before a call. Public numbers, the free audit score, a quick win, the top 3 videos. Plan, ideas, schedule and earnings are left out of the page and show "Unlocks after a 20-minute call".
- `warm`: after the call. Overview, Performance, resources and Days 1 to 30 open. Days 31 to 90, earnings and the handoff files show "Unlocks when you start your founding month".
- `full`: founding month. Everything open; the locked cards become the handoff files (`handoff_url`).

With `preview_code` set, the build also writes `views/<level>-<preview_code>/` under the page so Morgan can see all three.
