# AI_RULES.md — Zaino AI portal

Read this before touching code. It is the short version of what this repo is and which library does what.

## Tech stack

- **Next.js 16 (App Router), React 19, TypeScript strict.** Server components by default; `"use client"` only where state, effects or browser APIs are needed. `noUncheckedIndexedAccess` is on — handle possibly-undefined indexing.
- **Routing = the filesystem.** Routes live in `app/` with route groups: `(marketing)` public site, `(app)` signed-in product, `(chat)` chat product, `admin/(console)` staff console. Do not add a second router (no React Router, no pages/).
- **Tailwind CSS v4, CSS-first.** Tokens live in `app/globals.css` (`:root` / `.dark` + `@theme inline`). No `tailwind.config.ts`.
- **shadcn/ui on Base UI.** Primitives in `components/ui/`, built on `@base-ui/react` (not Radix, except `@radix-ui/react-label|slot|switch`). `cn` comes from `@/lib/utils`.
- **Astryx design system** (`@astryxdesign/*`) — the second primitive set, used mainly in the chat shell (SideNav, Avatar, Divider, MoreMenu). Imports are per-component: `@astryxdesign/core/Avatar`. Its CSS is imported once in `globals.css` and its layer order is load-bearing.
- **Postgres via Drizzle ORM** (`db/schema.ts`, `db/index.ts`, migrations in `db/migrations/`, hand-written; `0001_init.sql` is never regenerated). Drizzle Kit is config-only — no auto-migrations at runtime.
- **Auth: Auth.js v5 (`next-auth`) + Drizzle adapter**, plus in-repo OAuth, device-code (`RFC 8628`) and staff-session flows under `lib/auth/`. Server-side authorization always re-reads Postgres via `lib/auth/authorize.ts`.
- **Validation with Zod** (`zod`) at every API boundary; API errors go through the envelope in `lib/api/errors.ts`.
- **Tests: Vitest** for unit/logic (`tests/`, node environment), **Playwright** for e2e (`e2e/`). Scripts: `npm test`, `npm run test:e2e`, `npm run typecheck`.
- **Deployment: standalone Next output** (`output: 'standalone'`) behind Caddy, in Docker; cron-style jobs run through `scripts/jobs.ts`.

## Library rules — what to use for what

- **Layout & spacing:** Tailwind utilities + the existing shells. No inline `style={{}}` for layout; no raw hex or `px` values — use tokens.
- **Colour:** semantic tokens only (`bg-background`, `text-muted-foreground`, `border-border`, `text-warning`, `text-success`, `bg-destructive`). **Never** `gray-*`, `zinc-*`, `slate-*`, `emerald-*`, `amber-*`, `red-*`. `tests/design-system.test.ts` fails the build on this.
- **Buttons/links/inputs/dialogs/menus/tables:** import from `components/ui/*` (Button, Input, Select, Dialog, DropdownMenu, Sheet, Table, Tabs, Tooltip, Badge, Card…). Never hand-roll a `<button>` — only two files are allowed to (`components/chat/chat-sidebar.tsx`, `components/dashboard/app-sidebar.tsx`, both Base UI trigger slots), and the test asserts it.
- **New shadcn primitives:** add via the configured registries in `components.json` (`@shadcn-space`, `@magicui`) into `components/ui/`. Do not edit generated primitives to fit one page — wrap them in `components/`.
- **Icons:** `lucide-react` only. (`react-icons` is a leftover dependency; do not introduce it.)
- **Charts:** `recharts` through `components/ui/chart.tsx`. Don't pull in another chart library.
- **Toasts/notifications:** `sonner` (`toast()`), mounted once per route-group layout via `<Toaster />`.
- **Animation:** `motion/react` for component transitions; `gsap` only for the marketing/CLI timelines. Do not mix both in one component, and never add a third animation library.
- **Markdown / model output:** `streamdown` (+ `@streamdown/code`, `@streamdown/mermaid`) through `components/ai/markdown.tsx`; maths via `remark-math` + `rehype-katex`. Never render model text with `dangerouslySetInnerHTML`.
- **Data fetching in client components:** `useApi` / `apiSend` from `lib/api/use-api.ts`. No SWR, no React Query, no ad-hoc `fetch` in a component. Server components read the DB directly.
- **Mutating from a component:** call an `/api/*` route with `apiSend`; server actions are for auth/marketing forms (`app/actions/`, `lib/auth/*-actions.ts`).
- **Validation:** `zod` schemas, defined in the route or a `lib/**/schema.ts`, with human-readable messages — the API surfaces the first issue's message.
- **Database:** `db` from `@/db` with Drizzle queries and schema from `db/schema.ts`. Never write raw SQL outside migrations. New columns = a new numbered `.sql` file; never edit an applied one.
- **Errors:** throw the module-specific error (`AuthzError`, `KeyServiceError`, `BillingError`) and let `errorResponse()` map it. Do not return ad-hoc error shapes; the contract is `{ error: { code, message } }`.
- **Logging:** `log` from `lib/log.ts`. Never log key material, prompts, cookies or costs — the wrapper redacts, but don't rely on it.
- **Dates/money/number formatting:** `lib/dashboard/format.ts` and `Intl`. `lib/csv.ts` for exports.
- **i18n:** English + French only (`lib/i18n/config.ts`) — `getT()` on the server, `useT()` on the client. Add keys to `lib/i18n/dictionaries.ts` for both locales; `tests/i18n-coverage.test.ts` checks coverage. Don't invent a third locale.
- **Styling variants:** `class-variance-authority` + `cn` for reusable variants; a one-off conditional class is just a ternary.
- **Adding a dependency:** justify it against what is already installed above. If an equivalent exists, use it.

## Hard constraints

- Every new `/api/**` route must be classified in `lib/security/route-policy.ts` (public with a reason, or private); `tests/route-auth.test.ts` enforces it.
- Routes under `(app)` are authenticated — `app/(app)/layout.tsx` redirects anonymous requests.
- Keep `next.config.ts` CSP and security headers intact; adding a remote origin needs a real justification.
- Run `npm run typecheck` and `npm test` before calling work done.
