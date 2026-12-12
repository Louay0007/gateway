"use client";

import * as React from "react";

import { DocsCta, DocsHero } from "@/components/docs/docs-hero";
import { DocsRail } from "@/components/docs/docs-rail";
import { Quickstart } from "@/components/docs/docs-quickstart";
import { ModelsSection } from "@/components/docs/docs-models";
import { EmbeddingsSection } from "@/components/docs/docs-embeddings";
import { AnthropicSection, OpenAISection } from "@/components/docs/docs-wire";
import { CodexSection } from "@/components/docs/docs-codex";
import { ClaudeCodeSection } from "@/components/docs/docs-claude";
import { KeysLimitsSection } from "@/components/docs/docs-keys";
import { ApiSection } from "@/components/docs/docs-api";
import { MigrationSection } from "@/components/docs/docs-migration";
import { PUBLIC_BASE_URL } from "@/components/docs/docs-data";
import { DOCS_GRID, DOCS_SECTIONS, DOCS_WRAP } from "@/components/docs/docs-layout";

/**
 * DocsContent — the shared body for public /docs and /dashboard/docs.
 *
 * THE GRID. A sticky rail and one content column inside a 1240px page rail. The
 * content column is `minmax(0,1fr)` so a long code line scrolls inside its own
 * block instead of widening the page (docs-section.tsx records the bug that
 * taught this). Prose caps at DOCS_PROSE (68ch) inside every Section; code and
 * tables use the full column — the split that lets the page be wide and
 * readable at once.
 *
 * ONE LIST DRIVES THE RAIL. `DOCS_SECTIONS` is the order; the rail renders it.
 * A section is placed below in the same order, so a reader can work the page
 * top to bottom and never need the rail.
 */
export function DocsContent({ dashboard = false }: { dashboard?: boolean }) {
  const [model, setModel] = React.useState("smart");
  const [base, setBase] = React.useState(PUBLIC_BASE_URL);

  return (
    <div className="bg-mkt-bg">
      <DocsHero dashboard={dashboard} />

      <div className={DOCS_WRAP}>
        <div className={DOCS_GRID}>
          <DocsRail items={DOCS_SECTIONS} dashboard={dashboard} />

          {/* Sections are separated by generous space, never a rule. `gap-24`
              is the crafted rhythm the design law asks for: the gap between
              sections is clearly larger than any gap inside one. */}
          <article className="min-w-0 py-16 sm:py-20">
            <div className="grid gap-24 sm:gap-28">
              <Quickstart model={model} setModel={setModel} base={base} setBase={setBase} />
              <ModelsSection />
              <EmbeddingsSection base={base} />
              <OpenAISection model={model} base={base} />
              <AnthropicSection model={model} base={base} />
              <CodexSection />
              <ClaudeCodeSection />
              <KeysLimitsSection dashboard={dashboard} />
              <ApiSection />
              <MigrationSection />
            </div>

            <DocsCta dashboard={dashboard} />
          </article>
        </div>
      </div>
    </div>
  );
}
