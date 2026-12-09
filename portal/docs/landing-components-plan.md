# Landing page — component plan

**Status:** the component work in §2.1–§2.5 has SHIPPED (2026-12-06); the
remaining rules in §4 still bind anything added later · **Scope:**
`app/(marketing)/page.tsx` and the sections it mounts · **Out of scope:**
/pricing, /download, /connect, /docs, the seasonal artwork itself.

> **What actually shipped, against §5's sequence.** Steps 1–5 are done. The
> hero is untouched — it still renders `christmas-hero.webp` exactly as
> before, with no overlay and no markup change. The four new sections are
> `compatibility-strip`, `switch-section` (+ `snippet-tabs`),
> `aliases-section` and `what-you-get`, and they mount between the hero and
> the pre-existing beam/devices/products/pricing/faq/cta blocks. The
> components came from Magic UI's registry (MIT) and were vendored under
> `components/ui/magicui/` rather than installed with `shadcn add`, because
> the CLI rewrites `app/globals.css` and that file is hand-tuned. See the
> header comment in each vendored file for the exact deviations.

**How to read this.** Every claim about the current page below was measured in
the running app on 2026-12-06 (section heights at 1280px, computed styles, the
live DOM), not recalled. Every component named has a licence and an install
command I read from its own registry. Where I say a component should not be
used, that is the more important half of the plan.

---

## 0. The short answer

The landing page does not have a component shortage. It has **three structural
holes** and **one accessibility bug**, and adding components without fixing
those would make it prettier and worse:

1. **There is no `<h1>` on the homepage.** The hero headline ("ZAINO AI / ONE
   API FOR EVERY MODEL") is painted *inside* `public/hero/christmas-hero.webp`.
   Confirmed: `document.querySelectorAll('h1')` on `/` returns `[]`. The page
   has an `<h2>` "One API. Every model connected." and nothing above it. The
   hero text is not selectable, not translatable, not in the accessibility
   tree except as a 200-character `alt`, and Google reads the alt, not a title.
2. **The page never shows the product.** A gateway is an abstraction. The one
   sentence that sells it — *change `base_url`, keep your code* — appears
   nowhere. The repo already owns `components/ui/code-block.tsx` and the whole
   `ConnectPicker`; neither is on the homepage.
3. **The four aliases are invisible.** `fast`, `smart`, `frontier`, `fable`
   are the actual product (`/models` documents them properly). The homepage
   says "every model" and never shows the four.
4. **Dead length.** Sections 2–4 are three consecutive "who we are" bands
   (logo rail → beam diagram → device mockups) totalling 1158px before the
   visitor learns anything they can act on. Measured, top of page:

   | # | Section | Height | What it proves |
   |---|---|---|---|
   | 1 | Hero33 | 908px | a seasonal illustration |
   | 2 | Logo rail | 244px | logos of companies we do not work with |
   | 3 | AnimatedBeamSection | 536px | a diagram of "one API" |
   | 4 | DevicesSection | 378px | we have a desktop app |
   | 5 | ProductsSection | 784px | we have a CLI and an extension |
   | 6 | Pricing | 977px (844 of cards + its header band) | price |
   | 7 | FAQ | 844px | objections |
   | 8 | CTA | 544px | a button |

   Total `main` height: 5877px at 1280×900 — about 6.5 screens.

So the plan is: **fix the h1 with markup, not with a component**; **add a
"how it works" code section** (this is the one insertion that changes
conversion); **fold sections 3 and 4 into fewer, denser bands**; and only then
borrow components — mostly for the parts that are currently hand-built and
slightly worse than a battle-tested free one.

---

## 1. What is genuinely free, and what its licence actually allows

Read from each project's own registry and licence page. This matters because
"free" means three different things across these libraries.

| Library | Licence | Free tier | Install |
|---|---|---|---|
| **Magic UI** | MIT | all 75+ components; Pro is separate | `npx shadcn@latest add @magicui/<name>` |
| **Kokonut UI** | MIT | 100+ components; Pro separate | `npx shadcn@latest add @kokonutui/<name>` |
| **Motion Primitives** | MIT | 33 components | `npx motion-primitives@latest add <name>` |
| **Origin UI** | MIT | copy-paste blocks | manual / registry |
| **Aceternity UI** | **own licence**, not MIT | 114 components free | `npx shadcn@latest add @aceternity/<name>` |
| **21st.dev** | per-author | browse free, **2 copies/day** free | `npx shadcn@latest add "https://21st.dev/r/<author>/<component>"` |

**Aceternity's licence is not MIT.** It permits unlimited commercial end
products but forbids redistributing the source, selling components on a
marketplace, or building themes/templates to sell. Using a component on
zaino-ai.com is permitted; vendoring it into anything shipped as a template is
not. That is fine for this site, but it is a different obligation from the MIT
libraries above and should be a conscious choice.

**21st.dev's free tier is 2 component copies per day, across web, CLI and MCP.**
It is a marketplace, not a dependency. Its real value to this repo is that
ShadcnSpace — which already supplied `hero-33`, `cta-01` and `animated-text-06`
— publishes there. `components.json` already registers
`@shadcn-space: https://shadcnspace.com/r/{name}.json`.

**Nothing in this plan should be installed blind.** Every registry component
arrives with its own palette: `bg-slate-950`, `text-zinc-400`,
`from-violet-600`, `dark:` pairs. This repo runs two tests that fail on exactly
that — `tests/design-system.test.ts` (no `gray|zinc|neutral|slate|stone`
palette classes; `dark:` count must stay under 100; currently 47) and
`tests/theme-colors.test.ts` (no bare `bg-white` on a themed surface). A
component that lands unchanged will fail both. That is the conversion cost and
it is most of the work.

---

## 2. The insertion order that actually changes the page

Ordered by effect on a visitor, not by how fun the component is.

### 2.1 — An `h1` that is real text (no component; highest priority)

The hero is a single 2880×1620 WebP with the wordmark painted in. Keep the
artwork. Put the words in the DOM:

```tsx
<h1 className="sr-only">
  Zaino AI — one API for every model. OpenAI- and Anthropic-compatible
  endpoints with spend ceilings, instant keys, and D17 payment.
</h1>
```

`sr-only` because the artwork already shows the text visually and repeating it
at display size would fight the illustration. This costs nothing, fixes the
outline, and gives the page a heading the metadata already claims
(`title: 'Zaino AI — One API for Every Model'`). It should land before any new
section, because right now the page's heading structure is the bug.

*Alternative considered and rejected:* an overlay hero with the headline as
`<h1>` live text. That would cover the Santa/truck/lockup band the artwork
exists to show, and the hero's own comment (hero-33/hero.tsx:17-20) already
records why that was avoided.

### 2.2 — "Three lines to switch" — a code section (the one real conversion gap)

**Source: hand-written, on top of `components/ui/code-block.tsx` and
`lib/connect/tools.ts` — both already in the repo.**

The page currently *describes* compatibility ("OpenAI- and
Anthropic-compatible endpoints") and never demonstrates it, while `/connect`
has a working snippet generator for 14 tools. A landing page for a developer
product that does not show a request is missing its strongest proof.

What it should be: a three-tab `<Tabs>` (already a primitive,
`components/ui/tabs.tsx`, Base UI) switching between `curl`, `openai python`,
`anthropic python`, each rendering `snippetFor(tool, 'smart', 'sk-…')` through
`<CodeBlock>`. One accent, one copy button, no animation. Roughly 60 lines.

**Do not** install a third-party "code showcase" block for this. Every one I
looked at (Aceternity `code-block`, 21st.dev `Code Comparison`) brings its own
dark editor chrome and a typing animation that replays on scroll, and this
repo already has a `CodeBlock` tuned for streaming markdown with the copy
button hidden until the fence closes. Reuse beats import.

### 2.3 — The four aliases, shown (fixes gap 3)

**Source: `lib/models` catalog — already exists and is already rendered on
`/models` by `ModelCard`.**

A single row of four cards: alias, one line of capability, rate per 1M blended
tokens, and the plans that unlock it. No new component needed — `ModelCard`
exists. The point is that the homepage currently promises "every model" and
shows none.

This is where a **`NumberTicker`** (Magic UI, MIT) earns its place: `totalServed`
is already computed on `/models` (`catalog.reduce((sum, m) => sum + m.servedLast7d)`).
Counting it up once as the section enters is honest, measured, and already
sourced from the same ledger the dashboard reads. It is the only counter on the
page that would not be decoration.

```bash
npx shadcn@latest add @magicui/number-ticker
```

Customise: it ships with `text-black dark:text-white` defaults — pass
`className="tabular-nums text-mkt-ink"`, drop the `dark:` pair (the landing is
pinned light), and honour the global reduced-motion rule at
`app/globals.css:1100` (it collapses durations to 0.01ms, which leaves a
ticker pinned on its start value — render the final number directly when
`matchMedia('(prefers-reduced-motion: reduce)').matches`, the same guard
`ProductsSection` already uses at products-section.tsx:119).

### 2.4 — Compress sections 2–4 (deletion, not addition)

1158px of "who we are" before the first actionable thing is the page's real
length problem, and the fix is subtraction:

- **Logo rail (244px).** The eight marks are Nvidia, Supabase, OpenAI, Turso,
  Vercel, GitHub, Claude, Clerk — **companies this product has no relationship
  with.** `animated-beam-section.tsx:10-18` already states the repo's own rule:
  *"a third-party logo in marketing material implies sponsorship or
  affiliation, which we do not have and cannot claim."* The beam section
  honours it (the left node is a neutral terminal glyph). The logo rail does
  not. This is a live brand risk sitting 900px from the top of the homepage,
  and it should be resolved before it is decorated.
- **Beam (536px) + Devices (378px).** Both say "one product, several
  surfaces". They can be one band.

I would not add a component to fix either. The honest move is to decide what
the rail *is* (customers? press? "works with" wire formats, named in text?) —
and if there is no true answer, delete it.

### 2.5 — A "how it works" bento (optional, only after 2.2 lands)

**Source: Magic UI `BentoGrid` (MIT).**

```bash
npx shadcn@latest add @magicui/bento-grid
```

`BentoCard` takes `name`, `description`, `href`, `cta`, `background`,
`className`, `Icon` — a header-plus-background cell, which is the right shape
for four unequal facts (metering, the shared pool, D17, key policy). It reads
`bg-background`/`text-foreground`, so inside `.mkt-christmas` it inherits the
snow palette without a rewrite.

**The catch, and it is why this is optional:** `BentoCard`'s default
`background` slot expects a decorative animation per cell (Magic UI's own demos
put a calendar, an animated list and a beam in theirs). Three animations inside
one section, on a page that already runs a beam, a float loop, a terminal
timeline and a snow layer, is how a page starts to feel like a demo reel. If it
ships, it ships with **one** animated cell and three flat ones — or with the
content that `/pricing`'s `PricingProof` already carries, which is four
verifiable claims and currently lives only on `/pricing` (pricing-proof.tsx:31-48).

Reusing `PricingProof`'s copy is better than either Magic UI demo. It is
already written honestly and each claim maps to code.

---

## 3. Components worth taking, in priority order

Everything below is free and MIT unless marked. "Convert" means the work to
make it pass `tests/design-system.test.ts` and `tests/theme-colors.test.ts`.

**Shipped:** 1, 4 and 5, plus `magic-card` (§3.7) and `marquee` (§3.8), which
this table did not originally name. `bento-grid` was NOT vendored — the
`what-you-get` section takes its *shape* (a grid with unequal cells) but none
of its code, because `BentoCard` bakes in a per-cell background animation and
a `neutral-700`/`dark:` palette. The copy it renders is `METERING_PROOF`,
extracted from `PricingProof` so `/pricing` and the landing share one list.

| # | Component | Library | Where | Convert |
|---|---|---|---|---|
| 1 | `number-ticker` | Magic UI (MIT) | alias section (2.3) | ✅ vendored: `dark:` dropped, explicit reduced-motion guard, `tabular-nums` |
| 2 | `bento-grid` | Magic UI (MIT) | how-it-works (2.5) | ❌ shape only, no code — see above |
| 3 | `progressive-blur` | Magic UI (MIT) | logo rail + long FAQ | not taken; the rail uses a CSS `mask-image` fade, which is one line |
| 4 | `shine-border` | Magic UI (MIT) | the `smart` alias card | ✅ vendored: keyframes scoped locally, `#` stops → `--mkt-accent` |
| 5 | `spotlight` / `magnetic` | Motion Primitives (MIT) | CTA (`cta-01`) | not taken — the CTA already owns a GSAP arrow moment |
| 5 | `spotlight` / `magnetic` | Motion Primitives (MIT) | CTA (`cta-01`) | the CTA already has a GSAP arrow; take one, not both |
| 6 | `Model Selector` | Kokonut UI (MIT) | alias section alternative | heavy; only if the four-alias row needs to be interactive |

**Not worth taking, with reasons:**

- **`globe`, `dotted-map`, `world-map`** — this is not a geo product. A globe on
  a Tunisian LLM gateway is a stock-photo decision.
- **`animated-beam`** — the repo has one (`components/ui/animated-beam.tsx`) and
  uses it. A second implementation is a second thing to keep alive.
- ~~**`marquee`** — `InfiniteSlider` already does this and `LogoCloud` wraps it.~~
  **Reversed.** `InfiniteSlider` (framer-motion + `react-use-measure`) did not
  honour keyboard focus and merely inherited the global reduced-motion rule,
  which froze it mid-loop. Magic UI's `Marquee` is dependency-free, pauses on
  hover *and* focus-within, and goes static under `prefers-reduced-motion`.
  `LogoCloud` and `InfiniteSlider` were deleted with the vendor rail, and
  `react-use-measure` left `package.json` with them.
- **`magic-card`** (added to the take list after implementation) — a
  pointer-tracking card border. Taken because it replaced a hand-built card
  whose only affordance was a static hairline, and because its one motion is a
  direct response to the cursor rather than autonomous. Used on four cards and
  nowhere else.
- **Anything with a scroll-triggered typing animation.** The page already has
  one orchestrated typing moment in `ProductsSection` (gsap timeline, lines
  revealed by `clipPath`). A second one halves the effect of the first.
- **Aceternity's dark-mode heroes and backgrounds** (violet-on-black by
  default). The landing is pinned to `.mkt-christmas` — a light snow-blue
  canvas with a red-brown accent — and force-light on mount
  (`app/(marketing)/page.tsx:69-75`). Their components are built for the
  opposite ground. Converting one costs more than writing it.
- **21st.dev's generic marketing blocks.** With 2 free copies/day and
  per-component licences, it is the wrong tool for this page. Its one real
  contribution already happened: ShadcnSpace's `hero-33` and `cta-01`.

---

## 4. Rules for anything that does get installed

The landing page has a narrower contract than the rest of the app, and a pasted
component violates all four parts of it:

1. **It must render on `.mkt-christmas`.** That scope re-declares `--mkt-*` to
   snow blue `#cbe3f4` / ink `#14242f` / accent `#8f1a00`, and re-declares the
   core tokens with it (globals.css:396-453). A component reading
   `bg-background`/`text-foreground` inherits correctly; one reading
   `bg-slate-900` does not.
2. **No `dark:` pairs.** The page force-adds `light` and removes `dark` on
   `<html>` before first paint. A `dark:` class there is unreachable code. The
   global budget is 47 of 100 — headroom, not an invitation.
3. **No hardcoded palette.** `tests/design-system.test.ts:43` fails on
   `gray|zinc|neutral|slate|stone-\d{2,3}`. Use `--mkt-*` tokens or
   `color-mix(in oklab, var(--mkt-accent) …)`.
4. **Motion must degrade.** `app/globals.css:1100` collapses every
   animation/transition to 0.01ms under `prefers-reduced-motion`. A component
   that depends on an animation to reach its resting state (fade-in, marquee,
   ticker, draw-on-scroll) will render mid-frame. Every candidate above needs
   the explicit `matchMedia` guard that `ProductsSection` and
   `AnimatedBeamSection` already use.

---

## 5. Sequencing

| Step | Work | Why here |
|---|---|---|
| 1 | `sr-only` `<h1>` in `hero.tsx` | cheapest fix, closes a real a11y/SEO hole |
| 2 | decide the logo rail (delete, or rename to wire formats) | resolves a brand risk before adding to it |
| 3 | code section (§2.2) | the only insertion that changes what a visitor believes |
| 4 | four aliases + `NumberTicker` (§2.3) | shows the actual product |
| 5 | merge beam + devices into one band | −300 to −500px |
| 6 | `BentoGrid` or `PricingProof` reuse (§2.5) | only if 1–5 leave a gap |
| 7 | `shine-border` on the pricing card, `progressive-blur` on the rail | polish, last |

Steps 1–3 need no new dependency at all. Steps 4–7 pull from MIT registries;
`@magicui` and `@kokonutui` get added to `registries` in `components.json` next
to the existing `@shadcn-space`.

---

## 6. Two things found while reading, both outside this plan's scope

1. **The page contradicts itself about throttling.**
   `animated-beam-section.tsx:151` says *"no per-minute throttling — so a heavy
   hour costs you an hour, not a day"*. Two sections later (line 121 vs line 124
   of `app/(marketing)/page.tsx` — beam, then devices, then products, then
   pricing), `interactive-pricing-component.tsx:66,81` lists *"60 requests/min"*
   as an included feature on two plans. Both are on the homepage. One of them is
   wrong, and a buyer who reads both will not trust either.
2. **The devices section shows a phone and a MacBook, and `/download` sells a
   CLI and a VS Code extension.** `ProductsSection` says *"the same agent in
   your terminal … no editor or browser required"*, while `DevicesSection` says
   *"a full AI agent app built right in"* with App Store badges. The page is
   selling two products that the pricing ladder does not distinguish. Worth one
   decision before the page is re-sectioned.
