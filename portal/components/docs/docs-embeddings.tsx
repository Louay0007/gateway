import { Section } from "@/components/docs/docs-section";
import { CodeBlock } from "@/components/docs/code-block";
import { EMBED_DIMENSIONS, EMBED_TIERS, PUBLIC_BASE_URL } from "@/components/docs/docs-data";

/**
 * Embeddings & rerank — the retrieval surface.
 *
 * WHY THIS IS ITS OWN SECTION AND NOT A ROW IN THE MODELS TABLE. The models
 * table answers "which chat tier should I call". This answers a different
 * question — "how do I build retrieval" — with a different wire format, its
 * own limits, and its own failure modes. Collapsing the two produced a table
 * whose dimension column was empty for four of six rows.
 *
 * EVERY NUMBER HERE IS A CONTRACT. 384 is published; 512 is the model's trained
 * length; 64 and 50 are server-side caps. A reader who plans chunk sizes from a
 * number this page got wrong has an index that does not work, and no error
 * tells them why. `docs-truth.test.ts` pins each one to its source.
 */
export function EmbeddingsSection({ base = PUBLIC_BASE_URL }: { base?: string }) {
  const embed = EMBED_TIERS.find((t) => t.alias === "embed")!;
  const rerank = EMBED_TIERS.find((t) => t.alias === "rerank")!;

  return (
    <Section
      id="embeddings"
      // `kicker` is required by the Section committed at HEAD (it names the
      // KIND of section, above the heading). Passing it keeps this file
      // buildable against both that component and the in-progress redesign,
      // which drops the prop — a missing required prop is a hard type error
      // in the production build, not a style difference.
      kicker="Retrieval"
      title="Embeddings & rerank"
      body={
        <>
          Turn text into vectors, rescore a shortlist, and build retrieval that
          does not need a second vendor. The endpoints are OpenAI- and
          Cohere-compatible, run on our infrastructure, and bill against the
          same plan pool as chat — an embedding token is worth a thirtieth of a{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[13px]">smart</code>{" "}
          token, so a 50M pool is 1.5 billion embedding tokens.
        </>
      }
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="font-mono text-[0.8125rem] font-medium text-foreground">embed</h3>
          <p className="mt-1.5 max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
            {embed.tagline}
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-muted-foreground">Dimensions</dt>
            <dd className="font-mono tabular-nums">{EMBED_DIMENSIONS}</dd>
            <dt className="text-muted-foreground">Query alias</dt>
            <dd className="font-mono">embed-query</dd>
            <dt className="text-muted-foreground">Per text</dt>
            <dd className="font-mono tabular-nums">≤ {embed.maxInputTokensPerText} tokens</dd>
            <dt className="text-muted-foreground">Per request</dt>
            <dd className="font-mono tabular-nums">≤ {embed.maxBatch} inputs</dd>
            <dt className="text-muted-foreground">Rate</dt>
            <dd className="font-mono tabular-nums">{embed.inputPerMtok} / Mtok</dd>
            <dt className="text-muted-foreground">Plans</dt>
            <dd>{embed.plans}</dd>
          </dl>
        </div>

        <div className="min-w-0">
          <h3 className="font-mono text-[0.8125rem] font-medium text-foreground">rerank</h3>
          <p className="mt-1.5 max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
            {rerank.tagline}
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-muted-foreground">Scores</dt>
            <dd className="font-mono tabular-nums">0 – 1, sorted</dd>
            <dt className="text-muted-foreground">Per text</dt>
            <dd className="font-mono tabular-nums">≤ {rerank.maxInputTokensPerText} tokens</dd>
            <dt className="text-muted-foreground">Per request</dt>
            <dd className="font-mono tabular-nums">≤ {rerank.maxBatch} documents</dd>
            <dt className="text-muted-foreground">Rate</dt>
            <dd className="font-mono tabular-nums">{rerank.inputPerMtok} / Mtok</dd>
            <dt className="text-muted-foreground">Plans</dt>
            <dd>{rerank.plans}</dd>
          </dl>
        </div>
      </div>

      <div className="mt-8 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Embed a batch
          </h3>
          <CodeBlock
            className="mt-2.5"
            language="bash"
            filename="embed.sh"
            code={`curl ${base}/embeddings \\
  -H "Authorization: Bearer $ZAINO_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "embed",
    "input": ["first passage", "second passage"]
  }'`}
          />
          <p className="mt-2 max-w-[52ch] text-xs leading-relaxed text-muted-foreground">
            For the string you search WITH, call{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[12px]">embed-query</code>{" "}
            instead. E5 is trained with different prefixes for a query and a
            passage, and using one for the other costs recall — so the alias
            applies the right one for you.
          </p>
        </div>

        <div className="min-w-0">
          <h3 className="text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Rerank a shortlist
          </h3>
          <CodeBlock
            className="mt-2.5"
            language="python"
            filename="rerank.py"
            code={`import requests

# Retrieve ~50 candidates with embed, then let the cross-encoder order them.
r = requests.post(
    "${base}/rerank",
    headers={"Authorization": "Bearer zn-..."},
    json={
        "model": "rerank",
        "query": "How do I rotate a key?",
        "documents": candidates,
        "top_n": 5,
    },
).json()

for hit in r["results"]:
    print(hit["index"], hit["relevance_score"])`}
          />
          <p className="mt-2 max-w-[52ch] text-xs leading-relaxed text-muted-foreground">
            Rerank is the step that decides whether retrieval is useful.
            Dimensions, chunking and a worked RAG recipe are in the{" "}
            <span className="text-foreground">Embeddings</span> section of the
            API reference.
          </p>
        </div>
      </div>

      <div className="mt-8 rounded-lg border border-border bg-muted/40 p-4">
        <h3 className="text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Chunking that works with a 512-token window
        </h3>
        <ul className="mt-2 max-w-[68ch] space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
          <li>Split on structure first — headings, paragraphs, rows — not on a character count.</li>
          <li>Aim for ~400 tokens per chunk with 10–15% overlap, so a sentence split by a boundary survives in one of its two chunks.</li>
          <li>Embed chunks with <code className="rounded bg-muted px-1 font-mono text-[12px]">embed</code>; embed the search text with <code className="rounded bg-muted px-1 font-mono text-[12px]">embed-query</code>. Mixing the two is the most common retrieval regression.</li>
          <li>Store the model name and the 384 dimensions beside every vector. Re-embedding after a model change is required — vectors from two models are not comparable.</li>
          <li>Compare with cosine similarity (vectors are already unit-length) and rerank the top 30–50 before answering.</li>
        </ul>
      </div>

      <div className="mt-8">
        <h3 className="text-[0.6875rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
          Errors these endpoints return
        </h3>
        <div className="mt-2.5 overflow-x-auto">
          <table className="w-full min-w-[36rem] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Code</th>
                <th className="py-2 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody className="[&_td]:border-b [&_td]:border-border/60 [&_td]:py-2 [&_td]:pr-4">
              <tr>
                <td className="font-mono tabular-nums">400</td>
                <td className="font-mono">unknown_model</td>
                <td>The model is not <code className="font-mono">embed</code> / <code className="font-mono">rerank</code>.</td>
              </tr>
              <tr>
                <td className="font-mono tabular-nums">400</td>
                <td className="font-mono">unsupported_dimensions</td>
                <td>Requested a width other than 384. Vectors cannot be truncated.</td>
              </tr>
              <tr>
                <td className="font-mono tabular-nums">413</td>
                <td className="font-mono">batch_too_large</td>
                <td>More than 64 inputs / 50 documents, or more than 32,768 tokens in one request.</td>
              </tr>
              <tr>
                <td className="font-mono tabular-nums">429</td>
                <td className="font-mono">rate_limited</td>
                <td>Two requests from this key are already running. Honour <code className="font-mono">Retry-After</code>.</td>
              </tr>
              <tr>
                <td className="font-mono tabular-nums">403</td>
                <td className="font-mono">—</td>
                <td>Out of pool for this period, or the plan does not include <code className="font-mono">rerank</code>.</td>
              </tr>
              <tr>
                <td className="font-mono tabular-nums">503</td>
                <td className="font-mono">engine_busy</td>
                <td>The inference queue is full. Retry with backoff; do not fan out.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Section>
  );
}
