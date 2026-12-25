import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { Section } from "@/components/docs/docs-section";
import { CodeBlock } from "@/components/docs/code-block";
import { StepLabel } from "@/components/docs/docs-codex";
import { PUBLIC_BASE_URL, PUBLIC_ORIGIN } from "@/components/docs/docs-data";

/**
 * Migration — moving a client off the retired `api.zaino.soon.it` host.
 *
 * A client still pointed at the old `.soon.it` address gets no error that names
 * the problem — a DNS failure or a TLS name mismatch that reads like an outage.
 * So the page carries the exact, copy-pasteable command for every shell a
 * customer might have open, keyed by the variable that shell exports.
 *
 * THE TWO ORIGINS, DERIVED. `PUBLIC_BASE_URL` carries `/v1` for the OpenAI
 * wire format; `PUBLIC_ORIGIN` is the same host without it, for the Anthropic
 * one (its SDK appends `/v1/messages`). Building every snippet from the two
 * constants means a host change is one edit, not fourteen, and the two values
 * can never disagree — the 404 this page once shipped was exactly that
 * disagreement.
 */
export function MigrationSection() {
  const t = useT();
  return (
    <Section
      id="migration"
      title={t("docs.migration.title")}
      body={t("docs.migration.body")}
    >
      <p className="text-sm leading-relaxed text-muted-foreground">
        {rich(t("docs.migration.intro"), {
          env: <code className="rounded bg-muted px-1">.env</code>,
          compose: <code className="rounded bg-muted px-1">docker-compose.yml</code>,
        })}
      </p>

      <StepLabel n={1} text={t("docs.migration.stepShell")} />
      <CodeBlock
        language="bash"
        code={`export OPENAI_BASE_URL="${PUBLIC_BASE_URL}"
export ANTHROPIC_BASE_URL="${PUBLIC_ORIGIN}"`}
      />

      <StepLabel n={2} text={t("docs.migration.stepPersist")} />
      <CodeBlock
        language="bash"
        code={`# zsh (macOS default) — both files, login and non-login shells
sed -i '' 's#api\\.zaino\\.soon\\.it#api.zaino-ai.com#g' ~/.zshrc ~/.zprofile 2>/dev/null
# bash
sed -i 's#api\\.zaino\\.soon\\.it#api.zaino-ai.com#g' ~/.bashrc ~/.bash_profile 2>/dev/null`}
      />

      <StepLabel n={3} text="fish" />
      <CodeBlock
        language="fish"
        code={`set -Ux OPENAI_BASE_URL "${PUBLIC_BASE_URL}"
set -Ux ANTHROPIC_BASE_URL "${PUBLIC_ORIGIN}"
sed -i 's#api\\.zaino\\.soon\\.it#api.zaino-ai.com#g' ~/.config/fish/config.fish`}
      />

      <StepLabel n={4} text={t("docs.migration.stepPowershell")} />
      <CodeBlock
        language="powershell"
        code={`$env:OPENAI_BASE_URL    = "${PUBLIC_BASE_URL}"
$env:ANTHROPIC_BASE_URL = "${PUBLIC_ORIGIN}"

# Persist for the current user
[Environment]::SetEnvironmentVariable("OPENAI_BASE_URL", "${PUBLIC_BASE_URL}", "User")
[Environment]::SetEnvironmentVariable("ANTHROPIC_BASE_URL", "${PUBLIC_ORIGIN}", "User")`}
      />

      <StepLabel n={5} text={t("docs.migration.stepCmd")} />
      <CodeBlock
        language="batch"
        code={`set OPENAI_BASE_URL=${PUBLIC_BASE_URL}
set ANTHROPIC_BASE_URL=${PUBLIC_ORIGIN}
setx OPENAI_BASE_URL "${PUBLIC_BASE_URL}"
setx ANTHROPIC_BASE_URL "${PUBLIC_ORIGIN}"`}
      />

      <StepLabel n={6} text={t("docs.migration.stepClaude")} />
      <CodeBlock
        language="bash"
        filename="~/.claude/settings.json"
        code={`{
  "env": { "ANTHROPIC_BASE_URL": "${PUBLIC_ORIGIN}" }
}`}
      />

      <StepLabel n={7} text={t("docs.migration.stepCodex")} />
      <CodeBlock
        language="toml"
        filename="~/.codex/config.toml"
        code={`base_url = "${PUBLIC_BASE_URL}"`}
      />

      <p className="text-sm leading-relaxed text-muted-foreground">
        {rich(t("docs.migration.prove"), {
          ok: <code>200</code>,
          unauthorized: <code>401</code>,
        })}
      </p>
      <CodeBlock
        language="bash"
        code={`curl -sS ${PUBLIC_BASE_URL}/models \\
  -H "Authorization: Bearer $ZAINO_API_KEY"`}
      />
    </Section>
  );
}
