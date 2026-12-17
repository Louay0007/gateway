#!/usr/bin/env bash
# setup-ai-outreach — create the cold-outreach list, subscribers, template and
# campaign in listmonk (all idempotent; the campaign is left as a DRAFT).
#
#   ./setup-ai-outreach.sh            # build things, leave campaign draft
#   ./setup-ai-outreach.sh --send     # additionally START the campaign
#
# Inputs: ai-outreach-targets.json (next to this script) + env:
#   LISTMONK_URL, LISTMONK_ADMIN_API_USER, LISTMONK_API_TOKEN, MAIL_FROM
#   (read from /opt/marketing/stack/.env automatically when ENV_FILE unset).
#
# Each company is a subscriber with attribs {greeting, accroche, societe, key}
# so one campaign template renders personalised per recipient via
# {{ .Subscriber.Attribs.greeting }} / .accroche.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-/opt/marketing/stack/.env}"
[ -f "$ENV_FILE" ] && { set -a; . "$ENV_FILE"; set +a; }

BASE="${LISTMONK_URL:-http://127.0.0.1:9000}"
TOKEN="${LISTMONK_API_TOKEN:?LISTMONK_API_TOKEN not set}"
APIUSER="${LISTMONK_ADMIN_API_USER:-api}"
FROM="${MAIL_FROM:?MAIL_FROM not set}"
TARGETS="${HERE}/ai-outreach-targets.json"
SEND="${1:-}"

python3 - "$BASE" "$APIUSER" "$TOKEN" "$FROM" "$TARGETS" "$HERE" "$SEND" <<'PY'
import base64, json, sys, urllib.request, urllib.error

base, api_user, token, from_email, targets_path, here, send = sys.argv[1:8]
hdr = {"Authorization": "Basic " + base64.b64encode(f"{api_user}:{token}".encode()).decode(),
       "Content-Type": "application/json"}

def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, method=method, headers=hdr, data=data)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, method, path, e.read().decode()[:400]); raise

spec = json.load(open(targets_path))
targets = spec["targets"]
LIST_NAME = spec["list"]
TPL_NAME = spec["template"]
CAMP_NAME = spec["campaign"]

# ── 1. The list (idempotent by name).
_, lists = call("GET", "/api/lists?per_page=all")
existing = next((l for l in lists["data"]["results"] if l["name"] == LIST_NAME), None)
if existing:
    list_id = existing["id"]
    print("list exists:", list_id, LIST_NAME)
else:
    _, made = call("POST", "/api/lists", {
        "name": LIST_NAME, "type": "private", "optin": "single", "status": "active",
        "tags": ["outreach", "ai-tunisie"],
        "description": "Cold outreach — sociétés IA & agences IA (Tunisie), 2026-12. Hors liste newsletter.",
    })
    list_id = made["data"]["id"]
    print("list created:", list_id, LIST_NAME)

# ── 2. Subscribers, one per company, with personalised attribs. Created
#       outside any list then attached with confirmed status so nothing is
#       double-opt-in mailed. Upsert: PATCH existing by email if present.
_, subs_res = call("GET", "/api/subscribers?per_page=all")
by_email = {s["email"].lower(): s for s in subs_res["data"]["results"]}

sub_ids = []
for t in targets:
    email = t["to"].lower()
    attribs = {
        "greeting": t["greeting"],
        "accroche": t["accroche"],
        "societe": t["societe"],
        "key": t["key"],
        "subject": t["subject"],
    }
    cur = by_email.get(email)
    if cur:
        call("PATCH", f"/api/subscribers/{cur['id']}", {"name": t["societe"], "attribs": attribs})
        sid = cur["id"]
        action = "updated"
    else:
        _, made = call("POST", "/api/subscribers", {
            "email": email, "name": t["societe"], "status": "enabled",
            "lists": [], "attribs": attribs,
        })
        sid = made["data"]["id"]
        action = "created"
    sub_ids.append(sid)
    print(f"  {action} subscriber {sid} {email} ({t['societe']})")

# Attach all to the list as confirmed.
call("PUT", "/api/subscribers/lists", {
    "ids": sub_ids, "action": "add", "target_list_ids": [list_id], "status": "confirmed",
})
print("subscribers in list:", len(sub_ids))

# ── 3. The campaign template (wrapper with content slot + unsubscribe).
wrapper = open(f"{here}/listmonk-wrapper.html").read()
content = open(f"{here}/listmonk-content.html").read()

# listmonk template = wrapper (uses {{ template "content" . }}); the per-recipient
# body is the campaign body itself. We store the wrapper as the template, and the
# content as the campaign body (which supports {{ .Subscriber.Attribs.* }}).
_, tpls = call("GET", "/api/templates")
ex_tpl = next((t for t in tpls["data"] if t["name"] == TPL_NAME), None)
if ex_tpl:
    call("PUT", f"/api/templates/{ex_tpl['id']}", {"name": TPL_NAME, "type": "campaign", "body": wrapper})
    tpl_id = ex_tpl["id"]
    print("template updated:", tpl_id)
else:
    _, made = call("POST", "/api/templates", {"name": TPL_NAME, "type": "campaign", "body": wrapper})
    tpl_id = made["data"]["id"]
    print("template created:", tpl_id)

# ── 4. The campaign: subject is templated per subscriber (listmonk compiles
#      {{ .Subscriber.Attribs.subject }}), body is the personalised content.
subject_tpl = "{{ .Subscriber.Attribs.subject }}"
_, camps = call("GET", "/api/campaigns?per_page=all")
ex_camp = next((c for c in camps["data"]["results"] if c["name"] == CAMP_NAME), None)
camp_payload = {
    "name": CAMP_NAME, "subject": subject_tpl, "lists": [list_id],
    "from_email": from_email, "type": "regular", "content_type": "html",
    "body": content, "template_id": tpl_id, "messenger": "email",
    "tags": ["cold-outreach", "ai-tunisie"],
    "altbody": "{{ .Subscriber.Attribs.greeting }}\n\n{{ .Subscriber.Attribs.accroche }}\n",
}
if ex_camp:
    call("PUT", f"/api/campaigns/{ex_camp['id']}", camp_payload)
    camp_id = ex_camp["id"]
    print("campaign updated:", camp_id, "status:", ex_camp["status"])
else:
    _, made = call("POST", "/api/campaigns", camp_payload)
    camp_id = made["data"]["id"]
    print("campaign created:", camp_id)

print(f"\nLIST={list_id} TPL={tpl_id} CAMP={camp_id}")

if send == "--send":
    call("PUT", f"/api/campaigns/{camp_id}/status", {"status": "running"})
    print("campaign STARTED (status running)")
PY
