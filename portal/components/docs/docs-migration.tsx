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
  return (
    <Section
      id="migration"
      title="Moving off the old host"
      body="The public API base is api.zaino-ai.com. A client still pointed at the retired api.zaino.soon.it host gets a DNS or TLS error that reads like an outage, not an address change. Below is the exact command for each shell; your keys, aliases and rates are unchanged."
    >
      <p className="text-sm leading-relaxed text-muted-foreground">
        Each command below swaps the base URL for one shell. If you set the
        key in a config file instead of an environment variable — an SDK
        initialiser, a{" "}
        <code className="rounded bg-muted px-1">.env</code>, a{" "}
        <code className="rounded bg-muted px-1">docker-compose.yml</code> — do
        the same substitution in that file, then restart the client.
      </p>

      <StepLabel n={1} text="bash · zsh · sh — the current terminal" />
      <CodeBlock
        language="bash"
        code={`export OPENAI_BASE_URL="${PUBLIC_BASE_URL}"
export ANTHROPIC_BASE_URL="${PUBLIC_ORIGIN}"`}
      />

      <StepLabel n={2} text="…and persist it across logins" />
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

      <StepLabel n={4} text="PowerShell (Windows)" />
      <CodeBlock
        language="powershell"
        code={`$env:OPENAI_BASE_URL    = "${PUBLIC_BASE_URL}"
$env:ANTHROPIC_BASE_URL = "${PUBLIC_ORIGIN}"

# Persist for the current user
[Environment]::SetEnvironmentVariable("OPENAI_BASE_URL", "${PUBLIC_BASE_URL}", "User")
[Environment]::SetEnvironmentVariable("ANTHROPIC_BASE_URL", "${PUBLIC_ORIGIN}", "User")`}
      />

      <StepLabel n={5} text="cmd.exe (legacy Windows)" />
      <CodeBlock
        language="batch"
        code={`set OPENAI_BASE_URL=${PUBLIC_BASE_URL}
set ANTHROPIC_BASE_URL=${PUBLIC_ORIGIN}
setx OPENAI_BASE_URL "${PUBLIC_BASE_URL}"
setx ANTHROPIC_BASE_URL "${PUBLIC_ORIGIN}"`}
      />

      <StepLabel n={6} text="Claude Code — reads ANTHROPIC_BASE_URL" />
      <CodeBlock
        language="bash"
        filename="~/.claude/settings.json"
        code={`{
  "env": { "ANTHROPIC_BASE_URL": "${PUBLIC_ORIGIN}" }
}`}
      />

      <StepLabel n={7} text="Codex — reads its own TOML" />
      <CodeBlock
        language="toml"
        filename="~/.codex/config.toml"
        code={`base_url = "${PUBLIC_BASE_URL}"`}
      />

      <p className="text-sm leading-relaxed text-muted-foreground">
        Then prove it with one call — a <code>200</code> means the host and
        key are both right; a <code>401</code> means the host is right and
        the key needs re-checking:
      </p>
      <CodeBlock
        language="bash"
        code={`curl -sS ${PUBLIC_BASE_URL}/models \\
  -H "Authorization: Bearer $ZAINO_API_KEY"`}
      />
    </Section>
  );
}
