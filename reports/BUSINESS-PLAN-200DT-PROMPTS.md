# Zaino AI — the business plan on a 200 DT / 6B block

**For:** Louay Rjili (CEO & CTO) · **By:** Brain (strategy) · **Date:** 2026-12-22
**Premise (yours, stated):** you pay **200 DT for 6B weighted tokens per month**. Tokens are **effectively unlimited** — what a customer is sold is a **number of prompts (human messages)**. So the token pool is a *ceiling*, not the wall; the **prompt allowance is the product** and the **6B block is your capacity**.

Everything below is derived from files read this session: `portal/lib/entitlements/quota.ts`, `allowed-models.ts`, `portal/lib/pricing/facts.ts`, migration `0061`, `Zaino-Drive/05-MARKETING/strategy/PRICING-200DT-6B-REBUILD.md` and `PRICING-MAX-BLOCK-REVENUE.md`, `Zaino-Drive/04-PRODUCT/PROMPT-PLANS-DESIGN-2026-12-08.md`.

---

## 1. The one fact that decides the whole plan

```
200 DT / month  =  6,000M weighted units  =  0.0333 DT per 1M weighted units
```

**Fixed cost, not metered.** It is charged whether you serve 1 customer or 200. Below 6B units of usage, **the marginal cost of another customer is zero**. Every dinar of revenue above 200 DT is profit.

> ⚠ **This is a scenario, not a measurement.** `Cost-Basis.md` says no upstream invoice exists and four margins circulate. `PRICING-200DT-6B-REBUILD.md` §9: the same "200 DT" reads three ways — a wholesale block (margins real), a throttled allowance, or a monthly floor with metering on top (dangerous). **The whole plan is conditional on the contract saying "6B included". Say that in writing before quoting a margin publicly.**

---

## 2. What you sell today (the ladder)

| Plan | Price | Prompts/mo | Models | Keys | Token ceiling* |
|---|---:|---:|---|---:|---:|
| Free | 0 | 30 messages/day | Fast, Smart | 0 | 3M |
| Trial | 0 | 50 (3 days) | all four | 5 | 30M |
| **Zaino Pro** | **40 DT** | **500** | Fast, Smart, Frontier | 5 | 180M |
| **Zaino Max** | **70 DT** | **1,000** | +Fable (all four) | 10 | 360M |
| **Enterprise** | quoted | contract | all four | 100 | — |

\* the token column no longer gates anything (`allowed-models.ts:13`); it survives as a catastrophe backstop only.

**Price per prompt:** Pro 0.080 DT · Max 0.070 DT (Max 12.5% cheaper + Fable = the intended ladder step, asserted by `0061`'s guard).

**The meter that stops a customer:** one human message = one prompt. Tool calls, retries, replayed conversations = 0 prompts (`0061` header; `PROMPT-COUNTING-VERIFIED-2026-12-08.md`).

---

## 3. What one customer actually costs (the prompt is the cost driver)

Measured production profiles (`PROMPT-PLANS-DESIGN-2026-12-08.md` §2) re-priced at 0.0333 DT/1M:

| Client profile | Units / prompt | Cost / prompt | Pro margin (0.080) | Max margin (0.070) |
|---|---:|---:|---:|---:|
| Portal chat (1 req) | 24,000 | 0.0008 DT | 99.0% | 98.9% |
| Claude Code, light | 72,000 | 0.0024 DT | 97.0% | 96.6% |
| Claude Desktop, heavy | 192,000 | 0.0064 DT | 92.0% | 90.9% |
| Agent marathon | 479,000 | 0.0160 DT | **80.0%** | 77.2% |
| **Worst case (20×p99)** | 3,600,000 | 0.1200 DT | **−50%** | **−71%** |

**The realistic top end (marathon) still makes 80%.** The worst case is a theoretical ceiling — and it is the one row that can lose money. **That, not the price, is what needs fixing** (§7).

---

## 4. PART A — THE INDIVIDUAL (developer)

### 4.1 Break-even on the 200 DT

`break-even = 200 ÷ price`

| Price | Customers to cover 200 DT | Profit @10 | @25 | @50 |
|---|---:|---:|---:|---:|
| **40 DT (Pro today)** | **5.0** | 200 DT | 800 DT | 1,800 DT |
| 50 DT | 4.0 | 300 | 1,050 | 2,300 |
| **70 DT (Max today)** | **2.9** | 500 | 1,550 | 3,300 |
| 89 DT | 2.2 | 690 | 2,025 | 4,250 |
| 120 DT | 1.7 | 1,000 | 2,800 | 5,800 |

**Five Pro customers, or three Max, carry the entire monthly bill.** A 50/50 mix at 25 customers = 1,390 DT revenue → **1,190 DT profit**. At 50 = 2,750 → **2,550 DT profit**.

### 4.2 How the 6B block holds individuals

^burn = share of the allowance the customer actually uses. `customers that fit = 6B ÷ (prompts × units/prompt)`.

| Burn profile | Pro: customers per 6B block | Max: customers per 6B block |
|---|---:|---:|
| Portal chat, 100% | 500 | 250 |
| Light, 100% | 167 | 83 |
| Blended, 100% | **118** | **59** |
| Blended, 30% (realistic) | **392** | **196** |
| Marathon, 100% | 25 | 13 |

**At 30% real burn a single 6B block holds ~392 Pro or ~196 Max — far above anything you will sell this quarter.** The constraint today is the 5-customer break-even, not the block.

### 4.3 Revenue the block produces (100% burn, blended)

| Tier | Customers per block | Revenue @ price | After the 200 DT |
|---|---:|---:|---:|
| All Pro | 118 | 4,708 DT | **4,508 DT** |
| All Max | 59 | 4,120 DT | **3,920 DT** |

### 4.4 The individual verdict

- **Do not raise the price to "cover the bill".** Five Pro customers already cover it; the bill is not the problem — customers are.
- **The value gap is 12×–100×** at today's 40 DT (real cost 0.0008–0.0064 per prompt against 0.080 sold).
- **You are already ~10× cheaper than the local competitor** per 1M blended (Pro 0.78 DT vs Promptix 7.74 DT) — the individual is *price-inelastic to you*, not to the market.
- Only if demand proves inelastic: **Pro 40 → 50 DT** (break-even 4, +25% revenue) — optional, low risk.

---

## 5. PART B — THE COMPANY (team / enterprise)

**The gap in the ladder:** `0061` ships `pro`, `max`, `enterprise`, and **enterprise carries no price and no published allowance** (`facts.ts prompts: null`, "Custom"). So a company is always a negotiated deal — and the company business plan is the one that can scale past the individual ceiling.

### 5.1 What a company is, in this product

- **No seats** — `0044_remove_seats.sql` deleted per-seat pricing (the product cannot deliver a second member; `organization_members` has one writer). A company = **one account, many API keys** (`max_keys` 100 on Enterprise).
- **A company buys a larger prompt pool**, not more people.
- **The meter is the same** — one prompt is one human message, whatever the client.

### 5.2 What a company burns

A company developer skews to Claude Code (`light` 72k → `heavy` 192k per prompt), not portal chat.

| Team size | Prompts/mo (500/dev) | Blended units (full burn) | 6B blocks |
|---|---:|---:|---:|
| 3 devs | 1,500 | 153M | 0.03 |
| 5 devs | 2,500 | 255M | 0.04 |
| 10 devs | 5,000 | 510M | 0.09 |
| 25 devs | 12,500 | 1,274M | 0.21 |
| 50 devs | 25,000 | 2,549M | 0.42 |

**Even a 50-developer company at full burn uses under half of ONE 6B block.** The block is not a constraint for companies either — until you have dozens of them.

### 5.3 A proposed company ladder (below Max's 0.070 DT/prompt — monotonic)

| Company plan | Price | Prompts | DT / prompt | Marathon-burn margin |
|---|---:|---:|---:|---:|
| **Company 3** | 180 DT | 3,000 | 0.0600 | 73.3% |
| **Company 10** | 550 DT | 10,000 | 0.0550 | 70.9% |
| **Company 25** | 1,250 DT | 25,000 | 0.0500 | 68.0% |

*(price ÷ prompt strictly below Max's 0.070, so the upgrade ladder stays monotonic; margins are at the marathon profile — a company that burns every prompt.)*

### 5.4 The company economics

| | Revenue | Marathon-burn cost | Margin | Customers to cover 200 DT |
|---|---:|---:|---:|---:|
| Company 3 (180 DT) | 180 | 48 | 73% | **1.1** |
| Company 10 (550 DT) | 550 | 160 | 71% | **0.4** |
| Company 25 (1,250 DT) | 1,250 | 400 | 68% | **0.16** |

**One Company-10 account covers the whole bill and leaves ~350 DT profit the same month.** One Company-25 covers it five times over. **The company tier, not the individual, is what scales this business** — a few companies beat fifty developers (the same conclusion `Pricing-Ladder.md` §4.3 reached earlier: "twelve companies beat fifty developers").

### 5.5 Revenue per block, by tier (100% marathon burn)

| Tier | Customers that fit a 6B block | Revenue/block | After the 200 DT |
|---|---:|---:|---:|
| Pro | 118 | 4,708 DT | 4,508 DT |
| Max | 59 | 4,120 DT | 3,920 DT |
| Company 3 | 20 | 3,531 DT | 3,331 DT |
| Company 10 | 6 | 3,237 DT | 3,037 DT |
| Company 25 | 2.4 | 2,943 DT | 2,743 DT |

**Revenue per block is ~3,000–4,700 DT across every tier.** The ladder is deliberately uniform in value — you no longer care *which* tier sells, only how much of the block does. Pro edges the others slightly because it carries the least rounding loss; the big company plans earn a bit less per block but need *fewer* sales to cover the 200.

---

## 6. PART C — the company's own P&L on this bill

### 6.1 Profit = (customers × price) − 200

| Customers | All Pro (40) | All Max (70) | 50/50 mix |
|---:|---:|---:|---:|
| 1 | −160 | −130 | −115 |
| 3 | −80 | +10 | −15 |
| 5 | 0 | +150 | +90 |
| 8 | 120 | 360 | 240 |
| 10 | 200 | 500 | 350 |
| 15 | 400 | 850 | 640 |
| 25 | 800 | 1,550 | 1,190 |
| 50 | 1,800 | 3,300 | 2,550 |

**One number:** the business is profitable from **the 6th Pro customer or the 3rd Max customer** (after the 200 DT).

### 6.2 The realistic first-cohort case

At 25 accounts — a realistic first cohort mixing the ladder — the block maths hold at *any* burn level (25 accounts never exhaust 6B). Mix: 12 Pro + 8 Max + 5 Company-3:

| | Revenue | After the 200 DT | Margin |
|---|---:|---:|---:|
| 25 accounts (12 Pro, 8 Max, 5 Co-3) | 480 + 560 + 900 = **1,940 DT** | **1,740 DT** | **90%** |

**Because the block is fixed at 200 DT, the margin does not depend on burn until you pass 6B.** For the first ~100–400 customers your cost is constant and almost every dinar of revenue is profit.

### 6.3 When you buy a second block

Cost = `200 DT × ceil(total_sold_units ÷ 6B)`.

- At **30% real burn**: one block carries ~392 Pro / ~196 Max → you will not touch this this year.
- At **100% burn**: ~118 Pro / ~59 Max per block. If you ever sell ~60 Max accounts at full burn, **buy the second block before announcing #61**.
- **The rule:** buy the next 200 DT block when `total_sold_units` approaches 6B, not when revenue is high.

---

## 7. The one fix this model demands: the worst-case ceiling

A prompt at the **worst-case profile** (20 rounds × p99) costs **0.12 DT** against 0.080 DT sold — a **−50% margin** row that exists today because there is **no per-prompt unit cap** (`PROMPT-PLANS-DESIGN` §2.2: "there is no per-prompt ceiling").

**Fix: add a per-prompt unit ceiling** (cap weighted units per prompt, e.g. at 3M) so one marathon prompt cannot cost 0.12 DT. This protects the 80% realistic margin **without touching the price** — a small migration, not a reprice.

Secondary (optional): **Pro 40 → 50 DT** raises revenue 25% at every customer count and makes break-even 4 customers — low risk, do only if demand proves inelastic.

---

## 8. What to tell the buyer (per segment)

**The individual (developer):**
> *"Five hundred human messages for 40 DT. Tool calls and retries don't count. Pay in dinars, invoice included."*

**The company:**
> *"One account, a hundred keys, ten thousand messages a month for 550 DT, on one invoice. Spend is visible, the limit is daily and it resets — not an opaque weekly cap."*

**What not to say:** "unlimited". The product meters by design; `allowed-models.ts` treats a missing ceiling as the most expensive possible failure. The offer is a **bounded** grant.

---

## 9. Decisions needed from Louay

1. **Confirm the block** — get the upstream sentence that says "6B included in the 200 DT". Every margin here depends on it.
2. **Company tier** — approve the Company 3 / 10 / 25 ladder (or the negotiated Enterprise quote path), which is the only path past the individual ceiling.
3. **The per-prompt ceiling migration** — approve, so the −50% worst case closes.

---

## 10. Limits of this study

- **Cost basis unproven** (see §1). At 200 DT/1B instead of 6B, margins fall to ~33%.
- **No customer count is read here** — the board is empty and no production MRR file was opened; "N customers" is arithmetic, not a forecast.
- **Per-prompt profiles are measured 2026-12-08 production data**, not projected.
- **No payment fees** — the card rail was deleted (`0072_drop_dodo_rail.sql`); sales are WhatsApp-activated by hand.
