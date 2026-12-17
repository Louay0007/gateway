# Resend DNS records for `zaino-ai.com`

listmonk sends as **`louayrjili-ceo@zaino-ai.com`** through Resend's SMTP relay.
Resend requires the sending domain to be verified before it accepts mail. Add
these four records at the DNS provider for `zaino-ai.com`, then press **Verify**
in Resend (it also rechecks periodically).

| Type | Name | Value | Priority |
|---|---|---|---|
| TXT | `resend._domainkey` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCeiW408qkAjAtTwlwreTlZHW6hqLQSv/4jRv6D2BXXf8ucJMU030ANZ5nCtUSa3kmZABD2mH43eyihkCZChql27Xf01wjlpvspSfszTfKeBFAfZbk5/yzbf/SRjWwB6+irEMh7x+Zz1DCa+1M5jLYfQEwvWv8/66S1NrxJKOYYuQIDAQAB` | — |
| MX | `send` | `feedback-smtp.us-east-1.amazonses.com` | 10 |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | — |
| CNAME | `rsend` | `send.forge.rmta.net` | — |

## Why these do not break Google Workspace

Every record is on a **subdomain** (`send.zaino-ai.com`, `resend._domainkey`,
`rsend`), never the apex:

- apex `MX` stays `smtp.google.com` (Google Workspace inbox)
- apex SPF stays `v=spf1 include:_spf.google.com ~all`
- `google._domainkey` DKIM stays as it is

Resend uses `send.zaino-ai.com` as its own envelope/bounce path. The apex
mailboxes keep working exactly as before; listmonk only *sends* through Resend,
and replies arrive at the Google Workspace mailbox.

## Optional: DMARC

There is no DMARC record on `zaino-ai.com` today. When both Google Workspace
and Resend are sending for the domain, a permissive starter record is:

| Type | Name | Value |
|---|---|---|
| TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:louayrjili-ceo@zaino-ai.com` |

`p=none` monitors without quarantining; tighten to `quarantine` once the
reports look clean.

## Check from a terminal

```bash
dig +short TXT resend._domainkey.zaino-ai.com
dig +short MX send.zaino-ai.com
dig +short TXT send.zaino-ai.com
dig +short CNAME rsend.zaino-ai.com
```

When all four resolve, Resend shows `zaino-ai.com` as **verified**, and
listmonk's Settings → SMTP test answers `200` instead of
`550 The zaino-ai.com domain is not verified`.

## Records for `sohabi.app` (old sender)

The previous sender was `sohabi.app`, which is also unverified in Resend and
is no longer used as `MAIL_FROM`. Its records are documented in
[`../RESEND-DNS.md`](../RESEND-DNS.md) if you ever want that domain verified
too.
