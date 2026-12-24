import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { compact } from "@/lib/dashboard/format";
import { quotaPercent, quotaTone } from "@/lib/dashboard/quota-tone";

/**
 * The quota meter and the exhausted banner.
 *
 * PROMPTS ARE THE ONLY QUOTA (0061). A plan sells a number of human
 * messages, and that count is the one thing that withdraws access. The
 * token pool and the Tunis-day cap this component used to draw are retired:
 * they no longer stop anybody, so a bar labelled "tokens, 40% used" with an
 * "Out of tokens" state would describe a limit the customer cannot reach —
 * the most confusing thing a quota display can do.
 *
 * Tokens are still SHOWN, as the usage figure a developer checks to see what
 * their month is costing. Labeled as spend, never as a remaining allowance.
 *
 * Tones come from `lib/dashboard/quota-tone.ts`, the same module the status
 * strip reads, so the colour of this bar and the sentence at the top of the
 * page cannot drift apart.
 */

/** Raw-token formatter: 50000000 → "50M", 1500 → "1.5k". */
export function tokensCompact(value: number): string {
  return compact(value);
}

/** Prompt formatter: 1000 → "1,000" (prompts are small, never abbreviated). */
export function promptsFormat(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

/**
 * QuotaPoolMeter — ONE bar for the plan's monthly prompt allowance.
 *
 * `promptLimit === null` means this row has no prompt wall (a pinned
 * pre-0061 subscription, or a tier sold without a prompt count) and the bar
 * is not drawn — the customer sees their usage and is told it is unlimited
 * rather than being given a denominator we invented.
 *
 * The token figures in the props are deliberately still accepted but no
 * longer drive the bar: they are what the plan's pool was worth and what has
 * been spent, shown as a line of text beneath.
 */
export function QuotaPoolMeter({
  promptLimit,
  promptsUsed,
  poolTokens,
  poolUsedTokens,
  kind,
  className,
}: {
  /** Paid prompts meter the API only; a trial's are shared with chat. */
  kind?: 'paid' | 'trial' | 'free' | 'cut';
  /** The plan's monthly prompt allowance. Null = no prompt wall. */
  promptLimit: number | null | undefined;
  /** Prompts used this period, counted DISTINCT on prompt id. */
  promptsUsed: number | null | undefined;
  /** The plan's token pool, for the spend line. Reporting only. */
  poolTokens: number | null | undefined;
  poolUsedTokens: number;
  className?: string;
}) {
  const unlimited =
    typeof promptLimit !== 'number' || !Number.isFinite(promptLimit) || promptLimit <= 0;
  const used = Math.max(0, promptsUsed ?? 0);
  const limit = unlimited ? 0 : promptLimit;
  // Tone comes from the shared module, so this bar and the status strip at
  // the top of the page cannot disagree about what "almost out" means.
  const state = quotaTone(used, promptLimit);
  const percent = quotaPercent(used, promptLimit);
  const exhausted = state === 'blocked';
  const remaining = unlimited ? 0 : Math.max(0, limit - used);
  const tokensSpent = Math.max(0, poolUsedTokens ?? 0);

  // Tone picks the indicator fill only — the track stays `bg-muted` so a
  // healthy bar is not painted with a different neutral from every other
  // progress in the product.
  const tone =
    state === 'blocked' || state === 'warning'
      ? '[&_[data-slot=progress-indicator]]:bg-destructive'
      : state === 'watching'
        ? '[&_[data-slot=progress-indicator]]:bg-warning'
        : '[&_[data-slot=progress-indicator]]:bg-primary';

  return (
    <div className={cn("grid gap-2", className)}>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 font-medium">
          {kind === 'paid' ? 'API prompts' : kind === 'trial' ? 'Trial prompts' : 'Prompts'}
          {exhausted ? (
            <span className="inline-flex items-center rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
              Out of prompts
            </span>
          ) : null}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {unlimited ? (
            <>{promptsFormat(used)} used · no limit</>
          ) : (
            <>{promptsFormat(remaining)} of {promptsFormat(limit)} left</>
          )}
        </span>
      </div>
      {unlimited ? null : (
        <Progress
          value={exhausted ? 100 : percent}
          aria-label={`Monthly prompts: ${exhausted ? 100 : percent}% of ${limit} used${exhausted ? ' (allowance spent)' : ''}`}
          size="lg"
          className={cn("w-full", tone)}
        />
      )}
      {/* One line for what else a developer needs to know: tokens are spend,
          not a limit, and every route draws this same bar. */}
      <p className="text-xs leading-relaxed text-muted-foreground tabular-nums">
        {kind === 'paid'
          ? 'Chat is unlimited. Only API calls (Claude Code, Desktop, SDKs) count here.'
          : 'Chat, API and Claude Desktop all count here.'}
        {typeof poolTokens === 'number' && poolTokens > 0
          ? ` ${tokensCompact(tokensSpent)} of ${tokensCompact(poolTokens)} tokens used; going over does not block you.`
          : ` ${tokensCompact(tokensSpent)} tokens used.`}
      </p>
    </div>
  );
}

/** The free tier's one limit: chat messages per day. */
export function FreeChatMeter({ used, limit }: { used: number; limit: number }) {
  const spent = Math.min(Math.max(0, used), limit);
  const percent = limit > 0 ? Math.round((spent / limit) * 100) : 0;
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">Chat messages today</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {promptsFormat(limit - spent)} of {promptsFormat(limit)} left
        </span>
      </div>
      <Progress
        value={percent}
        size="lg"
        aria-label={`Daily messages: ${spent} of ${limit} used`}
        className="w-full"
      />
      <p className="text-xs text-muted-foreground">
        Fast and Smart. Resets at midnight, Tunis time. No API keys on the free plan.
      </p>
    </div>
  );
}

/**
 * Exhausted-quota banner — `Out of prompts for this period — resets <end>`.
 *
 * A plan-level banner, and it fires on ONE condition now: the monthly prompt
 * allowance is spent. It used to fire on the token pool, which no longer
 * withdraws access — a banner there would tell a customer they are blocked
 * while the gateway happily answers them.
 *
 * Driven by the same numbers the wall reads (`promptsUsed`/`promptLimit`)
 * so the sentence and the 403 cannot disagree.
 */
export function QuotaExhaustedBanner({
  promptLimit,
  promptsUsed,
  resetDate,
  kind,
  className,
}: {
  kind?: 'paid' | 'trial' | 'free' | 'cut';
  promptLimit?: number | null;
  promptsUsed?: number | null;
  resetDate?: string | null;
  className?: string;
}) {
  if (typeof promptLimit !== 'number' || !Number.isFinite(promptLimit) || promptLimit <= 0) {
    return null;
  }
  if ((promptsUsed ?? 0) < promptLimit) return null;
  // Budgets are monthly, so the reset is the period end — never a midnight.
  // Saying "tomorrow" sends the customer to bed for nothing.
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm',
        className,
      )}
    >
      <span className="font-medium">
        {kind === 'paid' ? 'Out of API prompts. Chat stays unlimited' : 'Out of prompts for this period'}
      </span>
      <span className="text-muted-foreground">
        {resetDate
          ? `— resets ${new Date(resetDate).toLocaleDateString('en-US', {
              month: 'long',
              day: 'numeric',
              timeZone: 'UTC',
            })}. Upgrade for more or wait for renewal.`
          : '— upgrade for more or wait for renewal.'}
      </span>
      <span className="inline-flex items-center rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
        {promptsFormat(promptLimit)} prompts used
      </span>
    </div>
  );
}
