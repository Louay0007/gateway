# Dashboard redesign — full plan

**Status:** proposal · **Date:** 2026-12-22
**Scope:** every signed-in dashboard page under `app/(app)/dashboard/*` and the
dashboard shell (`components/dashboard/*`, `components/settings/*`).
**Out of scope:** chat (`app/(chat)`), admin console (`app/admin`), marketing,
auth pages. They are listed only where the shell touches them.

**Related docs:** `docs/dashboard-architecture.md` (diagnosis, still valid),
`docs/dashboard-ux-plan.md` (Phases 0–3 shipped — this plan builds *on* it,
not over it). Where the three disagree, this file wins on visuals and
component choice only; the copy and quota contracts stay as written.

---

## 0. The goal in one paragraph

The dashboard is already honest: live data, real states, one answer at the
top, a quota tone shared by the strip and the bar. What it does not have is a
*system of surfaces*. Fourteen files import primitives ad hoc; cards, tables,
filters and dialogs are all built from a handful of shapes that happen to be
available in `components/ui/`. Meanwhile the portal now carries four full
design systems (`astryxdesign`, `heroui`, `react-aria-components`,
`kibo-ui`, plus the shadcn/ui composites in `components/ui/`). This plan
turns the dashboard from "styled with what was at hand" into a deliberate
redesign: **one shell, one page grammar, every screen composed from the best
component for its job** — visually denser, faster to scan, and consistent
between light and dark.

This is a *visual and compositional* redesign. Data fetching (`useApi`,
`/api/*`), copy (`status-copy.ts`, quota thresholds), routes, and URL state do
not change. No new API route is added.

---

## 1. What exists today (verified inventory)

### 1.1 Pages and entry points

| Route | Page file | View component | Lines |
|---|---|---|---|
| `/dashboard` | `app/(app)/dashboard/page.tsx` | `DashboardOverview` | 322 |
| `/dashboard/usage` | `app/(app)/dashboard/usage/page.tsx` | `UsageView` | 620 |
| `/dashboard/keys` | `app/(app)/dashboard/keys/page.tsx` | `KeysView` | 504 |
| `/dashboard/billing` | `app/(app)/dashboard/billing/page.tsx` | `BillingView` | 194 |
| `/dashboard/settings` | `app/(app)/dashboard/settings/page.tsx` | `SettingsPanel` | 143 |
| `/dashboard/redeem` | `app/(app)/dashboard/redeem/page.tsx` | `RedeemForm` + `PageHeader` | — |
| `/dashboard/docs` | `app/(app)/dashboard/docs/page.tsx` | `DocsHero` (console scale) | — |

Shell: `app/(app)/layout.tsx` (auth gate, email-verify banner, `SidebarProvider`,
`ShellIdentityProvider`, `TooltipProvider`, `Toaster`) →
`AppSidebar` (251) + `SiteHeader` (356).

### 1.2 Dashboard components (what each one is)

| File | Role | Primitives it imports today |
|---|---|---|
| `dashboard-overview.tsx` | Overview composition | `Button`, `PageHeader` |
| `status-strip.tsx` | One-sentence answer + one CTA | `Button` |
| `quota-meter.tsx` | `QuotaPoolMeter`, `QuotaExhaustedBanner` | `Progress` |
| `metric-rail.tsx` | One surface, four figures (`gap-px` dividers) | `Card` |
| `getting-started.tsx` | Onboarding checklist (retires itself) | — |
| `usage-area-chart.tsx` | Recharts area chart (requests + tokens) | `Card`, `chart` |
| `request-spark.tsx` | 24h sparkline | — |
| `overview-keys-panel.tsx` | Keys summary on Overview | `Badge`, `Button`, `Card`, `Progress` |
| `recent-activity.tsx` | Last 8 requests | `Badge`, `Card` |
| `plan-card.tsx` | Active plan panel (Billing) | `Badge`, `Button`, `Card` |
| `invoice-history.tsx` | Invoice rows (Billing) | `Badge`, `Button`, `Card` |
| `activation-code-form.tsx` | Redeem a code (Billing) | `Button`, `Input`, `Label` |
| `paywall-state.tsx` | No-subscription panel | — |
| `states.tsx` | `PanelSkeleton`, `ErrorState`, `FirstUseState`, `NoResultsState`, `PaywallState`, `RefreshingBar` | `Button`, `Skeleton` |
| `shell-identity.tsx` | Context: bundle + refresh | — |
| `app-sidebar.tsx` | Collapsible sidebar, account menu | `Avatar`, `Badge`, `Button`, `DropdownMenu`, `Sidebar` |
| `site-header.tsx` | Sticky header: title, ⌘K, bell, theme, avatar, locale | `Avatar`, `Button`, `Dialog`, `DropdownMenu`, `Input`, `Sidebar` |
| `nav.ts` | Nav entries + `titleForPath` | — |
| `keys-view.tsx` | Keys page | `Badge`, `Button`, `Card`, `Dialog`, `Input`, `Label`, `PageHeader`, `Progress`, `Table` |
| `usage-view.tsx` | Usage page | `Badge`, `Button`, `Card`, `PageHeader`, `Progress`, `Select`, `Table`, `Tabs` |
| `settings-forms.tsx` | `ProfileCard`, `PasswordCard`, `DangerCard` | `Avatar`, `Badge`, `Button`, `Dialog`, `Input`, `Label` |
| `settings/settings-panel.tsx` | Tab content switch | `Tabs` |
| `settings/settings-tabs.tsx` | 2×2 / 4-col tab strip | `Tabs` |
| `settings/settings-section.tsx` | `SettingsSection` / `SettingsRow` / `SettingsToggleRow` / `SettingsFooter` | `Switch` |
| `settings/notifications-card.tsx` | Quota notification toggles + thresholds | `Button`, `Input` |
| `settings/language-card.tsx` | EN/FR switch | — |

Supporting libs (pure, unit-tested, do **not** change shape):
`lib/dashboard/{format,quota-tone,status-copy,key-health,quota-alerts,use-usage-window}.ts`.

### 1.3 Component libraries available now

| Folder | What it gives the dashboard | Style situation |
|---|---|---|
| `components/ui/*` (shadcn/ui, Base UI) | **The default.** Button, Card, Badge, Table, Tabs, Dialog, Drawer, Sheet, Select, Input, Label, Progress, Skeleton, Switch, Tooltip, Sidebar, ScrollArea, Command, ContextMenu, DropdownMenu, InputOTP, Calendar, Carousel, Resizable, Chart + the custom primitives (`PageHeader`, `EmptyState`, `Banner`, `CodeBlock`, `Loader`, `Queue`, `Message`, `Chart`) | Already on the portal's tokens, already passes `design-system.test.ts`. |
| `components/astryxdesign` | `@astryxdesign/core` — 174+ components, Meta's system **globally loaded and themed** (reset + `astryx.css` + `theme-neutral` are already imported in `app/globals.css`) | Styled by the same cascade as the app. Safe to use **now**, with `label` props, `is*` booleans, `Text`/`Heading` children. Good candidates below. |
| `components/heroui` | `@heroui/react` v3 (RAC-based): `Meter`, `Alert`, `Tooltip`, `Tabs`, `Modal`, `Drawer`, `Kbd`, `Pagination`, `EmptyState`, `InputOTP`, `DatePicker`, `Table`, `ListBox`… | **Stylesheet NOT loaded globally** (would overwrite `--background`/`--accent`/`--radius`…). Use only where we adopt its class layer scoped — see §3.2. |
| `components/react-aria-components` | RAC primitives: `SearchField`, `DateRangePicker`, `Meter`, `ProgressBar`, `Disclosure`, `Tree`, `GridList`, `ResizableTableContainer`, `Virtualizer` | Unstyled: everything goes through Tailwind className. Useful for one thing only: a real, accessible **SearchField** and **date range**. |
| `components/kibo-ui` | `Gantt` (dnd-kit + jotai + Card/ContextMenu/Button, already ported to portal API) | Not used by the dashboard today. Reserved for the future usage "timeline" view; no requirement in this plan. |
| `components/daisyui` | Class catalogue only (plugin deliberately not loaded) | **Not used.** Keeps its warning comment. |

---

## 2. Hard contracts (must stay true after the redesign)

These are enforced by existing tests. The redesign must keep them green; a
task that would break one is *rejected* or must rewrite the test with
justification.

| Contract | Test | Rule for the redesign |
|---|---|---|
| No page renders its own `h1`; the sticky header owns it. | `tests/dashboard-layout.test.ts` | Every page keeps `PageHeader size="console"` with `lede`/`actions` **only**, never `title=`. |
| No hero-metric grid of stat cards; `metric-rail` uses `gap-px` + `bg-border` dividers; `stat-card.tsx` stays deleted. | same | A restyled `MetricRail` must still contain `gap-px` and `bg-border`, and no view may import `StatCard`. Redesigning the rail means styling its surface, not replacing it with four cards. |
| Settings grammar: every writing card routes through `SettingsSection` + has `SettingsFooter`; every field is labelled (`htmlFor` + `id`). | `tests/settings-layout.test.ts` | Restyle `SettingsSection`/`SettingsRow`/`SettingsFooter` in place; never write a fifth card shape. |
| Settings tabs: 2-col below `sm`, 4-col at `sm`; tab icons `aria-hidden`. Behaviour stays on one tab (Chat defaults on AI; Profile has `ProfileCard`+`PasswordCard`). | same | Keep `grid-cols-2` / `sm:grid-cols-4`; keep `aria-hidden`; don't move cards between tabs. |
| No gray/zinc/neutral/slate/stone palette *or* `emerald/amber/orange/green/red` status palette in any scanned component. | `tests/design-system.test.ts` | Every colour comes from a semantic token (`bg-card`, `text-muted-foreground`, `text-warning`, `border-destructive/30`…). |
| Hand-written `dark:` variants total < 100 across `components/` + `app/`. | same | No new `dark:` in any new dashboard component. Prefer token utilities that resolve per-theme. |
| Raw `<button>` only allowed in `components/chat/chat-sidebar.tsx` and `components/dashboard/app-sidebar.tsx`. | same | Every clickable is `Button` (with `nativeButton={false}` / `render={}` where it needs a link or Base UI trigger) or a design-system control. A new `<button>` fails. |
| `@layer reset, …` must stay first in `globals.css`; `@theme inline` must stay; Astryx `tailwind-theme.css` must not be imported. | `tests/astryx-integration.test.ts` | Do not load HeroUI/DaisyUI global sheets; do not reorder `globals.css`. |
| Every `t('namespace.key')` exists in both EN and FR; namespaced keys. | `tests/i18n-coverage.test.ts` | New copy goes into both dictionaries — or is left as plain copy where the existing page uses plain copy. Follow the file you are editing. |
| No `bg-white` without a `dark:` companion inside themed roots; tokens for everything else. | `tests/theme-colors.test.ts` | Use `bg-card`/`bg-background`/`bg-popover`. |
| Quota tone thresholds (80% watching, 95% warning, blocked at limit) and every status-string are fixed. | `dashboard-quota-tone`, `dashboard-status-copy`, `dashboard-key-health`, `dashboard-usage-window`, `dashboard-quota-alerts` | Don't touch `lib/dashboard/*` values. A redesigned component reads the same functions. |
| All seven product routes return 200 and stay on their URL. | `e2e/authenticated-pages.spec.ts` | No route renames, no redirects. |
| `page.tsx` files stay thin shells. | structure | Only the component under each page changes. |

---

## 3. Design direction

### 3.1 Three surface levels, not two

Today everything is a `Card` — the sidebar, the metric rail, keys table,
settings, chart, dialogs — so the eye has no hierarchy. The redesigned
dashboard uses **three** deliberate levels:

1. **Canvas** — `bg-background`, page padding `p-4 sm:p-6 gap-6` (unchanged in
   `app/(app)/layout.tsx`). Nothing sits on the canvas directly except a
   `PageHeader` and the top strip.
2. **Panel** — `Card` (information), used for: chart, tables, keys, plan,
   invoices, settings sections. One border, `ring-1 ring-foreground/10 bg-card`.
3. **Callout** — `Banner` / `Alert` / `StatusStrip` (a *decision*, not a
   datum). Only one callout can be at the top of a page; anything else is a
   `Banner` inline where it belongs (e.g. warning tone in `KeysView`).

Rule of thumb: *"Would I read it or act on it?"* Read → Panel; act → Callout.
`MetricRail` stays one card with `gap-px` dividers (contract), but becomes the
single anchor panel on Overview — with a slightly stronger surface
(`bg-card` + inner dividers) and the quota bar as its footer.

### 3.2 Which library for what (and why)

`components/ui` remains the **backbone** for everything structural. The plan
uses the other libraries in **exactly three places each** where they are
genuinely better than what the portal has, and never imports a second design
system's stylesheet globally.

| Job | Use | Why this one |
|---|---|---|
| Buttons, Cards, Badges, Tables, Tabs, Dialog, Drawer/Sheet, DropdownMenu, ContextMenu, Tooltip, Select, Switch, Input, Label, Progress, Skeleton | `components/ui/*` (Base UI) | Already on the portal tokens; the tests know them; every page already speaks this grammar. |
| Command palette (⌘K) | `components/ui/command` (`CommandDialog`, `CommandInput`, `CommandList`) — **replace** the hand-built `Dialog` + `Input` in `site-header.tsx` | Already added in the previous task; gives fuzzy search, keyboard nav, empty state for free. |
| Mobile navigation sheet | `components/ui/sheet` or `components/ui/drawer` (Base UI drawer, `swipeDirection`) — **replace** the ad-hoc mobile block in `app-sidebar.tsx` | Base UI drawer is touch-native and uses the same token layer. |
| Status callouts | `Banner` (`components/ui/banner`) + `StatusStrip` + `Badge` | Already the "callout" vocabulary; `Banner` has a dismissible `id` mechanism. |
| Chart | `components/ui/chart` (Recharts) — keep | Already themed through `ChartContainer` and the `--chart-*` tokens; don't swap to Astryx charts mid-migration. |
| Keys table / usage table | `components/ui/table` + `components/ui/context-menu` (row actions); pager built from `Button size="sm"` (there is no `ui/pagination` primitive — Astryx and HeroUI have one, but importing either would bring its idiom) | The context-menu we added pairs naturally with row actions; a hand-built prev/next pager stays token-native and needs no new primitive. |
| Empty/zero states | `components/ui/empty-state.tsx` (`EmptyState` — the one empty-state, already shipped but imported nowhere) + `components/ui/empty` primitives | `FirstUseState`/`NoResultsState` in `states.tsx` delegate to it (they keep their names and props at the call sites), with the three cases still visually distinct. `PaywallState` keeps its own primary-toned callout. |
| Skeletons | `components/ui/skeleton` (keep `PanelSkeleton` shape) | Contract: one skeleton per panel, `role=status`. |
| **Top strip & any inline alert** | `components/ui/banner` for dismissible; `components/astryxdesign` only for `Kbd` (keyboard hints, e.g. `⌘K`) | Astryx is globally themed and its `Kbd` is a nice small touch; anything biggerand it would be a second vocabulary. |
| **Key metadata** | `components/ui/badge` — keep | `Badge` is not for counts-only in this repo (it already carries state labels), and it's token-driven. |
| **Toast** | `components/ui/sonner` via `Toaster` — keep | Already in `app/(app)/layout.tsx`. |
| **Settings tabs** | `components/ui/tabs` (`variant="line"` on desktop, 2×2 grid below `sm`) | The existing `tabsListVariants` already exposes a `line` variant; use it for the settings strip. |
| **Search / filter** | `components/ui/input-group` + `Command` (for the `/dashboard/keys` name filter and `/dashboard/usage` filters) | Already built. |
| **Date range** | `components/ui/calendar` (react-day-picker v8) inside a `DropdownMenu`/`Popover`, or a `Select` — **defer** | Usage filters are 7/30/90 today; a range picker is an optional Phase. |
| **Drawer for key details** | `components/ui/drawer` (`showSwipeHandle` on mobile) | Mobile-friendly details view from the keys table; desktop uses `Dialog`. |

**Deliberately not adopted for the dashboard surface:**

- **HeroUI components as visible widgets.** Its CSS is a second set of tokens
  (`--accent`, `--background`, `--border`…); loading it globally would repaint
  the app, and scoping it per-route is a bigger migration than this redesign
  is worth. It stays installed and available via `components/heroui` for a
  future page that opts in.
- **daisyUI classes.** Not loaded; no page may start using `btn`/`card` class
  names.
- **Astryx `Dialog`/`Card`/`Button`.** They already carry Astryx styling and
  props (`label`, `isOpen`), which would fork the idiom. Only `Kbd` (and maybe
  `Kbd`-like stateless atoms) are taken; the rest stays `components/ui`.
- **Kibo Gantt.** No dashboard page has a schedule today. Reserved.

### 3.3 The shell

- **Sidebar** (`app-sidebar.tsx`): keep the existing `Sidebar` primitives and
  structure. Changes are visual: nav item icon size, active item gets
  `data-active:bg-sidebar-accent` (already), a collapsible group label for
  Product vs Account from `nav.ts` (`navMain` / `navSecondary`, already), and
  the account dropdown's avatar + plan badge gets a tidy separator. The one
  raw `<button>` stays (allowed by test).
- **Header** (`site-header.tsx`): title comes from `titleForPath`; the ⌘K
  control switches from a hand-built `Dialog`+`Input` to `CommandDialog`
  (`components/ui/command`) and shows a `Kbd` hint from Astryx. Bell and
  theme/locale menus keep `DropdownMenu`. The spend figure stays where it is
  (the price in the header is the single place a customer sees money).
- **Mobile**: `app-sidebar`'s mobile nav becomes a `Sheet`/`Drawer`; the
  header title truncates with `min-w-0`.

### 3.4 The page grammar

Every dashboard page is composed top-to-bottom in this order, skipping parts
that do not apply:

```text
PageHeader size="console"  lede + actions (never title)
RefreshingBar show={…}
Callout slot   StatusStrip  |  EmailVerifyBanner (shell)  |  Banner
Content        one of: MetricRail · Panel(Card) · Tabs(Panel) · SettingsSection
```

- **One callout at the top.** `StatusStrip` on Overview; the verify-email
  `Banner` sits in the layout above `children` (it already does).
- **One page action cluster** in the `PageHeader` `actions`: a primary action
  plus at most one icon button (refresh). Never a second toolbar row.
- **Panels** are full-width and stacked on mobile, 2-up on `md` where the
  content is short (keys + recent activity).
- **Tables** keep `table-fixed`, `CardContent className="px-0"`; header row
  becomes `text-muted-foreground bg-transparent` (already); row hover uses
  `hover:bg-muted/50`; no borders between rows except `border-b border-border`.
- **Empty, loading, error**: use `states.tsx` every time (`PanelSkeleton`,
  `ErrorState`, `EmptyState`). A panel with rows has all four (`loading`,
  `error`, `empty`, `data`).

---

## 4. Component-by-component mapping

The table is the contract for the redesign: *the same component name stays*
(imports, tests and pages do not churn), only its internals and imports move
to the chosen primitives.

| Component | Stays | New / changed pieces |
|---|---|---|
| `states.tsx` → `FirstUseState` / `NoResultsState` | Exported names + props stay (`title`/`body`/`action`; `what`/`onClear`) — they are what call sites import. | Implement both on the shared `components/ui/empty-state.tsx` (`EmptyState` — already shipped, currently imported nowhere) or on `components/ui/empty` primitives; the visual variants stay distinct: `first-use` dashed border, `no-results` plain with "Clear filters". `PaywallState` stays its own wallet-toned callout (`bg-primary/5 border-primary/30`) and is *not* collapsed into an empty state. |
| `states.tsx` → `PanelSkeleton` | `rows`, `role=status`. | Skeleton cells use `components/ui/skeleton` sized per row grid, with a faint `animate-pulse`. |
| `states.tsx` → `ErrorState` | Props (`error`, `onRetry`). | Tone `bg-destructive/5 border-destructive/30`; retry `Button variant="outline" size="sm"`. Never print a status code. |
| `states.tsx` → `RefreshingBar` | `show`. | Thin `Progress`-less top line: fixed 2px bar with `bg-primary` and opacity, no layout shift. |
| `status-strip.tsx` | Props (`promptLimit`, `promptsUsed`, `poolTokens`, `poolUsedTokens`, `periodStart`, `periodEnd`, `noPlan`). | Surface = `Card`-like callout (`rounded-xl border bg-card/80 px-4 py-3`) with tone → `text-warning` / `text-destructive` and CTA `Button size="sm"`. Copy untouched (tests pin it). |
| `quota-meter.tsx` → `QuotaPoolMeter` | Props; reads `quotaTone`/`quotaPercent`. | `Progress` track `h-2 rounded-full bg-muted`; indicator tinted by tone (`bg-primary`, `bg-warning`, `bg-destructive`). Labels use `tokensCompact`. Footer becomes the metric rail's footer on Overview. |
| `quota-meter.tsx` → `QuotaExhaustedBanner` | Kept (still used inside `StatusStrip` for `blocked`). | `components/ui/banner` styling (solid/`variant=normal`) instead of custom divs. |
| `metric-rail.tsx` | `gap-px bg-border` grid + four figures. | One `Card` with `p-0 overflow-hidden`; each cell `px-4 py-4`; label `text-xs text-muted-foreground`, value `text-2xl font-semibold tabular-nums`, sub `text-xs`. Footer slot accepts the quota bar. |
| `overview-keys-panel.tsx` | Props. | `Card` + `CardHeader`/`CardContent`; rows `flex items-center justify-between`; active badge `Badge variant="secondary"`; revoked `variant="outline"`; max-slots `Progress`. |
| `recent-activity.tsx` | Props. | `Card` + `Table` (dense, no Card-around-card); status badges via `Badge`; model icon column; empty → `EmptyState variant="first-use"`. |
| `getting-started.tsx` | Props. | `Card` with `CheckCircle2` checklist; each row `flex items-start gap-3`; completed items muted, pending items primary; disappears when done (already). |
| `usage-area-chart.tsx` | Props + Recharts. | Keep `ChartContainer`; spacing/legend polish only (`ChartLegend`/`ChartTooltipContent`); add `aria-label`. |
| `request-spark.tsx` | Props. | Keep SVG; stroke colour read from `--color-primary`. |
| `dashboard-overview.tsx` | Composition order (strip → getting started → header → rail → chart → keys + activity). | Only imports change; no new fetches. |
| `keys-view.tsx` | All behaviour: create dialog, one-time plaintext, 402 → paywall, 409 → server wins, revoke confirm. | `Table` rows get a trailing `DropdownMenu` ("Copy key id", "Revoke…") alongside the existing row button; key name filter uses `InputGroup` + `SearchIcon`; slot `Progress` moves into the `CardHeader` right side; warning callout becomes `Banner`; empty table → `EmptyState variant="first-use"`. |
| `usage-view.tsx` | URL-driven filters, CSV export from the same query, two tabs (Table / By model), pagination. | Filter row becomes `DashboardToolbar` (`Select` for range + model + key, each wrapped in a labelled `InputGroup` or grid); `Table` sticky header; toolbar actions (`Export`) move into `PageHeader` actions; `Tabs variant="line"` for the two tabs; the existing Button-based pager stays (only restyled), numbers via `tabular-nums`; empty table → `NoResultsState`. |
| `billing-view.tsx` | Activation code flow, plan, invoices. | `PlanCard` and `InvoiceHistory` restyled to `Card` grids; `PageHeader` actions unchanged; `Badge` for plan status; `Banner` for trial/pending; `ActivationCodeForm` gets `InputOTP`? **No** — codes are free-form (X–Y–Z), keep `Input`; only polish spacing + `Label`. |
| `settings-panel.tsx` | Tab switch (profile/ai/notifications/danger). | Tabs strip: `tabsListVariants({ variant: "line" })` on `sm+`, 2×2 grid below (contract). Content grid unchanged. |
| `settings-tabs.tsx` | 2-col / 4-col grid, icons `aria-hidden`. | Same markup, updated tab classes (`TabsTrigger` active indicator), no structural change. |
| `settings-section.tsx` | `SettingsSection`, `SettingsRow`, `SettingsToggleRow`, `SettingsFooter`. | Surface `Card`-like; section header `px-4 py-3 border-b border-border`; row `grid gap-4 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,360px)]`; footer `flex items-center justify-between border-t`. Keep `const Rail = htmlFor ? "label" : "div"`. |
| `settings-forms.tsx` | `ProfileCard`, `PasswordCard`, `DangerCard`. | `ProfileCard`: avatar + fields, save via `Button size="sm"`. `PasswordCard`: password checklist kept. `DangerCard`: two-column "removed / kept" grid — restyle with tokens, keep `Dialog` confirmation and slug typing. |
| `settings/notifications-card.tsx` | Toggles + threshold input. | `SettingsToggleRow` switches; threshold input `Input type="number"` inside `InputGroup` with suffix; `SettingsFooter` save. |
| `settings/language-card.tsx` | EN/FR. | Build on `ToggleButton`/`Button variant="toggle"` segmented control. |
| `plan-card.tsx` | Props. | `CardHeader` with plan `Badge`; price `tabular-nums`; `Button`s in footer. |
| `invoice-history.tsx` | Props. | `Table` rows, download `Button variant="ghost" size="xs"`, `Badge` status (paid = `success`, pending = `warning`, failed = `destructive`). |
| `activation-code-form.tsx` | `apiSend`, success toast. | `Input` + `Label` + `Button`; inline `FieldError` text using `text-destructive`; no new deps. |
| `paywall-state.tsx` | Props. | `Empty`-styled with a plan CTA; copy stays. |
| `site-header.tsx` | Title, bell, theme, locale, avatar, spend. | ⌘K → `CommandDialog` + `CommandInput`/`CommandList`/`CommandItem`; `Kbd` from `components/astryxdesign`; dropdowns keep `DropdownMenu`. |
| `app-sidebar.tsx` | Nav, active matching, staff gating, the allowed raw `<button>`. | Nav groups use `SidebarGroup`/`SidebarGroupLabel`; account menu row uses `Avatar` + `Badge`; mobile drawer via `Sheet`/`Drawer`. |
| `nav.ts` | `navMain`, `navSecondary`, `titleForPath`. | No change. |
| `shell-identity.tsx` | `bundle`, `refresh`, `refreshing`. | No change. |

---

## 5. File-by-file change list

**New files**

| File | Purpose |
|---|---|
| `components/dashboard/panel.tsx` | A thin `Panel` wrapper over `Card` + `CardHeader`/`CardTitle`/`CardContent` with the standard `px-0` table variant and a `footer` slot. One place that decides panel padding, so the 9 panels don't re-type it. |
| `components/dashboard/dashboard-toolbar.tsx` | The one filter/action cluster built from `InputGroup` + `Select` + `Button`, used by `usage-view` and `keys-view` (allowed: the two pages have genuinely the same job). |

**Modified files**

| File | Change |
|---|---|
| `components/dashboard/states.tsx` | `FirstUseState`/`NoResultsState` delegate to `components/ui/empty-state.tsx`; keep `PanelSkeleton`/`ErrorState`/`PaywallState`/`RefreshingBar`. |
| `components/dashboard/status-strip.tsx` | Callout surface + tone text; copy unstyled-touch. |
| `components/dashboard/quota-meter.tsx` | Tone-tinted `Progress`, rail footer slots; `QuotaExhaustedBanner` on `Banner`. |
| `components/dashboard/metric-rail.tsx` | One `Card`, `gap-px` + `bg-border` retained, cell typography, footer slot. |
| `components/dashboard/overview-keys-panel.tsx` | Panel via `panel.tsx`, badges/progress. |
| `components/dashboard/recent-activity.tsx` | Panel → dense `Table`. |
| `components/dashboard/getting-started.tsx` | Checklist card polish. |
| `components/dashboard/usage-area-chart.tsx` | Chart polish only. |
| `components/dashboard/dashboard-overview.tsx` | Use `Panel` wrapper; no logic change. |
| `components/dashboard/keys-view.tsx` | `DashboardToolbar`, `DropdownMenu` row actions, `Banner`, `EmptyState`. |
| `components/dashboard/usage-view.tsx` | `DashboardToolbar`, `Tabs variant="line"`, Button-based pager, `NoResultsState`. |
| `components/dashboard/billing-view.tsx` | `Panel` + banners. |
| `components/dashboard/plan-card.tsx`, `invoice-history.tsx`, `activation-code-form.tsx`, `paywall-state.tsx` | Panels, tokens, badges. |
| `components/settings/settings-section.tsx` | Surface + row grid restyle (contracts retained). |
| `components/settings/settings-tabs.tsx` | `Tabs variant="line"`. |
| `components/settings/settings-panel.tsx` | No logic change (tabs only). |
| `components/settings/notifications-card.tsx`, `language-card.tsx` | `InputGroup`/segmented control. |
| `components/dashboard/settings-forms.tsx` | Profile/Password/Danger polish; keep dialog flow. |
| `components/dashboard/site-header.tsx` | `CommandDialog` + `Kbd`. |
| `components/dashboard/app-sidebar.tsx` | Group labels, account row, mobile `Sheet`. |
| `app/(app)/dashboard/*/page.tsx` | **No change** (thin shells). |

**Do NOT create**: `components/dashboard/stat-card.tsx` (test), any second
footer, any new raw `<button>`, any `dark:` variant, any new palette class.

**Do NOT edit**: `lib/dashboard/*` (thresholds/copy are tested), `lib/api/*`,
`app/globals.css` layer order/imports (Astryx test), `app/api/*`.

---

## 6. Phases

Each phase ships independently and leaves production green. Effort assumes one
engineer familiar with the codebase, with `npx tsc --noEmit`, `npx vitest run`
and (when a signed-in account is available) `npx playwright test` as the
gate.

### Phase 0 — Foundation (1 day)

| Task | File | Done when |
|---|---|---|
| Add `Panel` + `DashboardToolbar` | `components/dashboard/panel.tsx`, `dashboard-toolbar.tsx` | Both compile; no page uses them yet. |
| Add the two primitives to the `ui` index the dashboard imports | — | `Empty`, `InputGroup` imports resolve in the new files. |
| Test guard for new shapes | `tests/dashboard-layout.test.ts` | A new assertion: no dashboard file contains `bg-(gray|zinc|neutral|slate|stone)-` and the `dark:` count stays < 100 (already in design-system; no new test needed unless we want a per-phase gate). |

**Acceptance:** `tsc` clean; `vitest` unchanged; zero visual change.

### Phase 1 — The shell (2 days)

| Task | File | Done when |
|---|---|---|
| ⌘K → `CommandDialog` | `site-header.tsx` | Opens with ⌘K, filters the same destinations as today, closes on Esc, focus returns to trigger. |
| `Kbd` hint | `site-header.tsx` + `components/astryxdesign` | `⌘K` shows in the trigger on `md+`; hidden on mobile. |
| Sidebar groups + account row | `app-sidebar.tsx` | Nav still highlights `?tab=` settings links (nav test); staff gating intact. |
| Mobile nav | `app-sidebar.tsx` | Below `md`, nav opens in `Sheet`; the two allowed `<button>` triggers stay. |
| Header truncation | `site-header.tsx`, `app-sidebar.tsx` | Title truncates at 375px without pushing actions off-screen. |

**Acceptance:** authenticated e2e still walks every page; `nav.test.ts` green;
no new `dark:`.

### Phase 2 — Shared surfaces (2 days)

| Task | File | Done when |
|---|---|---|
| `FirstUseState` / `NoResultsState` on `components/ui/empty-state.tsx` | `states.tsx` | The two empty variants still visually distinct (dashed vs plain); `action` and `onClear` still render; `PaywallState` unchanged. |
| `StatusStrip` callout | `status-strip.tsx` | Five tones read correctly in light/dark; CTA unchanged. |
| `QuotaPoolMeter` tone | `quota-meter.tsx` | Bar and sentence share `quotaTone` (already); `QuotaExhaustedBanner` on `Banner`. |
| `MetricRail` | `metric-rail.tsx` | One card; four figures; `gap-px`/`bg-border` present; footer takes the quota bar. |
| `Panel` adoption | panels listed in §4 | Every panel goes through `Panel`; visual diff is spacing only. |

**Acceptance:** Overview renders with a mocked 50% pool, 96% pool, no plan; no
`StatCard` import; design-system test green.

### Phase 3 — Overview (1.5 days)

- Compose: `StatusStrip` → `GettingStarted` → `PageHeader` → `MetricRail`
  (with `QuotaPoolMeter` footer) → `UsageAreaChart` → `OverviewKeysPanel` +
  `RecentActivity` 2-up.
- `RecentActivity`: dense `Table` with status badges.
- `OverviewKeysPanel`: slots `Progress`, `Badge` states, "Manage keys" link.
- No fetch changes (`useShellIdentity`, `/api/keys`, `/api/usage?page=1&pageSize=8`,
  `/api/usage/summary?bucket=day` — unchanged).

**Acceptance:** Screenshot at 375 / 768 / 1280; reading order sentence → next
step → numbers → where → who's wired. Live `tsc`/vitest green.

### Phase 4 — Usage (2 days)

- Filter toolbar (`DashboardToolbar`): range `Select`, model `Select`, key
  `Select`; same `useUsageWindow` and same query strings; CSV export from the
  same query (unchanged).
- `Tabs variant="line"` between Table and By model.
- Sticky table header; right-aligned numeric cells `tabular-nums`; model
  column with a small model icon; cache-read column muted.
- Pager: `Button size="sm"` prev/next + "Page X of Y" (the existing pager is already Button-based; only restyle it — no `ui/pagination` primitive exists).
- Empty states: no rows at all → `EmptyState first-use`; filtered to nothing →
  `EmptyState no-results` with "Clear filters".

**Acceptance:** `dashboard-usage-window.test.ts` green; CSV output identical;
screenshot at 3 widths.

### Phase 5 — Keys (1.5 days)

- Key slots meter in `CardHeader` right; warning callout → `Banner` with the
  same condition (`>= 80%` or near cap — read `quotaTone`).
- Table: Name (badge states from `lib/dashboard/key-health`), masked key
  (`font-mono text-xs`), models, created, last used, row action
  `DropdownMenu` ("Copy key ID", "Revoke…" → existing `Dialog` confirm).
- Create dialog: same fields/validation; after create the one-time plaintext
  panel stays (copy button, "will not be shown again"), rendered with
  `Banner` tone `warning`.
- `EmptyState first-use` when no keys; `PaywallState` on `402`; `409` →
  server state wins (unchanged).

**Acceptance:** `keys.test.ts`, `dashboard-key-health.test.ts` green; a 402
still renders the paywall; a 409 refreshes the list.

### Phase 6 — Billing & redeem (1.5 days)

- Plan card: name + `Badge` (`active` / `trialing` / `past_due`), price
  `tabular-nums`, period dates, CTA.
- Trial / pending banners → `Banner`.
- `ActivationCodeForm`: keep free-form `Input`; inline error; success toast.
- `InvoiceHistory`: rows with status `Badge`, date, amount, download.
- `Redeem` page: `PageHeader size="console"` lede/actions unchanged; form on
  the same `SettingsSection`? **No** — it is not settings; use `Card`.
- No change to `/api/billing/*` or invoice data.

**Acceptance:** `dashboard-billing-audit.test.ts` green; e2e visits
`/dashboard/billing`; no money figure invented.

### Phase 7 — Settings (1.5 days)

- Tabs: `variant="line"`, 2×2 below `sm`, 4 columns at `sm` (contracts).
- `SettingsSection` surface restyle (`Card`-like); rows in a two-column grid
  at `sm+` (`label | control`), footer bar with status + save.
- `ProfileCard`: avatar + name/email; `PasswordCard`: checklist unchanged;
  `DangerCard`: two-column remove/keep grid, dialog flow unchanged.
- `NotificationsCard`: toggles + `InputGroup` threshold.
- `LanguageCard`: segmented `Button variant="toggle"`.
- **Must keep**: `const Rail = htmlFor ? "label" : "div"`; all fields
  labelled; `<SettingsSection>` in every writing card; `<SettingsFooter>` in
  every writing card; Chat defaults on AI tab.

**Acceptance:** `settings-layout.test.ts` green; tab strip 2×2 at 375px.

### Phase 8 — Docs + polish (1 day)

- `/dashboard/docs`: `DocsHero` already branches to console scale (`text-2xl`);
  keep; restyle inner blocks with `CodeBlock`.
- Remove now-unused class strings/imports; ensure no dead `Panel` paths.
- Run `npx tsc --noEmit`, `npx vitest run`, `npx next build` (a build must
  succeed without a database — the shell is `force-dynamic`), and e2e if a
  seeded account exists.

**Acceptance (whole redesign)**

- `npx tsc --noEmit` → 0.
- `npx vitest run` → all green (currently ~124 files / 1733 tests).
- `npx next build` → succeeds.
- `tests/design-system.test.ts` green → no palette literals, `dark:` < 100.
- `tests/dashboard-layout.test.ts`, `tests/settings-layout.test.ts` green.
- Every dashboard route still 200 and stays on its URL.

---

## 7. Visual specs (the details that make it look designed)

### 7.1 Type scale in the console

| Role | Class |
|---|---|
| Page lede | `text-sm leading-normal text-muted-foreground max-w-2xl` (PageHeader already) |
| Panel title | `text-base font-medium text-foreground` |
| Panel description | `text-sm text-muted-foreground` |
| Metric value | `text-2xl font-semibold tracking-tight tabular-nums` |
| Metric label | `text-xs text-muted-foreground` |
| Table header | `text-xs font-medium text-muted-foreground` |
| Table cell | `text-sm` (numeric: `text-right tabular-nums`) |
| Callout headline | `text-sm font-medium text-foreground` |
| Callout detail | `text-sm text-muted-foreground` |
| Code / key / token | `font-mono text-xs` |

### 7.2 Spacing

- Page: `gap-6` (from layout), section internal `gap-4`, row `py-4 px-4`,
  header `px-4 py-3`.
- Panels: `p-0` on the Card when the header/content have their own padding.
- Rail cells: `px-4 py-4`; gap between cells is the `gap-px` hairline (no
  `gap-3`, contract).
- Dialog: `p-0 overflow-hidden`, header `px-6 pt-6`, footer `px-6 pb-6`.

### 7.3 Colour usage (tokens only)

- Surfaces: `bg-card`, `bg-popover`, `bg-background`, `bg-muted/40`.
- Text: `text-foreground`, `text-muted-foreground`, `text-card-foreground`.
- Tone: `text-warning` / `bg-warning/10 border-warning/30`;
  `text-success`; `text-destructive` / `bg-destructive/5 border-destructive/30`.
- Focus: rely on the primitive (`focus-visible:ring-ring`), never a custom
  outline.
- **Never**: `gray-*`, `zinc-*`, `slate-*`, `stone-*`, `neutral-*`,
  `emerald-*`, `amber-*`, `orange-*`, `green-*`, `red-*`, raw hex.

### 7.4 Motion (minimal)

- `RefreshingBar`: opacity pulse while `show`.
- `MetricRail` value: no animation on data change (numbers must be readable
  immediately); optional 150ms `transition-colors` on tone.
- Skeletons: `animate-pulse` only.
- No layout animations, no springs, no parallax in the console (`MagicCard`,
  `GlowHorizon`, `AnimatedBeam` are marketing-only; they stay out of the
  dashboard unless a single hero-less empty state uses one, which this plan
  does not).

### 7.5 Accessibility

- Every interactive has a name (`aria-label` for icon buttons).
- Status is never colour-only: tone gets a label too (the strip sentence
  already says it; a badge says `warning` → text).
- Tables: `<TableHeader>` uses `scope="col"` via `TableHead`; numeric columns
  `text-right`.
- Dialogs trap focus (Base UI `Dialog` does it); Esc closes; the trigger is
  the return point.
- Buttons that navigate use `nativeButton={false}` + `render={<Link href/>}`
  (existing pattern; avoids `<a role="button">` nesting).
- Keep `sr-only` loading text in `PanelSkeleton`.

### 7.6 Mobile (375px)

- Header: title truncates; actions collapse to icon buttons; the command
  trigger becomes icon-only (no `Kbd`).
- Sidebar: off-canvas `Sheet`.
- Metric rail: 2×2 grid below `sm` (`grid-cols-2`), 4 columns at `sm+`.
- Settings tabs: 2×2 grid below `sm` (contract).
- Tables: horizontal scroll inside the panel (`overflow-x-auto`) with the
  first column sticky, or a stacked row list below `md` for Keys
  (name + status first, actions in the `DropdownMenu`).
- Filters: stacked full-width controls, or a `Sheet` "Filters" on mobile.

---

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| `design-system.test.ts` fails on a stray palette class or `dark:` variant | Every component in the mapping table uses tokens only; run the test after each phase; grep for `gray-|zinc-|emerald-|amber-|dark:` before committing. |
| `dashboard-layout.test.ts` pins `gap-px` + `bg-border` in the rail | Keep those two classes in `metric-rail.tsx` verbatim; wrap in `Card p-0`, do not switch to a flex `gap-4`. |
| `settings-layout.test.ts` pins the grammar | Restyle `SettingsSection` internals only; keep the `Rail` label/div line; keep `SettingsFooter` on every card; keep tab grid classes. |
| A raw `<button>` slips into a new panel | Only `Button` (with `render`/`nativeButton` for links) and design-system controls. |
| Loading HeroUI/daisyUI CSS later | Comment in `components/heroui/index.ts` and `components/daisyui/index.ts` explains why it is not global; don't import `.css` from either in a dashboard file. |
| `EmptyState` change loses the three variants | Keep the `variant` prop and distinct visuals; tests of empty copy are string-level in `dashboard-status-copy`. |
| New copy missing from FR dictionary | Either use plain copy (as several current files do) or add the key to both EN and FR in `lib/i18n`; `i18n-coverage` fails otherwise. |
| `next build` needs a request when the shell is prerendered | `app/(app)/layout.tsx` is `dynamic = "force-dynamic"`; don't remove it. |
| Performance: more client components in tables | Keep tables server-rendered data via `useApi` unchanged; don't add new providers; `CommandDialog` is only mounted on open. |

---

## 9. Definition of done

1. All eight phases shipped; each phase's acceptance passed.
2. `npx tsc --noEmit` clean; `npx vitest run` green; `npx next build` succeeds.
3. `tests/design-system.test.ts`, `tests/dashboard-layout.test.ts`,
   `tests/settings-layout.test.ts`, `tests/nav.test.ts`,
   `tests/i18n-coverage.test.ts` all green.
4. Screenshots of the seven dashboard routes at 375 / 768 / 1280, light and
   dark, in the PR description.
5. No new API routes; no changed `lib/dashboard/*` constants; no changed
   routes or URL state; no new palette literals; `dark:` count below 100.
6. No `components/ui` primitive is forked for a single page; the `Panel` and
   `DashboardToolbar` wrappers are the only dashboard-owned surfaces.

---

## 10. Deliberately not doing

- Rebuilding the dashboard on Astryx `AppShell`/`SideNav` — the shadcn/Base UI
  sidebar is already integrated with the shell tests; swapping would be a
  rewrite, not a restyle.
- Loading HeroUI or daisyUI CSS globally — measured token collisions.
- A new chart library — Recharts via `ui/chart` already reads the chart
  tokens.
- A date-range picker in Usage (7/30/90 stays) — optional later; no data
  shape change needed.
- A Gantt/timeline on the dashboard — no schedule data exists.
- Dark-mode-only or theme-specific hacks — tokens already switch on `.dark`.
- Any new copy that changes what a number means — copy fixes are a separate
  pass from this visual redesign.
