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
  // The portal host, not the API host: /api/v1 lives on the portal
  // (zaino-ai.com). api.zaino-ai.com only serves the model surface, by
  // Caddy allowlist, so a curl to api.zaino-ai.com/api/v1 would 404.
  const portal = "https://zaino-ai.com";

  return (
    <Section
      id="api"
      title="Usage, models, and signed webhooks"
      body={
        <>
          The same <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[13px]">zn-</code>{" "}
          key reads the account&apos;s own state over a versioned API. One prompt is one human
          message: tool calls, retries and replayed history count zero, and a failed request is
          never billed. Poll when you need the number; subscribe when you need the event.
        </>
      }
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-[0.8125rem] font-medium text-muted-foreground">
            Read the quota
          </h3>
          <CodeBlock
            className="mt-2.5"
            language="bash"
            filename="usage.sh"
            code={`curl ${portal}/api/v1/usage \\
  -H "Authorization: Bearer zn-…"`}
          />
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-foreground/70">
            Returns the plan, the period, the prompt allowance used and left, and the aliases
            allowed now. <code className="font-mono text-[13px]">/api/v1/models</code> is the same
            wall as a list. 60 requests a minute per key.
          </p>
        </div>

        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[0.8125rem] font-medium text-muted-foreground">
            <Webhook className="size-3.5" aria-hidden />
            What arrives, and how it is signed
          </h3>
          <table className="mt-1 w-full border-collapse text-left text-sm">
            <caption className="sr-only">Webhook events</caption>
            <tbody>
              {[
                ["quota.threshold", "A configured % of the period's prompts is crossed."],
                ["quota.exhausted", "The API prompt allowance is spent."],
                ["period.renewed", "A new subscription period started."],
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
            Every delivery carries <code className="font-mono text-[13px]">X-Zaino-Signature</code>{" "}
            (<code className="font-mono text-[13px]">t=…,v1=…</code>), an event id, and a delivery
            id. Retries back off from one minute to six hours.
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
        Verify against the raw body before parsing it, reject timestamps older than five
        minutes, and dedupe on the event id: a retry after a timeout re-sends the same event.
      </p>
    </Section>
  );
}
