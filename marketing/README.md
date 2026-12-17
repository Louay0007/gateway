# Marketing — newsletter drafts on a history gate

Two newsletter drafts per run, for the opted-in `Zaino AI News` list in
**listmonk** — from slots the model fills, never prose it composes. Every draft
is checked against an append-only history before it can be created, so the list
cannot repeat itself and cannot invent a price.

This lives on `event-toolbox-app` (12 GB), not the gateway box. The gateway
stays where it is; nothing here can touch its Postgres or quota tables, because
the only thing it shares with the gateway is the public API, as a customer.

```
              ┌──────────────────────────────────────────────┐
  cron ──────▶│ run.ts                                        │
  Tue/Thu     │  1. nextAngles()      two least-recently-used │
              │  2. generateDraft()   model fills 6 slots     │
              │  3. composeEmail()    subject + html + text   │
              │  4. gate()            structure·dedup·numbers  │
              │     judge()           duplicate|similar|new    │
              │  5. renderCard()      1080×1350 PNG (social)   │
              │  6. createCampaign()  listmonk draft/schedule  │
              │  7. appendHistory()   one jsonl line           │
              └──────────────────────────────────────────────┘
```

## Files

| File | Job |
|---|---|
| `facts.ts` | Every number and claim a draft may make. The only numbers allowed. |
| `lib/angles.ts` | Eight ways in; least-recently-used, never the same twice in a row. |
| `lib/draft.ts` | The slot contract and its strict parser. |
| `lib/prompt.ts` | The fact block the model is given — rendered from `facts.ts`. |
| `lib/generate.ts` | Gateway client (OpenAI wire), the draft call, the judge. |
| `lib/listmonk.ts` | Compose the email + create/schedule a campaign via listmonk's API. |
| `lib/gate.ts` | The five checks. Pure, so it is the part you trust most. |
| `lib/history.ts` | Append-only store, trigram similarity, LRU angle source. |
| `lib/render.ts` | Fills the card and screenshots it at 1080×1350. |
| `templates/post-card.html` | The card. Fixed layout; only the slots change. |
| `tests/` | Gate, angles, dedup, and a drift check against the portal's prices. |
| `vps/` | The listmonk stack (`docker-compose.yml`, `Caddyfile`), setup scripts. |

## The stack on the app box

| Service | Image | Cap | Measured |
|---|---|---|---|
| listmonk | `listmonk/listmonk:v6.2.0` | 256 MB | ~31 MB |
| listmonk-postgres | `postgres:17-alpine` | 256 MB | ~46 MB |
| marketing-caddy | `caddy:2-alpine` | 128 MB | ~12 MB |

listmonk is loopback-only on `127.0.0.1:9000`; Caddy is the public door at
`https://listmonk.zaino-ai.com` (A record → `197.5.133.70`, Let's Encrypt cert
issued by Caddy).

### Email transport

listmonk sends through **Resend's SMTP relay**, using the same credentials the
gateway's REST transport uses (`RESEND_API_KEY`, `MAIL_FROM`):

```
host smtp.resend.com · port 465 · TLS · username "resend" · password = RESEND_API_KEY
```

`vps/configure-listmonk.sh` writes that SMTP block into listmonk's DB settings
and creates the `Zaino AI News` list. It disables the default placeholder SMTP
blocks listmonk ships with — with two enabled, campaigns round-robin between
them and half would bounce off `smtp.yoursite.com`.

**Prerequisite:** the sending domain must be verified in Resend. As of setup,
`zaino-ai.com` is in `not_started` state — its DNS records are listed in
[`vps/RESEND-DNS-ZAINO.md`](vps/RESEND-DNS-ZAINO.md) and must be added before any mail
delivers. The sender is `louayrjili-ceo@zaino-ai.com`, the Google Workspace mailbox.

## What the gate refuses

1. **Structure** — hook ≤ 8 words, exactly 3 bullets ≤ 12 words each.
2. **Angle** — never the same door as the previous draft.
3. **Dedup** — trigram Jaccard > 0.55 against any past draft is rejected. It
   compares the hook **and the three claims**, not the "what" sentence.
4. **Numbers** — any `\d+` not in `ALLOWED_NUMBERS` is rejected and named.
5. **Claims** — vendor model names, partnership words, superlatives, discounts.

Then the model judge sees the last 20 hooks and answers `duplicate`,
`similar` or `new`. Only `duplicate` blocks.

## Running it

```bash
# print the two drafts and their emails, render nothing, create nothing
node run.ts --dry-run

# same with no gateway key: canned drafts exercise the whole pipeline
node run.ts --offline

# also write the card PNGs to out/
node run.ts --render

# create the campaigns in listmonk (drafts, unless MARKETING_POST_TYPE=schedule)
node run.ts --publish --confirm
```

Leave `MARKETING_POST_TYPE=draft` for the first runs: every campaign lands in
the listmonk admin as a draft to review, not a send.

## First boot

1. `cp vps/env.example .env` and fill in `LISTMONK_DB_PASSWORD`,
   `LISTMONK_ADMIN_PASSWORD`, `RESEND_API_KEY`, `MAIL_FROM`.
2. `docker compose up -d` — the first boot creates the Super Admin + API user
   and prints the API token once: `docker compose logs listmonk | grep API_TOKEN`.
3. Put that token in `.env` as `LISTMONK_API_TOKEN`, run
   `bash configure-listmonk.sh` (writes the Resend SMTP block, creates the
   list, and prints `LISTMONK_LIST_ID`). Set that in `.env` too.
4. Verify the sending domain in Resend (see `vps/RESEND-DNS-ZAINO.md`), then send a
   test from listmonk's Settings → SMTP screen.

## Cron (after the first campaign is reviewed)

```cron
0 9 * * 2,4  cd /opt/marketing && set -a && . ./stack/.env && set +a && node run.ts --publish --confirm >> out/cron.log 2>&1
```
