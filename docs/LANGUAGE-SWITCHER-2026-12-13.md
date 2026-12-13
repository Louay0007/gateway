# Language switcher — design and placement · 13 December 2026

One component, three shapes, four placements. This is what each looks like,
where it sits, and why — plus the two defects a browser run caught that no
test would have.

---

## 1. The component

`components/i18n/language-switcher.tsx` — a single `LanguageSwitcher` with a
`variant` prop:

| Variant | Shape | Used for |
|---|---|---|
| `menu` (default) | Trigger shows a globe **plus the current code** (`🌐 FR`), opening a two-row menu with a check on the active language | App header, marketing bar fallback, auth pages |
| `inline` | Two segmented buttons, `EN / FR`, active one filled | Marketing navbar, mobile sheet, staff console |
| `field` | Labelled `<select>`, both names spelled out | Settings → Profile |

### Why `menu` shows the code, not just the icon

A bare globe in muted grey at the end of a row reads as stray chrome — the
first render made that obvious (see §4). Adding the active code costs 14px and
tells a reader what the control is *before* they open it, which is the entire
job of a two-item picker.

### Why a menu popup and not a native `<select>`

A native select cannot show a check beside the current value, renders in the
OS's own chrome on macOS, and would match none of the three surfaces. The menu
primitive is already two slots away in the app header (the account menu), so
this reads as part of the same system.

### Why there is no Apply button

The previous version required selecting a value and pressing OK. A language is
a single choice from two; committing on the click is the whole interaction.
`useTransition` keeps the trigger responsive while the server re-renders.

---

## 2. The four placements

| Surface | File | Position | Variant |
|---|---|---|---|
| **Auth** (sign in, sign up, reset, verify) | `components/auth/auth-shell.tsx` | A row with the logo, right edge; popup opens **rightward** into the page margin | `menu` |
| **Marketing navbar** | `blocks/hero-33/navbar.tsx` | In the action cluster, left of “Get an API key” | `inline` |
| **Marketing mobile sheet** | same file, sheet body | A labelled row above the account block | `inline` |
| **App header** | `components/dashboard/site-header.tsx` | Between search and the account menu | `menu` |
| **Staff console** | `components/admin/admin-sidebar.tsx` | Sidebar footer, above “Customer view” | `inline` |
| **Settings → Profile** | `components/settings/language-card.tsx` | Its own card between Profile and Password | `field` |

### The reasoning, briefly

- **Auth**: the logo and the switch share one row. Stacked, the switch floated
  alone with nothing beneath it — an orphan glyph. On one row it is anchored to
  the brand. The popup opens `side="right"` because a `bottom` popup landed on
  top of the “Se connecter” heading.
- **Marketing navbar**: inline segments rather than a menu, because that bar
  has room and a visitor should see both languages without a click.
- **App header**: compact menu, because that row is 16px tall; a full switcher
  would out-weigh the page title beside it.
- **Settings**: the discoverable copy. Someone struggling in the current
  language goes to Settings, not to a globe icon they do not recognise.

---

## 3. Behaviour

- Click → cookie `zaino_lang` written → `revalidatePath('/', 'layout')` →
  `router.refresh()`.
- Verified in a browser: **`t0` “Se connecter” → `t1` “Sign in” in under 300ms,
  with no navigation.** The refresh is what makes it immediate.
- Resolution: cookie → `Accept-Language` → `en`.
- `<html lang>` follows: `en` / `fr-TN`.
- The trigger's accessible name states the current value (`"Language: French"`).

---

## 4. Two defects the browser caught

Both were invisible to `tsc` and to all 1,757 tests.

**1. A server component called a client hook.**
`SocialNotice` is rendered by two server pages but called `useT()`. That is a
runtime boundary error — the page 500'd. Fixed by threading the translator
through as a prop, which also keeps the whole chain synchronous.

**2. The switch did not re-render the page.**
The action wrote the cookie and revalidated the server tree, but a client-side
call does not itself repaint the current page. The menu closed, the cookie
changed, and every visible string stayed in the old language until the next
navigation — which reads exactly like “the switcher is broken”. Adding
`router.refresh()` fixed it; the measurement in §3 is what proves it.

A third, smaller one came from looking at a screenshot rather than the DOM:
**“or continue with email” was still hardcoded English** in the social divider.

---

## 5. Honest scope

The switcher is complete and correct, and its mechanism is proven. What it
switches is not yet the whole product:

| Surface | Nav / chrome | Page body |
|---|---|---|
| Auth (sign in, sign up, reset) | ✅ | ✅ complete |
| Product nav + header | ✅ | — |
| Marketing nav + plan cards | ✅ | ❌ |
| Pricing, docs, landing, faq | ✅ | ❌ |
| Dashboard panels | ✅ nav only | ❌ (~151 prose nodes) |
| Staff console | ✅ nav only | ❌ |

The dictionary already carries the keys for the bodies (305 keys, EN/FR at
parity). Finishing a surface is the mechanical pass described in
`docs/I18N-EN-FR-2026-12-13.md` §5, and `tests/i18n-coverage.test.ts` fails if a
key is added to one language and not the other.

**Stated plainly so nobody reports it as a bug:** switching to French on the
pricing page gives French navigation and an English body. That is the current
state, not a regression from this change.

---

## 6. Verification

```
$ npx tsc --noEmit
(clean)

$ npx vitest run
Test Files  121 passed (121)
     Tests  1757 passed (1757)

$ npm run build
✓ Compiled successfully
✓ Generating static pages (23/23)
```

Browser checks, all against a running dev server:

- sign-in in FR — `html lang=fr-TN`, “Se connecter”, “Afficher le mot de passe”
- sign-in menu open — “Langue”, “English / Français”, check on Français
- click English — DOM flips to “Sign in” within 300ms, cookie `en`
- marketing bar EN — `Product / Resources / Company`, `EN | FR` with EN filled
- marketing bar FR — `Produit / Ressources / Entreprise`, FR filled
- mobile-width marketing — sheet carries the same `EN | FR` row
- no Arabic anywhere in the rendered output, either language
