# sarra.zaino-ai.com

The page for `sarra.zaino-ai.com` plus its visit tracker, on the Zaino design
system (`brand/` tokens, the Zaino mark, Inter with the system fallback).

Zero dependencies: Node's own HTTP server, `node:sqlite`, and static files.
Visits are stored in `sarra/data/visits.db` on this box - no third-party
analytics, nothing leaves the server.

```
sarra/
  server.mjs          HTTP server: page, /api/track, /api/number, /admin, /api/visits
  lib/device.mjs      UA + Client Hints parsing, iPhone/iPad family guesses
  public/index.html   the page (copy slot at 01)
  public/admin.html   the visits dashboard
  public/assets/      Zaino tokens CSS + the mark
  data/visits.db      runtime state (gitignored)
```

## Run

```bash
cd sarra
SARRA_ADMIN_TOKEN="$(openssl rand -hex 24)" npm start
# http://127.0.0.1:4300      the page
# http://127.0.0.1:4300/admin  the dashboard (paste the token)
```

Environment:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4300` | Listen port |
| `HOST` | `127.0.0.1` | Listen address (`0.0.0.0` in Docker) |
| `SARRA_DB` | `./data/visits.db` | SQLite file location |
| `SARRA_ADMIN_TOKEN` | unset | Required for `/api/visits`; unset = dashboard disabled (503) |
| `SARRA_TRACKED_HOST` | `sarra.zaino-ai.com` | The only Host whose page views are recorded (`localhost`/`127.0.0.1` allowed for testing) |

## Deploy

1. **DNS** - add `sarra` (A record) pointing at the VPS IP in the
   `zaino-ai.com` zone. Caddy needs the name to resolve before it can get a
   certificate.
2. **Service** - the `sarra` entry in `docker-compose.yml` publishes
   `127.0.0.1:4300`; `SARRA_ADMIN_TOKEN` comes from `.env`.
3. **Caddy** - the `sarra.{$PORTAL_DOMAIN}` vhost in `config/Caddyfile`
   proxies to `{$SARRA_UPSTREAM:127.0.0.1:4300}` and sets the `Accept-CH`
   headers that make browsers send the model hint.

```bash
docker compose up -d sarra caddy
```

Without Docker: `node server.mjs` under a process manager, with
`SARRA_ADMIN_TOKEN` set.

## The tracker, honestly

Every page view is recorded server-side from the request headers (IP, UA,
language, referrer, `Sec-CH-UA-*`), then enriched by a beacon from the page
with screen size, DPR, time zone and
`navigator.userAgentData.getHighEntropyValues([...])`.

How exact the phone model is depends on the browser, and no implementation
can change this:

| Client | Model you get |
|---|---|
| Android Chrome / Edge / Samsung Internet | **Exact** - e.g. `Pixel 8 Pro`, `SM-S918B` (Client Hint `Sec-CH-UA-Model`) |
| iPhone / iPad (Safari, Chrome, Firefox - all WebKit) | Never exact. WebKit's UA says only `iPhone`/`iPad`; Client Hints don't exist there. The dashboard shows a **family guess** from screen size + DPR, e.g. `iPhone 14 Pro / 15 / 15 Pro / 16` |
| Desktop | No model exists - OS + browser + screen |

The dashboard labels each row: `exact`, `family guess`, or `user-agent`.
A guess is never shown as if it were exact.

## Privacy and data

- One row per page view, kept in a local SQLite file. No cookies, no
  cross-site tracking, no external requests from the page.
- The number field (`/api/number`) stores the submitted value in the same
  SQLite file, readable only from `/admin` with the admin token. The page
  itself never shows it back.
- Raw client payload is capped at 4 KB per visit.
- To clear everything: `rm sarra/data/visits.db*` (the schema is recreated
  on next start). To keep only recent data, add a cron with
  `sqlite3 data/visits.db "DELETE FROM visits WHERE ts < datetime('now','-30 days');"`.

## Changing the page

`public/index.html` is the whole page. The content slot (`01`) is where new
copy goes; the frame, nav and footer stay. The tracker script at the bottom
needs `data-visit` on `<html>` - the server injects it per request - so keep
the attribute and the script if visits should keep being recorded.
