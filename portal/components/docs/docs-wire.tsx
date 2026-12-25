import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CodeBlock } from "@/components/docs/code-block";
import { AnthropicLogo, OpenAILogo } from "@/components/docs/vendor-logos";
import { Section } from "@/components/docs/docs-section";
import {
  anthropicSnippet,
  curlSnippet,
  pythonSnippet,
  typescriptSnippet,
} from "@/components/docs/docs-data";

/**
 * Wire-format sections. OpenAI chat/completions is the primary shape
 * (metering, retries, and budgets are proven on it); Anthropic /v1/messages is
 * fully supported including tool calling and SSE.
 *
 * LAYOUT. The compatibility statement used to be a second border+card sitting
 * directly under the section's own card, i.e. a card inside a card by any
 * reading. It is now the row it always was: the vendor mark, the claim, and the
 * descriptor on one line, separated from the snippet by the same hairline the
 * rest of the page uses.
 */
export function OpenAISection({ model, base }: { model: string; base: string }) {
  const t = useT();
  return (
    <Section
      id="openai"
      title={t("docs.wire.openaiTitle")}
      body={
        rich(t("docs.wire.openaiBody"), {
          key: <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[13px]">zn-…</code>,
        })
      }
    >
      <CompatRow
        mark={<OpenAILogo />}
        name="OpenAI SDK"
        note={t("docs.wire.openaiNote")}
      />
      <Tabs defaultValue="python">
        <TabsList aria-label={t("docs.wire.openaiLanguage")}>
          <TabsTrigger value="python">Python</TabsTrigger>
          <TabsTrigger value="ts">TypeScript</TabsTrigger>
          <TabsTrigger value="curl">cURL</TabsTrigger>
        </TabsList>
        <TabsContent value="python">
          <CodeBlock language="python" filename="openai.py" code={pythonSnippet(base, model)} />
        </TabsContent>
        <TabsContent value="ts">
          <CodeBlock language="typescript" filename="openai.ts" code={typescriptSnippet(base, model)} />
        </TabsContent>
        <TabsContent value="curl">
          <CodeBlock language="bash" filename="chat.sh" code={curlSnippet(base, model)} />
        </TabsContent>
      </Tabs>
      <EndpointsTable
        rows={[
          ["POST /v1/chat/completions", t("docs.wire.chatRow")],
          ["GET /v1/models", t("docs.wire.modelsRow")],
          ["POST /v1/responses", t("docs.wire.responsesRow")],
        ]}
      />
    </Section>
  );
}

export function AnthropicSection({ model, base }: { model: string; base: string }) {
  const t = useT();
  return (
    <Section
      id="anthropic"
      title={t("docs.wire.anthropicTitle")}
      body={
        rich(t("docs.wire.anthropicBody"), {
          path: <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[13px]">/v1/messages</code>,
        })
      }
    >
      <CompatRow
        mark={<AnthropicLogo />}
        name="Anthropic SDK"
        note={t("docs.wire.anthropicNote")}
      />
      <CodeBlock language="typescript" filename="anthropic.ts" code={anthropicSnippet(base, model)} />
      <EndpointsTable
        rows={[
          ["POST /v1/messages", t("docs.wire.messagesRow")],
          ["max_tokens ≥ 1024", t("docs.wire.maxTokensRow")],
        ]}
      />
    </Section>
  );
}

/**
 * The compatibility row.
 *
 * It keeps the vendor mark at a fixed tile size — the marks are official
 * artwork at wildly different aspect ratios, and letting each one size itself
 * made the two rows disagree by 20px — but drops the container: a hairline
 * above and below groups it with the snippet it introduces.
 */
function CompatRow({ mark, name, note }: { mark: React.ReactNode; name: string; note: string }) {
  const t = useT();
  return (
    <div className="flex min-w-0 items-center gap-4 rounded-xl bg-mkt-surface px-4 py-3">
      {mark}
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{t("docs.wire.compatible", { name })}</span>
        <span className="mt-0.5 block text-[0.9375rem] leading-relaxed text-foreground/75">
          {note}
        </span>
      </span>
    </div>
  );
}

/**
 * Endpoints — two columns, no cell borders.
 *
 * The old version boxed this in a rounded border and ruled every row, giving a
 * two-row table the same visual weight as the eight-row plan table further
 * down the page. Method and path are one column because they are read as one
 * token; the description is the only thing that wraps.
 */
function EndpointsTable({ rows }: { rows: [string, string][] }) {
  const t = useT();
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full min-w-[32rem] border-collapse text-left text-sm">
      <caption className="sr-only">{t("docs.wire.endpointCaption")}</caption>
      <tbody>
        {rows.map(([endpoint, meaning]) => (
          <tr key={endpoint} className="">
            <th scope="row" className="w-0 py-2.5 pr-6 align-top whitespace-nowrap">
              <code className="font-mono text-[13px] text-foreground">{endpoint}</code>
            </th>
            <td className="py-2.5 align-top text-[0.9375rem] leading-relaxed text-foreground/75">
              {meaning}
            </td>
          </tr>
        ))}
      </tbody>
      </table>
    </div>
  );
}
