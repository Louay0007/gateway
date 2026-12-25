import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { Webhook } from "lucide-react";

import { Section } from "@/components/docs/docs-section";
import { CodeBlock } from "@/components/docs/code-block";

/**
 * API v1 & webhooks — the machine surface beside the model surface.
 *
 * The rest of /docs is about calling models. This section is about the
 * account's own state: how much of the prompt allowance is left, which aliases
 * the key may use, and how to be told when either changes without polling.
 *
 * THE ONE NUMBER WORTH REPEATING. A prompt is one human message, counted once
 * per API call however many tool round trips or retries it takes, and never
 * charged for a failed request. That is the product's whole claim, so the
 * section states it where an integrator will read it.
 */
export function ApiSection() {
  const t = useT();
  // The portal host, not the API host: /api/v1 lives on the portal
  // (zaino-ai.com). api.zaino-ai.com only serves the model surface, by
  // Caddy allowlist, so a curl to api.zaino-ai.com/api/v1 would 404.
  const portal = "https://zaino-ai.com";

  return (
    <Section
      id="api"
      title={t("docs.api.title")}
      body={
        rich(t("docs.api.body"), {
          prefix: <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[13px]">zn-</code>,
        })
      }
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-[0.8125rem] font-medium text-muted-foreground">
            {t("docs.api.readQuota")}
          </h3>
          <CodeBlock
            className="mt-2.5"
            language="bash"
            filename="usage.sh"
            code={`curl ${portal}/api/v1/usage \\
  -H "Authorization: Bearer zn-…"`}
          />
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-foreground/70">
            {rich(t("docs.api.quotaNote"), {
              path: <code className="font-mono text-[13px]">/api/v1/models</code>,
            })}
          </p>
        </div>

        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[0.8125rem] font-medium text-muted-foreground">
            <Webhook className="size-3.5" aria-hidden />
            {t("docs.api.arrives")}
          </h3>
          <table className="mt-1 w-full border-collapse text-left text-sm">
            <caption className="sr-only">{t("docs.api.events")}</caption>
            <tbody>
              {[
                ["quota.threshold", t("docs.api.threshold")],
                ["quota.exhausted", t("docs.api.exhausted")],
                ["period.renewed", t("docs.api.renewed")],
              ].map(([event, meaning]) => (
                <tr key={event}>
                  <th scope="row" className="w-44 py-2.5 align-top">
                    <code className="font-mono text-[13px] font-semibold text-foreground">{event}</code>
                  </th>
                  <td className="py-2.5 align-top text-[0.9375rem] leading-relaxed text-foreground/75">
                    {meaning}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-foreground/70">
            {rich(t("docs.api.delivery"), {
              header: <code className="font-mono text-[13px]">X-Zaino-Signature</code>,
              format: <code className="font-mono text-[13px]">t=…,v1=…</code>,
            })}
          </p>
        </div>
      </div>

      <CodeBlock
        language="javascript"
        filename="verify.js"
        code={`import { createHmac, timingSafeEqual } from "node:crypto";

// header: "t=1700000000,v1=<hex>"; body: the RAW request bytes.
export function verify(secret, header, body) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(\`\${t}.\${body}\`).digest("hex");
  const given = parts.v1 ?? "";
  return given.length === expected.length &&
    timingSafeEqual(Buffer.from(given, "hex"), Buffer.from(expected, "hex"));
}`}
      />
      <p className="text-[0.9375rem] leading-relaxed text-foreground/70">
        {t("docs.api.verify")}
      </p>
    </Section>
  );
}
