# Invoices

Every paid payment gets one numbered invoice, rendered to a black-and-white
A4 PDF from a LaTeX template. The row is the legal record; the PDF is its
artefact.

## When one is issued

`invoice_build` (every minute, `portal/scripts/jobs.ts`) does three things:

1. **Issue** — for every paid plan activation recorded in `audit_log`
   (`subscription.admin_granted` for WhatsApp sales and redeemed activation
   codes; the retired card rail's `subscription.subscription.activated` rows
   before 2026-12-17; trial/free plans are skipped) that has no invoice yet:
   take the next number, snapshot the document, insert the row.
2. **Build** — compile the PDF for every issued invoice whose `pdf` is still
   NULL (three attempts, then it gives up with `last_error` stored).
3. **Email** — send every activation-code invoice that already has its PDF
   and no `emailed_at`: branded email with the PDF attached, stamped
   `emailed_at` / `email_message_id` (migration 0074). Claimed before send
   (`email_attempts` capped at 3), so each invoice is mailed exactly once.

All three are idempotent: `invoices.activation_event_id` is UNIQUE and the scan
is `NOT EXISTS`; the builder only reads `pdf IS NULL`; the sender only reads
`emailed_at IS NULL`. Re-running is a no-op. A code redeemed at
`/dashboard/redeem` typically has its numbered invoice, PDF and email out
within one minute.

## The number

`ZA-<year>-<6 digits>` (`ZA-2026-000001`), allocated from `invoice_counters`
in the **same transaction** as the insert. A rolled-back insert rolls the
counter back, so the series has no gaps. One series per calendar year.

## Where the variables come from

| On the invoice | Source |
|---|---|
| Seller name, address, e-mail, phone | `INVOICE_SELLER_*` env (no table: pre-incorporation) |
| Seller matricule fiscal / RC | `INVOICE_SELLER_MF`, `INVOICE_SELLER_RC` (unset until the SUARL exists) |
| Customer name | `organizations.name` |
| Customer e-mail | owner `users.email` |
| Line description | `Abonnement <plans.name>` |
| Period | the subscription period the activation opened (`current_period_start` / `current_period_end`) |
| Amount HT | `plans.price_tnd_millimes` (fallback: USD cents × 3.1, rounded) |
| TVA | `INVOICE_VAT_BPS` (default 0) applied to the HT, rounded to the millime |
| USD equivalent / rate | `plans.price_cents`; `fx_rate` is null (no quoted rate is stored) |
| Payment reference | the activation audit event (`invoices.activation_event_id`) |
| Paid on | the activation's `audit_log.created_at` |

The snapshot is stored in `invoices.document` (JSON) at issue time. The PDF is
always rendered from that snapshot, never from the live tables, so a later
rename or re-price cannot rewrite an issued invoice.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `INVOICE_SELLER_NAME` | `Zaino AI` | Seller identity on the document |
| `INVOICE_SELLER_ADDRESS` | `Tunis, Tunisie` | |
| `INVOICE_SELLER_EMAIL` | `team@zaino-ai.com` | |
| `INVOICE_SELLER_PHONE` | `+216 56 794 578` | |
| `INVOICE_SELLER_MF` | unset | Matricule fiscal. Set it when the SUARL exists. |
| `INVOICE_SELLER_RC` | unset | Registre de commerce / RNE |
| `INVOICE_VAT_BPS` | `0` | TVA in basis points: `1900` = 19%. Keep 0 until registration. |
| `INVOICE_VERIFY_SECRET` | unset | HMAC secret for the barcode. **Unset = no barcode.** 32 random bytes as hex. |
| `INVOICE_LATEX_BACKEND` | `tectonic` | `tectonic` (local, private) or `http` |
| `INVOICE_LATEX_HTTP_URL` | `https://latex.ytotech.com/builds/sync` | Only for `http` |

## The LaTeX

`portal/lib/invoices/template.tex` is the document; `latex.ts` substitutes
`{{TOKEN}}` values and **throws if any token is left behind**. Values are
escaped by `format.ts` (`escapeLatex`), in one pass, so `& % _ # $ { } ~ ^ \`
cannot break the document. Non-Latin script is replaced with `?` rather than
rendered blank: the font stack is Latin-only, and an Arabic invoice needs an
RTL font and bidi, which is a future change.

The engine is XeTeX, so the font is loaded by file name with `fontspec`
(TeX Gyre Heros, the Helvetica clone in TeX Live) and the accents are UTF-8.

The logo is `portal/public/logo/zaino-invoice-lockup.png`, rasterised at
2400 px from `brand/01-logo/svg/zaino-lockup-mono-black.svg` (`sharp`) because
TeX has no native SVG support. The WhatsApp mark on the phone number is a
`fontawesome5` vector glyph (`\faWhatsapp`), which is why it is black and
scales cleanly: it is a font, not an embedded SVG.

The customer block (“Facturé à”) was removed from the paper on request. The
recipient is still in `invoices.document` and on the verification page.

## The authenticity barcode

Every PDF carries a horizontal Code 128 barcode (vector: bars drawn as LaTeX
rules by `lib/invoices/code128.ts`, no package, no image) encoding:

```
ZA-2026-000042-<nonce10>-<signature10>
```

The same string is printed in mono under the bars, so a scanner and a person
read the same thing.

- `nonce` = `base32(sha256(invoice id))[0..10]` (Crockford: no I, L, O, U).
  It is derived from the row's uuid, so **one code belongs to one invoice**;
  a code copied from another invoice fails the lookup.
- `signature` = `base32(HMAC-SHA256(secret, v1|number|total|issuedOn|nonce))[0..10]`.
  Editing the total or the date breaks it.

The console at `/admin/invoices/verify` accepts the scanned or typed code
(a USB scanner is a keyboard; the form is a plain GET) and shows three checks
separately: the code belongs to this invoice, the signature is valid, and the
stored invoice is still issued. Only all three display “Authentic invoice”.
It also shows the stored total: the signature proves the code, not the amount
printed on the paper.

Rotating `INVOICE_VERIFY_SECRET` invalidates every old barcode: treat it as a
long-lived secret. With no secret set, the barcode is omitted rather than
signed with a default.

## The two compile backends

- **`tectonic` (default)** — a 10 MB static binary installed in the `jobs`
  image (`portal/Dockerfile`), with the TeX bundle warmed at build time. The
  document never leaves the box.
- **`http`** — LaTeX-on-HTTP (`latex.ytotech.com`), an open beta with no key.
  It compiles the same XeLaTeX document in about two seconds and needs no
  image change. **It sends the rendered invoice to a third party**: customer
  name, e-mail, amount. Use it for previews and emergencies, not as the
  silent production default.

## Operating it

```bash
cd portal
npm run invoice -- --preview tmp/invoice.pdf        # sample, local engine
npm run invoice -- --preview tmp/invoice.pdf --http # sample, HTTP backend
npm run invoice -- --payment <activation id>       # issue the next pending invoice
npm run invoice -- --build 5                        # build 5 pending PDFs
```

Customer download: `GET /api/invoices` (list) and
`GET /api/invoices/<id>` (the PDF; `409` while it is still being generated).

## What is deliberately not here

- **Charged amounts.** Invoices are built from plan list prices, not from the
  figure agreed in the WhatsApp conversation — no charged amount is stored
  anywhere in the portal.
- **Credit notes.** `credit_notes` records refunds but has no PDF or number.
- **VAT before registration.** The invoice prints “TVA non applicable” at 0;
  it becomes a real VAT line when `INVOICE_VAT_BPS` and the matricule fiscal
  are set.
