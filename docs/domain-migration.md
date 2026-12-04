# Domain migration — `zaino.soon.it` → `zaino-ai.com`

**Status: complete.** The gateway's public hosts are `zaino-ai.com` and its
subdomains. The old `*.zaino.soon.it` names are **retired** and no longer
answer; the repo contains no reference to them.

This page records what moved, what a client must change, and how the cutover
was done, so a future host move repeats it without rediscovering the traps.

## The mapping

| Before (`soon.it`) | After (`zaino-ai.com`) |
|---|---|
| `zaino.soon.it` | `zaino-ai.com` (apex, portal) |
| `www.zaino.soon.it` | `www.zaino-ai.com` → 301 apex |
| `api.zaino.soon.it` | `api.zaino-ai.com` |
| `admin.zaino.soon.it` | `admin.zaino-ai.com` |
| `app.zaino.soon.it` | `app.zaino-ai.com` |

The API wire shape did **not** change: `https://api.zaino-ai.com/v1` is still
OpenAI-compatible, `https://api.zaino-ai.com` is still Anthropic-compatible,
and `zn-` keys, aliases and rates are identical. Only the host moved.

## What a customer changes — one command per shell

The `/docs` page carries this as a live section ("Migrating the base URL");
the source is `portal/components/docs/docs-migration.tsx`. Keep the two in
sync. The base URL lives in ONE variable per shell:

```bash
# bash / zsh / sh — current terminal
export OPENAI_BASE_URL="https://api.zaino-ai.com/v1"
export ANTHROPIC_BASE_URL="https://api.zaino-ai.com"

# persist across logins (zsh; use the bash files on Linux)
sed -i '' 's#api\.zaino\.soon\.it#api.zaino-ai.com#g' ~/.zshrc ~/.zprofile
```

```fish
set -Ux OPENAI_BASE_URL "https://api.zaino-ai.com/v1"
set -Ux ANTHROPIC_BASE_URL "https://api.zaino-ai.com"
```

```powershell
$env:OPENAI_BASE_URL    = "https://api.zaino-ai.com/v1"
$env:ANTHROPIC_BASE_URL = "https://api.zaino-ai.com"
```

```bat
set OPENAI_BASE_URL=https://api.zaino-ai.com/v1
setx ANTHROPIC_BASE_URL "https://api.zaino-ai.com"
```

Named clients read fixed variables or files:

- **Claude Code** — `ANTHROPIC_BASE_URL`, or the `env` block in `~/.claude/settings.json`.
- **Codex** — `base_url` in `~/.codex/config.toml`.
- **SDKs / `.env` / compose** — replace `api.zaino.soon.it` with `api.zaino-ai.com` in that file, restart the process.

Prove it with one call — `200` means host + key are right, `401` means the
host is right and the key needs re-checking:

```bash
curl -sS https://api.zaino-ai.com/v1/models -H "Authorization: Bearer $ZAINO_API_KEY"
```

## How the cutover was done, and why in this order

1. **DNS first** (Namecheap → Advanced DNS). A records for `@`, `api`,
   `admin`, `app` (and later `www`) → `197.5.133.66`. Delete the URL-redirect
   and parking CNAME; an apex URL-forward shadows the `@ A` record.
2. **Caddy dual-served both names**, so the old hosts kept answering while
   Let's Encrypt issued the new certs. Caddy obtains a cert per site address
   on reload, so pointing at the new names before DNS resolves fails ACME and
   can take the whole vhost down.
3. **Portal rebuilt** with `NEXT_PUBLIC_APP_URL=https://zaino-ai.com` — Next
   inlines `NEXT_PUBLIC_*` at build, so `/sitemap.xml` and `/robots.txt` (both
   prerendered) freeze on whatever the build saw. A runtime env change alone
   does not fix them.
4. **Static app re-pathed** — `data/code-app` is a prebuilt Next export with
   the host baked into 5 chunks + 2 test pages. Patched in place (19 URLs),
   verified by reversing the substitution and diffing byte-for-byte.
5. **Legacy vhosts and certs removed** once the new names were confirmed, and
   the `CADDY_*_LEGACY` machinery deleted from the Caddyfile, compose, Makefile
   and `.env.example`.

## Traps this migration hit, recorded so they are not rediscovered

- **An empty site address is a parse error.** `a.com, {$OLD:}` fails with
  "Expected another address". Dual-serve therefore needs a *defaulted*
  variable, never an optional one. Retirement is a file edit, not an env unset.
- **`www` with an A record but no vhost is a TLS failure,** not a redirect:
  `http://www` 308s to `https://www`, then the handshake fails because no cert
  exists. Either add a vhost (done: 301→apex) or delete the record.
- **OAuth callbacks are registered in the provider consoles,** not in this
  repo. After the move, Google/GitHub/Apple must each list
  `https://zaino-ai.com/api/oauth/<provider>/callback`, or social sign-in
  redirects to the provider and dies at the callback.
- **The portal build is memory-bound on a 4 GB box.** `next build` alongside
  litellm (≈1 GB resident) can OOM-kill a service. A temporary second swapfile
  (`/swapfile2`, 4 GB) carried the build; remove it after.
- **Prod is deployed by pushing to `main`,** and the deploy refuses a dirty
  tree. Hand-edits on the box for a hotfix must be committed back or the next
  deploy fails its first guard.
