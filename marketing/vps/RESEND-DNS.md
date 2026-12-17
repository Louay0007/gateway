# Resend DNS records for `sohabi.app` — needed before listmonk can send

Resend reports the `sohabi.app` domain as **failed**: none of its DNS records
are in the zone yet. Add these four records at the DNS provider (same panel as
`listmonk.zaino-ai.com`), then press **Verify** in Resend (or wait — Resend
rechecks periodically).

| Type | Name | Value | Priority |
|---|---|---|---|
| TXT | `resend._domainkey` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCXZ5ebr/f/X67YCYZ/UjtwHAoQ7+gZsHVpkx7XGoQ24NObUTCxS5H6kLI3wr2la19Sig28Jyhc9inpCVZGTyUEHqbQIR21yP7tOlYsau2rRKbweM7RwteDgXXM8YiaaLZhsIvn9/Sc8Oloy8ze0wUvtpZxEGv7BBIxOzeGwLjd0QIDAQAB` | — |
| MX | `send` | `feedback-smtp.us-east-1.amazonses.com` | 10 |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | — |
| CNAME | `rsend` | `send.forge.rmta.net` | — |

## Why the `send` subdomain

Resend uses `send.sohabi.app` as the envelope/bounce path, leaving the apex
`sohabi.app` MX (PrivateEmail) and SPF untouched. Do **not** overwrite the apex
MX or the existing `v=spf1 include:spf.privateemail.com ~all` TXT.

## Check from a terminal

```bash
dig +short TXT resend._domainkey.sohabi.app
dig +short MX send.sohabi.app
dig +short TXT send.sohabi.app
dig +short CNAME rsend.sohabi.app
```

When all four resolve, Resend's domain page shows `verified`. Then listmonk's
Settings → SMTP test will answer `200` instead of
`550 The sohabi.app domain is not verified`.
