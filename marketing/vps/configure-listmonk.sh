#!/usr/bin/env bash
# configure-listmonk — write the SMTP (Resend) + app settings into listmonk.
#
# listmonk keeps SMTP in its Postgres settings table, not config.toml (its
# docs are explicit: "Apart from a few low level configuration variables and
# the database configuration, all other settings can be managed from the
# Settings dashboard"). So this script updates them through the API exactly
# the way the admin UI does:
#   GET /api/settings  →  patch the fields  →  PUT /api/settings
#
# The email details are the gateway's own:
#   RESEND_API_KEY + MAIL_FROM (portal/lib/email/resend.ts)
# listmonk speaks SMTP, so the equivalent is Resend's SMTP relay:
#   smtp.resend.com:465 · TLS · user "resend" · pass = the API key.
#
# Idempotent: an SMTP block named "resend" is replaced in place; running twice
# leaves one block, not two.
set -euo pipefail

ENV_FILE="${ENV_FILE:-/opt/marketing/stack/.env}"
BASE="${LISTMONK_URL:-http://127.0.0.1:9000}"

set -a; . "$ENV_FILE"; set +a

: "${LISTMONK_API_TOKEN:?LISTMONK_API_TOKEN is not set (run: docker compose logs listmonk | grep API_TOKEN)}"
: "${RESEND_API_KEY:?RESEND_API_KEY is not set}"
: "${MAIL_FROM:?MAIL_FROM is not set}"

AUTH="${LISTMONK_ADMIN_API_USER:-api}:${LISTMONK_API_TOKEN}"
APP_ROOT="${LISTMONK_ROOT_URL:-http://localhost:9000}"
FROM_EMAIL="$MAIL_FROM"

python3 - "$BASE" "$AUTH" "$APP_ROOT" "$FROM_EMAIL" "${RESEND_API_KEY}" <<'PY'
import base64, json, re, sys, urllib.request

base, auth, root_url, from_email, resend_key = sys.argv[1:6]
hdr = {"Authorization": "Basic " + base64.b64encode(auth.encode()).decode(),
       "Content-Type": "application/json"}

def call(method, path, body=None):
    req = urllib.request.Request(base + path, method=method, headers=hdr,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, path, e.read().decode()[:400]); raise

_, cur = call("GET", "/api/settings")
s = cur["data"]

# App identity + public URL.
s["app.site_name"] = "Zaino AI"
s["app.root_url"] = root_url.rstrip("/")
s["app.from_email"] = from_email
s.setdefault("app.notify_emails", [])

# One SMTP block for Resend. Reuse the existing uuid if a block named resend
# already exists so a re-run edits in place instead of duplicating.
# Disable every other block: the default install ships smtp.yoursite.com
# enabled, and with two enabled blocks listmonk round-robins between them —
# half the campaign would bounce off a placeholder host.
for m in (s.get("smtp") or []):
    if m.get("name", "").lower() not in ("resend", "email-resend"):
        m["enabled"] = False

smtp = [m for m in (s.get("smtp") or []) if m.get("name", "").lower() not in ("resend", "email-resend")]
existing = next((m for m in (s.get("smtp") or []) if m.get("name", "").lower() in ("resend", "email-resend")), None)

smtp.append({
    "name": "resend",
    "uuid": (existing or {}).get("uuid", ""),
    "enabled": True,
    "host": "smtp.resend.com",
    "hello_hostname": "listmonk.zaino-ai.com",
    "port": 465,
    "auth_protocol": "login",
    "username": "resend",
    "password": resend_key,
    "email_headers": [],
    "max_conns": 5,
    "max_msg_retries": 2,
    "msg_retry_delay": "5s",
    "idle_timeout": "5s",
    "wait_timeout": "10s",
    "tls_type": "TLS",
    "tls_skip_verify": False,
    "from_addresses": [from_email],
})
s["smtp"] = smtp

# Signed subscriber links stay on; default install sets them enabled.
call("PUT", "/api/settings", s)
print("settings written:", s["app.root_url"], "| smtp blocks:", len(smtp))

# Ensure a "Zaino AI News" list exists (idempotent by name).
_, lists = call("GET", "/api/lists?per_page=all")
names = {l.get("name") for l in lists.get("data", {}).get("results", [])}
if "Zaino AI News" not in names:
    status, made = call("POST", "/api/lists", {
        "name": "Zaino AI News",
        "type": "public",
        "optin": "single",
        "tags": ["newsletter"],
        "description": "Newsletter Zaino AI — produit, prix en dinars, conseils dev.",
    })
    print("list created:", made["data"]["id"], "Zaino AI News")
    print("LISTMONK_LIST_ID=%s" % made["data"]["id"])
else:
    found = next((l for l in lists.get("data", {}).get("results", []) if l.get("name") == "Zaino AI News"), None)
    print("list exists: Zaino AI News (id=%s)" % found["id"])
    print("LISTMONK_LIST_ID=%s" % found["id"])
PY
