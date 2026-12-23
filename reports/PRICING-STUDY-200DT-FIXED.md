# Pricing study — the 200 DT fixed bill

**Author:** Brain (strategy) · **For:** Louay Rjili (CEO & CTO) · **Date:** 2026-12-22
**Scope:** how the 200 DT/month fixed token block sets the price, and what the profit is.
**Basis:** every number below is derived from a file or a migration read this session. Nothing is invented.

---

## 1. The rule that decides everything

```
200 DT / month  =  6,000M weighted units  =  0.0333 DT per 1M weighted units
```

**The 200 DT is a fixed cost.** It is charged whether you serve 1 customer or 200. Below 6B units of usage, **the marginal cost of another customer is zero.** That is the single fact this entire table turns on.

Sources: `Zaino-Drive/05-MARKETING/strategy/PRICING-200DT-6B-REBUILD.md` §1 (the basis was given by the founder, 8 Dec 2026); `Zaino-Drive/02-FINANCE/02-COSTS/Cost-Basis.md` (the older 0.20 DT/1M basis is the pessimistic one).

> ⚠ **The cost basis is still UNPROVEN.** `Cost-Basis.md` says plainly: no upstream invoice exists, and four mutually exclusive margins circulate. `PRICING-200DT-6B-REBUILD.md` §9 lists three readings of "200 DT / 6B" — wholesale block, throttled allowance, or a monthly floor with metered usage on top. **This study uses the stated basis (deepest case) as instructed. If the basis turns out to be 200 DT / 1B instead of 6B, every margin here drops from ~97% to ~33%** (§10 of that file shows the collapse). The numbers are conditional on that one sentence in the contract.

---

## 2. What you sell today (read from the shipping files)

| Plan | Price | Prompts/mo | Models | Keys | Token ceiling | Source |
|---|---|---|---|---|---|---|
| Free | 0 | 30 messages/day | Fast, Smart | 0 | 3M | `portal/lib/pricing/facts.ts`, `0066` |
| Trial | 0 | 50 (3 days) | all four | 5 | 30M | `0061_prompt_plan_ladder.sql` §4 |
| **Zaino Pro** | **40 DT** | **500** | Fast, Smart, Frontier | 5 | 180M | `0061` §1, `PLAN_FACTS` |
| **Zaino Max** | **70 DT** | **1,000** | all four (+Fable) | 10 | 360M | `0061` §2 |
| Enterprise | quoted | contract | all four | 100 | — | `0061` §3 |

**Price per prompt:** Pro 40 ÷ 500 = **0.080 DT**. Max 70 ÷ 1,000 = **0.070 DT** (12.5% cheaper — the intended ladder step, asserted by `0061`'s guard).

**What actually stops a customer** (`portal/lib/entitlements/allowed-models.ts:13`): the prompt wall. The token pool is now a **ceiling only** — it no longer gates anything. So the customer buys *prompts*, and their token consumption rides inside the 6B block.

---

## 3. What one customer actually costs you

Measured per-request profiles from production (`Zaino-Drive/04-PRODUCT/PROMPT-PLANS-DESIGN-2026-12-08.md` §2), re-priced at 0.0333 DT/1M:

| Client profile | Weighted units / prompt | Cost per prompt | Margin at Pro 0.080 | Margin at Max 0.070 |
|---|---|---:|---:|---:|
| Portal chat (1 request) | 24,000 | 0.0008 DT | **99.0%** | 98.9% |
| Claude Code, light (3 requests) | 72,000 | 0.0024 DT | **97.0%** | 96.6% |
| Claude Desktop, heavy (8 requests) | 192,000 | 0.0064 DT | **92.0%** | 90.9% |
| Agent marathon (20 rounds) | 479,000 | 0.0160 DT | **80.0%** | 77.2% |
| Worst case (20 × p99) | 3,600,000 | 0.1200 DT | **−50%** | **−71%** |

The realistic top end (marathon) still makes 80% on Pro. The worst case is a theoretical ceiling (every prompt at p99 with 20 round trips) — it is real and it is the one row that can lose money. It is **the reason the prompt wall exists to cap the count and the token ceiling sits behind it**.

**A prompt is one human message.** Tool calls, retries and replayed conversations cost 0 (`0061` header, `PROMPT-PLANS-DESIGN.md` §2.3).

---

## 4. The answer: how many customers to cover the 200 DT

```
break-even customers = 200 ÷ price
```

| Price point | Customers to break even | With 10 customers | With 25 | With 50 |
|---|---:|---:|---:|---:|
| **40 DT — today's Pro** | **5.0** | 200 DT | 800 DT | 1,800 DT |
| 50 DT | 4.0 | 300 DT | 1,050 DT | 2,300 DT |
| **70 DT — today's Max** | **2.9** | 500 DT | 1,550 DT | 3,300 DT |
| 89 DT | 2.2 | 690 DT | 2,025 DT | 4,250 DT |
| 120 DT | 1.7 | 1,000 DT | 2,800 DT | 5,800 DT |

**Read it this way:** at today's prices, **Pro needs 5 paying customers to carry the whole monthly bill. Max needs 3.** Beyond that, every dinar is profit.

A 50/50 blend at 25 customers: revenue 1,390 DT, profit **1,190 DT** after the 200 DT. At 50 customers: 2,750 DT revenue, **2,550 DT profit**.

---

## 5. Should the price go up? — a recommendation

**The fixed bill argues for patience, not for a price rise.** Here is why, in order of weight:

1. **The block is not the constraint.** At a blended 30% utilisation, one 6B block carries **~392 Pro or ~196 Max customers** before you buy a second block. You are at 5-customer break-even, not 200. Raising the price to protect a block you will not fill this quarter protects nothing.
2. **The value gap is large and in your favour.** A Pro customer at 500 prompts pays 0.080 DT a prompt, against an internal cost of 0.0008–0.0064 DT on a realistic profile — a **12× to 100× gap**. The product is already priced with massive room; the missing number is customers, not dinars per customer.
3. **Price cuts revenue, not cost.** As `PRICING-200DT-6B-REBUILD.md` §5 says: raising a price "costs nothing and buys nothing, because nobody is comparing you to yourself". A Tunisian developer compares 40 DT to a $20 ChatGPT plan, not to your margin.

**So the recommendation is: keep 40 / 70, and raise the ceiling only where the worst case bites.**

| Move | Effect | Verdict |
|---|---|---|
| Pro 40 → 50 DT | break-even 5 → 4 customers; +25% revenue at every N; still 0.10 DT/prompt, still well under competitor | **Optional, low risk** |
| Add a token per-prompt ceiling | kills the −50% worst-case row without touching the price | **Do this first** |
| Raise both tiers to 90+ | break-even 2.2 customers — but you have ~0 customers and the whole developer segment is price-sensitive | **Not yet** |

**The one thing that must be fixed regardless of price: the worst-case row.** A prompt at the marathon profile costs 0.016 DT against 0.080 DT — fine. A prompt at 0.12 DT costs more than you charge. The guard that protects the 80% margin is a **per-prompt unit ceiling**, not a higher sticker price. See §3 of `PROMPT-PLANS-DESIGN-2026-12-08.md`: the design already says a flat prompt allowance "can be sold on your cost basis" precisely *because* the counter collapses retries to zero; the ceiling is the backstop.

---

## 6. The block cap — the one number that can surprise you

Your cost is `200 DT × ceil(total_sold_units ÷ 6B)`.

| Burn profile | Pro customers per 6B block | Max customers per 6B block |
|---|---:|---:|
| Portal chat, 100% of allowance | 500 | 250 |
| Light, 100% | 167 | 83 |
| **Blended mix, 100%** | **118** | **59** |
| Blended mix, 30% utilisation | **392** | **196** |
| Marathon, 100% | 25 | 13 |

**At 30% real burn** (people buy allowances, they do not burn them — `PRICING-200DT-6B-REBUILD.md` §6): one block carries ~392 Pro or ~196 Max. You will not touch that this quarter. If you ever sell ~60 Max accounts at full burn, buy a second block before announcing the 61st.

---

## 7. What this says to do, in order

1. **Do not raise the price to "cover the bill".** Five Pro customers already cover it. The bill is not the problem.
2. **Add the per-prompt unit ceiling** to close the −50% worst-case hole. One migration; no price change; protects the 80% realistic margin.
3. **Sell to 5 customers.** That is the whole break-even. Everything after that is profit.
4. **Get the upstream invoice in writing** before quoting any margin publicly (`Cost-Basis.md` §1). Every figure in this study is a scenario until that line exists.
5. Only if demand proves inelastic, revisit **Pro 40 → 50 DT** (break-even 4 customers, +25% revenue).

---

## 8. Limits of this study

- **The cost basis is unproven.** 200 DT / 6B is the founder-stated basis; the repo holds 0.20 DT/1M as the pessimistic one. At 200 DT / 1B, the margins above fall to ~33%.
- **No customer count is read here** — the board is empty and no production MRR file was opened, so "N customers" is arithmetic, not a forecast.
- **Per-prompt profiles are from 8 Dec 2026 production data** (`PROMPT-PLANS-DESIGN.md` §2.1); they are measured, not projected.
- **No payment fees are included** — the card rail was deleted (`0072_drop_dodo_rail.sql`); sales are WhatsApp-activated by hand, so there is no processor fee to subtract. If a card rail returns, subtract its fee from every margin.
