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

Each page has three levels. Locked areas are left out of the HTML entirely; the blurred teasers behind the locks are placeholders.

- `cold`, before booking: live numbers, the free audit score, a quick win, the data insights, the top 3 videos. Plan, ideas, schedule and earnings show "Unlocks when you book a call".
- `warm`, after booking: series plan, packaging, ideas, every video, the full audit, first moves and Days 1 to 30. Days 31 to 90, earnings and the handoff files show "Unlocks when you start your founding month".
- `full`, founding month: everything open, the locked cards become the handoff files (`handoff_url`).

`access` in the JSON is the starting level. The real URL is served by the `studio-page` function, which reads the current level from Netlify Blobs, so a level change needs no rebuild.

- **Automatic:** every Book a call link on a studio page goes to Calendly with `utm_content=<slug>-<code>`. The `calendly-webhook` function hears the booking and moves that studio from cold to warm. It never lowers a level.
- **By hand:** `POST /api/studio-access` with `{"slug": "alexa-melton-jbcs", "level": "full"}` and the header `Authorization: Bearer <STUDIO_ADMIN_KEY>`.

With `preview_code` set, the build also writes static previews of all three levels to `views/<level>-<preview_code>/`.

## One-time setup in Netlify and Calendly

1. Netlify environment variables: `YOUTUBE_API_KEY`, `STUDIO_ADMIN_KEY` (any long random string), `CALENDLY_WEBHOOK_SIGNING_KEY` (any long random string).
2. Calendly webhooks need a paid Calendly plan and a personal access token (Calendly, Integrations, API and webhooks). Create the subscription once:

```
curl -X POST https://api.calendly.com/webhook_subscriptions \
  -H "Authorization: Bearer <CALENDLY_TOKEN>" -H "Content-Type: application/json" \
  -d '{"url":"https://mksstoryworks.com/api/calendly-webhook","events":["invitee.created"],
       "organization":"<your organization URI>","user":"<your user URI>","scope":"user",
       "signing_key":"<same value as CALENDLY_WEBHOOK_SIGNING_KEY>"}'
```

Your organization and user URIs come from `GET https://api.calendly.com/users/me` with the same token.
