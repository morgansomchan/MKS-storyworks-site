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

## Admin page

`/for/studio-admin/` (noindex). Sign in with `STUDIO_ADMIN_KEY`. It lists every studio with its one real link, its current level and the creator's email (saved automatically when they book). Buttons switch the level; with "Email them" ticked, moving to After booking or Founding month sends the unlock email. "Connect Calendly" creates the booking webhook once.

Unlock emails are in `for/_src/mail.mjs` (copied into the functions by the build). They go out through Resend.

## One-time setup

Netlify, Site configuration, Environment variables (mark each as secret):

- `STUDIO_ADMIN_KEY`: any long random string. It's your admin page password.
- `CALENDLY_WEBHOOK_SIGNING_KEY`: any long random string.
- `CALENDLY_TOKEN`: Calendly, Integrations, API and webhooks, personal access token.
- `RESEND_API_KEY`: from resend.com once mksstoryworks.com is verified there (Resend gives DNS records to add).
- Optional: `MAIL_FROM`, `MAIL_REPLY_TO`, `MAIL_BCC`.
- Already used: `YOUTUBE_API_KEY`.

Redeploy, open `/for/studio-admin/`, press Connect Calendly.

## Page activity

`netlify/functions/studio-ping` keeps, per studio, anonymous counts and a log of the last 60 visits (start time, phone or desktop, time on page while visible, tabs opened, clicks on videos, files and Book a call). A visit id is random and lives only in the visitor's sessionStorage. No cookies, names, IPs or locations. Visits with `?preview` and the preview copies are never counted. The admin page shows it under each creator.

## Playbook

Each video tagged in admin under "Results from your work" can carry a title style and a thumbnail type (keys in `TSTYLE` and `TTYPE`, in both `studio-access.mjs` and the admin page). The admin **Playbook** view leads with the median 28 day lift against each creator's Day 0 benchmark and the net extra views, then the best title style, best thumbnail type and weakest tag (2 videos minimum, "Other" left out), best vs worst with a Lesson note (blob store `studio-playbook`, key `lesson`, action `lesson`), every video as a grid or list with the work done on it, lift by work done and by creator, and videos still under 28 days. A miss (below the benchmark) shows "Next video free". Each tagged video can also keep what the creator had before (`before: {title, why, img}`; the original thumbnail is a 640px JPEG in blob store `studio-before`, actions `before-save` and `before-get`). Click-through uses the 28 day CTR against `bench.ctr`. "Copy result" builds a line from the same numbers (`pbLine`).

## Kickoff form, uploads and Client resources

- Founding month pages (`full`) get a **Kickoff** tab: the questionnaire from `for/_src/kickoff.json` (edit questions there, then rebuild) and a file upload box. Answers autosave; "Send to Morgan" marks it Received and emails `MAIL_ALERT_TO` (or `MAIL_REPLY_TO`, then `MAIL_BCC`).
- Uploads go from the creator's browser straight to Google Drive (resumable, no 6 MB function limit) into `MKS Creator Uploads/<Name>` in Morgan's Drive. Connect once from admin Settings, "Connect Google Drive" (scope drive.file, uses the same `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` as Connect YouTube). In Google Cloud: enable the Google Drive API and add `https://mksstoryworks.com/api/studio-docs/drive-callback` as an authorized redirect URI.
- Admin **Client resources**: the template library (`RESOURCES` in `for/_src/docs.mjs`), Send to a creator (Resend email), and status Sent / Opened / Received per creator. Each creator's page in admin has a **Docs** box with their answers and files.
- Function: `netlify/functions/studio-docs`. Data: Blobs `studio-docs` (per creator) and `studio-drive` (Drive sign-in, root folder).

## Instagram and website clients (`"kind": "instagram"`)

- For a client whose trial is about Instagram and a website, not YouTube (first one: `phillis-meti`). `for/_src/ig_page.py` builds the page: Overview, Your plan, Instagram, Files, Access. It is one page at every access level.
- Their trial comes from `trial_start` + `trial_days`, and their plan from `steps` (`id`, `t`, `day`, `who`: mks / client / both). Edit steps on the client's page in admin (saved in Blobs `studio-journey`, over the JSON). Other clients keep the shared journey. "Behind" counts only what MKS owes; late client items show "Waiting on <name>".
- Instagram has no public numbers API, so Morgan tells Claude the numbers and Claude saves them through the API (Blobs `studio-ig`, action `ig`; goals use action `goals`). Admin has no number forms. The first reading of a number is its Day 0. `speaking` and `coaching` are running totals of what got booked since Day 0 (the goal for the first client: speaking events that lead into 1-on-1 coaching). Public Day 0 numbers can sit in the JSON as `ig0`.
- The page opens with the link alone and this repo is public: only followers and typical Reel views (middle of the last 12) always show. Private numbers go in admin, never in the JSON, and show only with Share ticked.
- `files[].file` turns a planned file into an open link (`files/<name>` in the client's folder). Shared logic: `for/_src/client.mjs`, copied into the functions by the build.

The free trial has seven steps (`JOURNEY` in `studio-access.mjs`) and a **Trial scorecard** in admin: 10 brand checks (0 to 2 each) plus two numbers for the place that gets refreshed, on Day 0 and at the final review (Blobs `studio-check`, action `check` with `side` day0 / day14, `brand`, `why` (one short reason per brand check), `m`, `places`, `useful`). Follow-up numbers for Days 30, 60 and 90 go in the same action as `reach: { from, to, m }`, one per 14-day window, starting with the 14 days before Day 0. Claude scores and saves everything through the API; the admin box is view only. Never put them in this repo.

Every client in admin has two more admin-only boxes: **Goals** (Blobs `studio-goals`) and **Before and after** screenshots (Blobs `studio-shots`). Neither is sent to the client's page. Keep goals, numbers and screenshots out of this repo, because it is public.
