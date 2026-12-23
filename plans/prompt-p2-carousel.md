# Design brief / prompt — P2 "Un agent fait 40 appels. On t'en compte 1."

> Paste everything between the two `===` rules into the design agent.
> Output: a 5-slide 1080×1350 carousel, rendered from HTML, plus the caption
> pack. Nothing in this brief is optional; anything not specified is forbidden.

===

## 1. Role and objective

You are the designer of record for Zaino AI's Instagram carousel of Monday
4 January 2027 — the single most important asset of the month. Your job is not
to make a pretty carousel. Your job is to make one claim land so hard that a
developer screenshots slide 3 and sends it to a colleague.

**The claim:** an agent can make forty upstream calls and the customer is
billed for one prompt. Tool calls, retries, replayed conversations and failed
requests are billed at zero. Only a successful inference counts.

**The audience:** Tunisian developers and freelancers who pay for AI tools in
dollars with a card that declines, plus international indie devs running agents
on three keys and three bills. They are technical, allergic to marketing
language, and will read the numbers before they read the words.

**The test the asset must pass:** a developer who has never heard of Zaino
should understand the counting rule from the images alone, with the caption
hidden. If they need the caption, the design failed.

## 1.1 The idea — what the carousel actually argues

This is the part that has to be right before a single pixel is placed. The
design is only good if it serves this structure; a beautiful slide that breaks
the structure is a failed slide.

**The argument, in one sentence:** everyone else's meter is written for the
vendor, ours is written for the work — so the unit of billing is the request
you *meant* to send, not the calls the machinery made on the way there.

**Why it lands:** it is not a price claim, it is a definition claim. Prices get
compared and matched. Definitions have to be *accepted*, and accepting one
changes how the reader thinks about every other invoice they pay. That is why
this is the month's lead asset and not the receipt.

**The rhetorical shape — four objections, one at a time:**

| Slide | The reader's silent objection | The slide's answer |
|---|---|---|
| 1 | "What is a prompt, exactly?" | One message you send. Nothing else. |
| 2 | "But my agent makes dozens of calls." | A tool call is 0. |
| 3 | "And my agent retries when a call fails." | A retry is 0. |
| 4 | "And I replay conversations when I re-run." | A replay is 0. |
| 5 | "So what *does* cost me?" | Only a successful inference. |

Each slide must be readable as a standalone answer to its objection, because
most people will see exactly one slide, in a screenshot or a reshare. That is
also why the `0` repeats identically four times: the repetition *is* the
argument. A reader who sees only slide 3 must still get "0" and "prompt" in one
glance, with no context.

**What the carousel must never become:**

- A feature list. Nothing here is a feature; it is a rule of accounting.
- A price post. 40 DT and 70 DT belong to the receipt series, not to this one.
- A comparison to a named competitor. The argument is self-evident or it is
  nothing; naming a rival turns a definition into a squabble.
- A defence. No slide apologises, hedges, or says "we think". The tone is the
  tone of a contract's second page: flat, precise, already agreed.

**The emotional target:** not excitement. Recognition. The reader should feel
"someone finally counted it the way it actually happens" — the specific relief
of a person who has watched a retry loop burn a budget at 2 a.m. Every design
decision below is in service of that flat, adult recognition, not of delight.

**The one line that must survive:** *un message que tu envoies = 1 prompt.*
If a change makes that sentence harder to find, the change is wrong.

## 2. Deliverables

Produce exactly these files. No extras, no variants, no "explorations".

| File | Spec |
|---|---|
| `p2-carousel-01.png` … `p2-carousel-05.png` | 1080×1350 px, sRGB, PNG-24, each ≤ 2 MB |
| `p2-carousel-linkedin.pdf` | 5 pages, 1080×1350 pt pages (portrait), images embedded, ≤ 8 MB |
| `p2-carousel.html` | The single source template, one file, `?slide=1…5` query param |
| `p2-carousel.json` | The content data: all strings, per slide, no copy hardcoded in HTML |
| `p2-caption.txt` | FR caption + EN caption + hashtags + per-slide alt text |

Five images and their derivatives. No video, no animation, no reel, no story
sized variant. If a deliverable is not in this table it does not get made.

Build it as HTML rendered headless with Playwright. There is already a renderer
at `marketing/lib/render.ts` and a reference card at
`marketing/templates/post-card.html` — read both for the plumbing, but **do not
reuse `post-card.html`'s visual style**: it uses radial glows and a violet
gradient, both banned in this series. New template, new file.

## 3. Hard constraints

Non-negotiable. A render that violates any of these is rejected, not adjusted.

1. **No gradients. No glows. No drop shadows. No 3D, no blobs, no glass, no
   texture overlays.** This is printed matter, not a SaaS card.
2. **Violet appears exactly once per slide.** One element — the arrow, the
   stamp, or the number — never two. Everything else is ink on paper.
3. **One number per slide**, set as the largest element after the hook.
4. **No vendor model names.** Never write Claude, GPT, OpenAI-as-a-brand,
   Anthropic-as-a-brand in the artwork. Wire-format compatibility is described
   as "format OpenAI" / "format Anthropic" only if it appears at all — it does
   not appear in this carousel.
5. **No invented numbers.** Every figure comes from the list in §4 and nowhere
   else. If a value is not in §4, it does not go on the card.
6. **No stock photography, no AI-generated illustration, no emoji, no icon
   fonts.** The only drawing is line geometry you construct in CSS/SVG.
7. **No fake terminal output.** This carousel has no terminal — if you add one,
   it must be a real capture, which means you do not add one.
8. **Do not redraw the mascot.** Zed does not appear in this carousel at all.
9. **Hook ≤ 8 words.** No line may end on a single short word (no widows).
10. **Body text never below 28 px** on the 1080-wide card.

## 4. The only facts allowed on the card

- One message sent = 1 prompt.
- Tool call = 0 prompt. Retry = 0 prompt. Replayed conversation = 0 prompt.
  Failed request = 0 prompt.
- Only a successful inference counts.
- Pro: 40 DT, 500 prompts, 5 keys, tiers fast / smart / frontier.
- Max: 70 DT, 1 000 prompts, 10 keys, adds fable.
- Free: 30 chat messages per day, no card.
- Trial: 3 days, no card.
- Pool is shared across an account's keys; it does not refill mid-cycle.

`40` in the hook means "forty calls", not 40 DT. Do not let the two 40s sit on
the same card where they can be confused — they do not here, keep it that way.

## 5. Design system — exact values

```
Canvas        #FAF9FB   (paper)
Ink           #0A0A0A   (all type and all line work)
Ink 60%       rgba(10,10,10,0.60)   (secondary labels)
Ink 12%       rgba(10,10,10,0.12)   (rules, hairlines)
Accent        #4922E5   (the single violet element — text-safe on paper)
```

`#4922E5` only. `#A558FB` is the on-black accent and must not appear on this
paper ground — it fails contrast for text and reads as a different brand.

**Type**

- Display / hook: **Inter 900**, letter-spacing `-0.04em`, line-height `0.94`.
- Labels / sub-lines: **Inter 600**, letter-spacing `0.14em`, uppercase,
  24 px.
- Every number and every mono line: **system mono** (`SF Mono`, `JetBrains
  Mono`, `IBM Plex Mono` in that order), with `font-variant-numeric:
  tabular-nums` and `font-feature-settings: "tnum" 1`. Numbers must not shift
  width between slides — this is why the series reads as one object.
- Inter must be installed, not faked. Fallback stack is
  `Inter, -apple-system, "Helvetica Neue", Arial, sans-serif` and the render
  must be checked with Inter actually loaded (`document.fonts.check('900 100px
  Inter')` returns true) before export.

**Grid**

- Canvas 1080×1350. Outer margin 80 px on all sides → content column 920 px.
- Header rule at y = 168. Footer rule at y = 1206. Content band y = 200…1180.
- Everything critical stays above y = 1200 (Instagram's caption sheet and the
  carousel dots eat the bottom edge on some clients).
- Corner stamps are fixed for the whole series and never move:
  - top-left, y = 88: `ZAINO · REÇU N° 002` — mono 22 px, letter-spacing
    `0.16em`, ink 60%.
  - top-right, y = 88, right-aligned: `01.2027` — mono 22 px, ink 60%.
  - bottom-left, y = 1240: `zaino-ai.com · 3 jours sans carte` — mono 22 px,
    ink 60%.
  - bottom-right, y = 1228: the brush-Z glyph, 28 px tall, ink 100%, from
    `brand/01-logo/svg/zaino-icon.svg` (recoloured to `#0A0A0A`, never the
    gradient version).
  - slide counter, bottom-right above the glyph, y = 1196: `01/05` — mono
    20 px, ink 40%.

## 5.1 The style — the law behind the values

The values above are a palette and a grid. This section is the aesthetic, and
it is what separates this carousel from every other dark-gradient dev-tool post
in the feed. Read it before laying out slide 1; check every slide against it
before export.

**The reference object is a printed receipt, not a slide deck.** A receipt has
no ornament, no brand moment, no whitespace used decoratively. It has a fixed
left margin because the paper feeds at a fixed left margin, tabular numbers
because a machine printed them, and a rule only where a total begins. Every
choice here should be defensible by the sentence: *a machine that charges by
the prompt printed this.*

**Four laws, in priority order:**

1. **Paper is the subject.** The ground is `#FAF9FB` and it stays empty. Empty
   space is not a design problem to solve, it is the thing that makes a 360 px
   `0` feel like a fact rather than an advertisement. Do not fill the bottom
   third. Do not add a footer band. Do not add a corner flourish.
2. **Ink is thin, type is heavy.** Line work never exceeds 2 px, and type never
   drops below 28 px. That single ratio — hairline rules under 900-weight
   display — is the entire visual signature of the series. If a slide feels
   soft, the type is too light or the rule is too thick; it is never a spacing
   problem.
3. **Violet is a stamp, not a colour scheme.** It marks the one thing the
   reader should look at, and it appears once. A slide with two violet elements
   is a slide with no focus. This is the rule most likely to be broken by a
   designer trying to be helpful.
4. **The grid is visible through the content.** Every element sits on the same
   left edge at x = 80 or on a documented offset from it. Nothing is centred
   "because it looked better". When five slides are swiped, the fixed left edge
   is what the eye reads as one object.

**Texture and depth:** none. No grain, no paper fibre, no subtle vignette, no
shadow under the stamp. The tampon is rotated and outlined; that is the whole
trick. A drop shadow would turn a stamp into a sticker.

**Anti-patterns — each of these is an automatic reject, not a preference:**

- A gradient anywhere, including a "very subtle" one on the ground.
- A glow, a blur, or a soft radial behind the number.
- The number in a coloured circle or a rounded pill.
- An icon next to a label. The label is the icon.
- Two typefaces doing the same job (a serif headline over a sans sub-line).
- Centred text on any slide.
- A "swipe" arrow at the right edge. The violet arrow is the only arrow.
- A logo lockup. The 28 px glyph is the whole brand presence.
- A coloured band, card, or panel behind any block of text.
- Letter-spaced lowercase. Labels are uppercase or they are not labels.

**The composition test, per slide:** squint until the words disappear. You
should see exactly three things — one heavy dark mass (the claim), one long
horizontal hairline, one small accent. If you see four or more masses, the
slide is too busy and one element is decoration.

**The series test:** lay the five PNGs side by side at 200 px wide. They must
read as five pages of one document — same margin, same header rule, same footer
stamp, same type scale, and a single accent that walks left to right. If any
slide looks like a different template, rebuild it from slide 1's frame rather
than adjusting it into place.

## 6. Slide-by-slide specification

Every slide uses the same frame from §5. Only the centre band changes. The
violet element is the only thing that moves between slides — it advances one
position to the right on each slide, which is what makes the set feel like a
sequence rather than five posters.

Common centre band geometry:

- Claim block occupies y = 260…700.
- Line work occupies y = 820…980.
- Answer block occupies y = 1000…1160.

### Slide 01 — the rule

```
[header: ZAINO · REÇU N° 002        01.2027]

  1                          ← Inter 900, 420 px, ink
  MESSAGE = 1 PROMPT         ← Inter 900, 76 px, -0.03em, ink

  TOOL CALLS · RETRIES · REPLAYS · FAILS = 0
                             ← mono 30 px, ink 60%, tabular

  ─────────────────────────●──────────▶
                             ← violet hairline, 2 px, y=940,
                               x 120→960, filled dot r=14 at x=140,
                               arrowhead 18 px at x=960

[footer stamps]
```

The `1` is the hero. Set it optically: `1` is a narrow glyph, so align it on
its stem, not on its bounding box, and let the word `MESSAGE` start at the same
left edge as the `1`'s stem.

### Slide 02 — the tool call

```
  40 tool calls ?            ← Inter 900, 96 px, ink

        ╭───╮
  ──────╯   ╰──────────────────▶
   ↑ loop of 60 px diameter at x=420, same 2 px violet hairline
     dot stays at x=140

  0                          ← mono 700, 360 px, tabular, violet #4922E5
  PROMPT                     ← mono 30 px, ink 60%, tracking 0.18em
```

The `0` here is the only violet on the slide — so the line work on this slide
must be **ink**, not violet. Rule of one: the loop is drawn in `#0A0A0A` at
2 px, the dot and the arrowhead are ink too, and the violet is spent on the
numeral. This is the contrast that teaches the eye where to look.

### Slide 03 — the retry

```
  2 retries ?                ← Inter 900, 96 px, ink

  ──────┬──────────────▶
        └──◀──┐  ┌──◀──┘
             ← two backward arcs, 2 px ink, bounce off x=780

  0                          ← mono 700, 360 px, violet
  PROMPT                     ← mono 30 px, ink 60%
```

### Slide 04 — the replay

```
  Une conversation rejouée ? ← Inter 900, 84 px (long hook — check widows)

  ────────────────(↻)────────▶
                  ✕           ← replay glyph 120 px, ink 2 px,
                                struck through with a 3 px violet diagonal

  0                          ← mono 700, 360 px, violet
  PROMPT                     ← mono 30 px, ink 60%
```

The strike-through is the violet element on this slide, so the `0` returns to
ink `#0A0A0A`. Deliberate: by slide 4 the reader already knows the `0` is the
answer, so the colour budget can be spent on the thing being cancelled.

### Slide 05 — the failure, and the stamp

```
  Un échec ?                 ← Inter 900, 96 px, ink

  ┌─────────────────┐
  │                 │
  │      ✓ 0        │        ← THE TAMPON. 320×320 px, rotated -4°,
  │                 │          3 px violet border, violet 8% fill,
  └─────────────────┘          mono 700 at 120 px, centred
     ← at x = 660, y = 700, overlapping the arrow's end

  0                          ← mono 700, 360 px, ink
  PROMPT                     ← mono 30 px, ink 60%

  seule une inférence réussie compte
                             ← Inter 600, 34 px, ink 60%, y=1120
```

This is the payoff slide and the one that gets screenshotted. Give the tampon
room: nothing within 80 px of its bounding box, and let it break the right
margin by 40 px so it reads as stamped onto the page rather than placed on it.

## 7. Line-work rules

- All hairlines are 2 px at 1080 width. The strike-through on slide 4 is 3 px
  so it reads as a mark, not a line.
- Arrowheads are solid triangles, 18 px long, 14 px wide, aligned to the stroke
  centreline.
- The arrow never crosses type. If it would, move the type, not the arrow.
- The dot at x = 140 on slides 1–3 is the origin marker and must be identical
  on all three (r = 14 px, filled).
- No rounded corners anywhere except the tampon's border-radius of 4 px.
- Draw the geometry in inline SVG with `shape-rendering: geometricPrecision`,
  not with CSS borders and pseudo-elements — the export must be crisp at 1×.

## 8. Caption pack

Deliver in `p2-caption.txt`, exactly as below. Do not reword, do not add
em-dashes, do not add emoji, do not add a call to action that is not here.

**FR (primary)**

```
Un agent fait 40 appels. On t'en compte 1.

On a construit notre compteur autour d'une seule question :
qu'est-ce qui mérite d'être facturé ?

• un message que tu envoies = 1 prompt
• un tool call = 0
• un retry = 0
• une conversation rejouée = 0
• une requête échouée = 0 — seule une inférence réussie compte

C'est pas un argument marketing. C'est le contrat de mesure.

Swipe → puis teste : 3 jours, sans carte.

#zainoai #llm #api #agents #devtools
```

**EN (same assets, LinkedIn + X)**

```
An agent makes 40 calls. We bill you for 1.

We built our meter around one question: what deserves to be invoiced?

• one message you send = 1 prompt
• a tool call = 0
• a retry = 0
• a replayed conversation = 0
• a failed request = 0 — only a successful inference counts

This isn't a marketing line. It's the measurement contract.

→ zaino-ai.com
```

**Alt text, per slide** (Instagram's alt field, 125 chars max each)

1. `Une règle : 1 message = 1 prompt. Les tool calls, retries et échecs comptent 0.`
2. `40 tool calls sur un agent, facturés 0 prompt.`
3. `2 retries, facturés 0 prompt.`
4. `Une conversation rejouée, facturée 0 prompt.`
5. `Un échec, facturé 0 prompt. Seule une inférence réussie compte.`

## 9. Acceptance checklist — run before you hand anything over

Run each check and report pass/fail with the measured value. A fail means fix
and re-render; do not hand over a known fail.

1. Each PNG is exactly 1080×1350 and under 2 MB (`sips -g pixelWidth -g pixelHeight`, `ls -l`).
2. Inter 900 is loaded, not substituted (check `document.fonts.check`).
3. Violet pixel count per slide: exactly one element. Eyeball against §6 — a
   second violet mark is the most common failure in this series.
4. Contrast: `#0A0A0A` on `#FAF9FB` ≥ 19:1; `#4922E5` on `#FAF9FB` ≥ 7:1
   (verify with a contrast checker, report the number).
5. No text below 28 px, no widow, no line over 8 words in any hook.
6. Slide 1's `1` and the word `MESSAGE` share a left edge measured at the stem.
7. The header serial, `01.2027`, footer URL, Z glyph and `01/05` counter are
   pixel-identical in position across all five slides (diff the renders).
8. The arrow's origin dot is at x = 140 on slides 1, 2 and 3 — measure it.
9. Nothing critical below y = 1200.
10. No vendor model name, no gradient, no glow, no stock image, no emoji
    anywhere in the output.
11. PDF opens at 5 pages, each 1080×1350 pt, images not re-compressed below
    90% quality.
12. Caption file matches §8 character-for-character, FR and EN both present.
13. **Idea test (blind):** hide the captions, show the five images to one
    person who has not read this brief, and ask them to state the billing
    rule. If they cannot state "one message = one prompt, everything else is
    zero", the design failed — fix the slides, not the explanation.
14. **Standalone test:** show slide 3 alone and slide 5 alone. Each must make
    sense without slides 1, 2 and 4.
15. **Squint test:** on each slide, squint to blur the type. Exactly three
    masses remain — claim, hairline, one accent. Four or more: delete an
    element.
16. **Series test:** five PNGs side by side at 200 px wide read as five pages
    of one document, with the accent walking left to right.
17. **Anti-pattern sweep:** confirm zero items from the §5.1 reject list —
    including "subtle" gradients, coloured pills, centred text, edge arrows,
    logo lockups, coloured panels.

Hand over a one-paragraph note stating which slide carries the strongest
argument and which is the weakest, and why. Designers who cannot tell which
slide is weakest have not read the argument.

## 10. What to do when something does not fit

Never shrink the type to make a line fit — that is how a series loses its
rhythm. In order:

1. Shorten the copy. The hook is allowed to be shorter than written; it is not
   allowed to be smaller.
2. Move the block, not the size.
3. If a slide still will not hold, drop the mono sub-label on that slide only —
   never the number, never the stamp.

Report any copy you shortened, with the before and after, in the handover note.
Do not silently rewrite the claim.

===
