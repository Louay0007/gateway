# Public API v1 and signed webhooks

The documented, versioned surface for an account's own state: quota, model list,
and the events that change them. It sits beside the model surface
(`/v1/chat/completions`, `/v1/messages`, …) which is documented on `/docs`.

**Versioning.** The version is in the path: `/api/v1/…`. Within v1 we may add
fields and new routes; we do not remove or change the meaning of an existing
field. A breaking change is `/api/v2`.

---

## 1. Authentication

Every route takes the account's gateway key, the same `zn-` credential used for
inference:

```
Authorization: Bearer zn-…
```

The key is hashed (SHA-256) and matched against `api_keys`; a key that is
expired, revoked, or belongs to an inactive organization is refused with `401`.
`/api/v1/*` is reachable without a browser session by design
(`lib/security/route-policy.ts`), so this key check is the only authentication
on the path.

**Rate limit:** 60 requests per minute per key, shared across all v1 routes.
Over it: `429` with a `Retry-After` header and
`{"error":{"code":"rate_limited",…}}`.

Every response is `Cache-Control: no-store`.

---

## 2. `GET /api/v1/usage`

The account's quota state, for the key that asked.

```bash
curl https://zaino-ai.com/api/v1/usage -H "Authorization: Bearer zn-…"
```

```json
{
  "object": "usage",
  "plan": { "code": "pro", "kind": "paid" },
  "period": { "start": "2026-12-01T00:00:00.000Z", "end": "2027-01-01T00:00:00.000Z" },
  "prompts": { "used": 123, "limit": 500, "remaining": 377, "enforced": true },
  "chat": { "unlimited": true, "daily": null },
  "models": {
    "entitled": ["fast", "smart", "frontier", "embed", "embed-query", "rerank"],
    "chat": ["fast", "smart", "frontier", "embed", "embed-query", "rerank"],
    "api": ["fast", "smart", "frontier", "embed", "embed-query", "rerank"]
  },
  "tokens": {
    "used_by_model": { "smart": 123456 },
    "limits": { "smart": 180000000 },
    "blocks_spend": false
  },
  "key": { "expires_at": null }
}
```

| Field | Meaning |
|---|---|
| `plan.kind` | `paid`, `trial`, `free`, or `cut` (paused/suspended) |
| `period` | The subscription period the counts cover. `null` on the free tier, whose meter is daily. |
| `prompts` | The API prompt meter: `used`, `limit`, `remaining`, and `enforced`. `enforced: false` means the subscription is pinned to pre-prompt terms: the number is shown but does not cut access. `null` when the plan publishes no allowance (Enterprise). |
| `chat.unlimited` | True on paid plans: chat is not metered (0066). |
| `chat.daily` | Free tier only: today's messages and the cap, resetting at midnight Tunis. |
| `models.chat` / `models.api` | What chat may use now / what the API may use now. They differ when the API prompts are spent. |
| `tokens` | Cost view only. `blocks_spend: false` is explicit: tokens are not a second quota. |

**The prompt unit.** One prompt is one human message, counted `DISTINCT` on its
fingerprint so a retry, a tool round trip, or a re-sent request cannot spend two.
Chat turns do not count against the API allowance. A failed request is never
billed. The number returned is the same one the gateway enforces, because both
read `getAllowedModels()`.

---

## 3. `GET /api/v1/models`

The aliases available to this key.

```json
{
  "object": "list",
  "plan_code": "pro",
  "plan_kind": "paid",
  "data": [
    { "id": "fast", "object": "model", "owned_by": "zaino", "kind": "chat", "chat": true, "api": true },
    { "id": "embed", "object": "model", "owned_by": "zaino", "kind": "embedding", "chat": true, "api": true }
  ]
}
```

`id` is always an alias, never an upstream model name. `kind` is `chat`,
`embedding`, or `rerank`.

---

## 4. Webhook configuration

One endpoint per organization. HTTPS only.

### `GET /api/v1/webhooks`

```json
{ "object": "webhook", "configured": true, "url": "https://example.com/zaino",
  "events": ["quota.threshold", "quota.exhausted", "period.renewed"],
  "active": true, "hasSecret": true,
  "createdAt": "2026-12-12T10:00:00.000Z", "updatedAt": "2026-12-12T10:00:00.000Z" }
```

The secret is never returned here.

### `PUT /api/v1/webhooks`

```json
{ "url": "https://example.com/zaino",
  "events": ["quota.threshold", "quota.exhausted", "period.renewed"],
  "active": true,
  "rotate_secret": false }
```

All fields except `url` are optional. `events` defaults to all three. **`PUT` replaces the configuration**: omitting `events` on an existing endpoint resets it to all three, and omitting `active` re-enables it. The response includes `"secret": "…"` **only when the secret was just created or rotated** (`secret_shown_once: true`). Store it then; it cannot be read again.

`rotate_secret: true` invalidates the previous secret immediately.

### `DELETE /api/v1/webhooks`

Stops deliveries (`active = false`). The endpoint row and its delivery history
are kept. `404` when nothing is active.

The URL must be `https://` and must not resolve literally to `localhost`, a
private or link-local IP, or a `.local` / `.internal` host.

---

## 5. Events

| Event | When | Id |
|---|---|---|
| `quota.threshold` | A configured percentage of the period's prompts is crossed (default 80, 95; from the org's alert preferences). | `quota.threshold:<periodStart>:<threshold>` |
| `quota.exhausted` | The API prompt allowance is spent. | `quota.exhausted:<periodStart>` |
| `period.renewed` | A new subscription period started. Not emitted for a period that began before the endpoint existed. | `period.renewed:<periodStart>` |

Payload (one example per event family):

```json
{
  "id": "quota.threshold:2026-12-01T00:00:00.000Z:80",
  "object": "event",
  "type": "quota.threshold",
  "created": "2026-12-12T10:15:00.000Z",
  "api_version": "v1",
  "data": {
    "organization_id": "…",
    "plan_code": "pro",
    "plan_kind": "paid",
    "period": { "start": "2026-12-01T00:00:00.000Z", "end": "2027-01-01T00:00:00.000Z" },
    "prompts": { "used": 401, "limit": 500, "remaining": 99 },
    "threshold": 80,
    "percent": 80
  }
}
```

`quota.exhausted` carries the same `data` plus `models: { chat, api }` (api is
empty when exhausted). `period.renewed` carries `organization_id`, `plan_code`,
`plan_kind` and `period`.

**Idempotency.** `id` is stable for the same event in the same period, and the
delivery ledger is unique on `(organization_id, id)`. A retry re-sends the same
`id`: dedupe on it.

---

## 6. Delivery and signature

Headers on every POST:

| Header | Value |
|---|---|
| `X-Zaino-Signature` | `t=<unix seconds>,v1=<hex HMAC-SHA256>` |
| `X-Zaino-Event` | e.g. `quota.threshold` |
| `X-Zaino-Event-Id` | the payload `id` |
| `X-Zaino-Delivery-Id` | this attempt's ledger id |
| `User-Agent` | `Zaino-Webhooks/1` |

The signed string is `` `${t}.${rawBody}` ``, HMAC-SHA256 with your endpoint
secret. The timestamp is inside the signature so a captured delivery cannot be
replayed later.

Node:

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verify(secret, header, rawBody) {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  const given = parts.v1 ?? '';
  return given.length === expected.length &&
    timingSafeEqual(Buffer.from(given, 'hex'), Buffer.from(expected, 'hex'));
}
```

Python:

```python
import hashlib, hmac, time

def verify(secret: str, header: str, raw_body: bytes) -> bool:
    parts = dict(p.split("=", 1) for p in header.split(","))
    t = int(parts.get("t", "0"))
    if abs(time.time() - t) > 300:
        return False
    expected = hmac.new(secret.encode(), f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(parts.get("v1", ""), expected)
```

Verify against the **raw body bytes** before parsing JSON.

**Retries.** A delivery succeeds on any `2xx`. Otherwise it retries after
1 min, 5 min, 30 min, 2 h, 6 h (six attempts total), then stops with status
`failed`. A `3xx` is a failure: redirects are not followed, because the URL was
checked literally and a redirect could send the signed payload to an internal
address the check refused.

**Answer fast.** The sender times out after 5 seconds. Enqueue the work and
return `2xx`.

---

## 7. Security notes

- The secret is 32 random bytes (hex), generated server-side, returned once.
  Rotate it if it leaks (`rotate_secret: true`).
- HTTPS is enforced in the API and by a database `CHECK`.
- The hostname check is literal and cannot see DNS rebinding; egress policy on
  the sender is the control for that.
- No API response ever contains another organization's data: the org comes from
  the key, and every query is scoped to it.

---

## 8. Errors

The envelope is uniform:

```json
{ "error": { "code": "unauthorized", "message": "…" } }
```

| Status | Code | Meaning |
|---|---|---|
| 400 | `validation` | Malformed query or body. |
| 401 | `unauthorized` | Missing, malformed, expired, revoked or wrong-door key. |
| 404 | `not_found` | e.g. no active webhook to delete. |
| 429 | `rate_limited` | 60/min per key. Read `Retry-After`. |
| 500 | `internal` | Unexpected. The message is generic; details are in our logs. |
