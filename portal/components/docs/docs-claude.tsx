import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { Check } from "lucide-react";

import { CodeBlock } from "@/components/docs/code-block";
import { ClaudeLogo } from "@/components/docs/vendor-logos";
import { Section } from "@/components/docs/docs-section";
import { StepLabel } from "@/components/docs/docs-codex";
import { CLAUDE_ENV, CLAUDE_SETTINGS } from "@/components/docs/docs-data";

/**
 * Claude Code — Anthropic-format wiring: base URL + token from the
 * environment, model pinned per plan tier.
 */
export function ClaudeCodeSection() {
  const t = useT();
  return (
    <Section
      id="claude-code"
      title={t("docs.claude.title")}
      body={t("docs.claude.body")}
    >
      <div className="flex min-w-0 items-center gap-4 rounded-xl bg-mkt-surface px-4 py-3">
        <ClaudeLogo />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">Claude Code</span>
          <span className="mt-0.5 block text-[13px] break-words text-muted-foreground">
            {t("docs.claude.verified")}
          </span>
        </span>
      </div>

      <div className="min-w-0">
        <StepLabel n={1} text={t("docs.claude.step1")} />
        <CodeBlock language="bash" filename="env.sh" code={CLAUDE_ENV} />
        <p className="mt-2 max-w-[68ch] text-[0.9375rem] leading-relaxed text-foreground/70">
          {rich(t("docs.claude.tiers"), {
            fast: <code className="font-mono">fast</code>,
            smart: <code className="font-mono">smart</code>,
            frontier: <code className="font-mono">frontier</code>,
            fable: <code className="font-mono">fable</code>,
          })}
        </p>
      </div>

      <div className="min-w-0">
        <StepLabel n={2} text={t("docs.claude.step2")} />
        <CodeBlock language="json" filename="~/.claude/settings.json" code={CLAUDE_SETTINGS} />
        <p className="mt-2 flex max-w-[68ch] items-start gap-2 text-[0.9375rem] leading-relaxed text-foreground/70" role="note">
          <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {rich(t("docs.claude.credential"), {
              env: <code className="font-mono">ANTHROPIC_AUTH_TOKEN</code>,
            })}
          </span>
        </p>
      </div>
    </Section>
  );
}
