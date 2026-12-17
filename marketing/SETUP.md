# SETUP — what runs now, and the two things only you can do

Postiz has been removed (containers, volumes, images — all gone). The box now
runs **listmonk**, the newsletter list, on `event-toolbox-app`.

## What is running

| Thing | State |
|---|---|
| listmonk + Postgres + Caddy | healthy on `127.0.0.1:9000`, ~90 MB total |
| Admin login | `admin` / password in `stack/.env` |
| API user + token | `api` + `LISTMONK_API_TOKEN` in `stack/.env` |
| Sending SMTP | Resend relay (`smtp.resend.com:465`, TLS) — block written, sender `louayrjili-ceo@zaino-ai.com` |
| The list | `Zaino AI News` (id 3) |
| The bot's LLM key | restored (`MARKETING_LLM_KEY`), works |
| Draft campaigns | 2 created to prove the path (ids 2, 3) |

## What you must do

### 1. Verify `zaino-ai.com` in Resend (the one blocker)

The sender is now **`Zaino AI <louayrjili-ceo@zaino-ai.com>`** (the Google
Workspace mailbox) via Resend's SMTP relay. listmonk reaches Resend fine, but
Resend answers:

```
550 The zaino-ai.com domain is not verified
```

Add these four DNS records (also in [`vps/RESEND-DNS-ZAINO.md`](vps/RESEND-DNS-ZAINO.md)):

| Type | Name | Value | Priority |
|---|---|---|---|
| TXT | `resend._domainkey` | the long `p=MIGf...` value (see file) | — |
| MX | `send` | `feedback-smtp.us-east-1.amazonses.com` | 10 |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | — |
| CNAME | `rsend` | `send.forge.rmta.net` | — |

All four are on **subdomains** (`send.`, `rsend`, `resend._domainkey`), so the
apex `MX smtp.google.com` / Google Workspace mailbox / SPF / DKIM are untouched.
When the records resolve, Resend flips the domain to `verified` and sending works.

### 2. Public host — live

`listmonk.zaino-ai.com` → `197.5.133.70` is in DNS, Caddy has a valid
Let's Encrypt certificate (Dec 15 → Mar 15 2027), and listmonk's `app.root_url`
is `https://listmonk.zaino-ai.com`. Open it straight from the browser:

```
https://listmonk.zaino-ai.com/admin  →  user: admin
```

No tunnel needed anymore. The API stays reachable at
`https://listmonk.zaino-ai.com/api/...` too (the same Basic auth credentials).

## Where the email details come from

The gateway sends through Resend's REST API with `RESEND_API_KEY` and
`MAIL_FROM` (see `portal/lib/email/resend.ts`). listmonk speaks SMTP, so it uses
Resend's **SMTP relay** with the same key:

```
host smtp.resend.com · port 465 · TLS · username "resend" · password RESEND_API_KEY
from  Zaino AI <louayrjili-ceo@zaino-ai.com>
```

`vps/configure-listmonk.sh` wrote that block into listmonk and disabled
listmonk's placeholder `smtp.yoursite.com` block (an enabled placeholder would
get round-robined into real sends).

## Cheat sheet

```bash
ssh app
cd /opt/marketing
set -a && . ./stack/.env && set +a

node run.ts --dry-run            # print the two newsletter drafts
node run.ts --render             # + write the card PNGs
node run.ts --publish --confirm  # create campaigns in listmonk (draft by default)
cat state/history.jsonl          # what has been drafted
```

listmonk containers:

```bash
cd /opt/marketing/stack
docker compose ps
docker compose logs listmonk --tail 20
```

## Still on me

- Reset the two PostgreSQL sequences if the proof-created campaigns (ids 2,3) bother you.
