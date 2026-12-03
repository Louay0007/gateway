/**
 * Scheduled prompts — the wiring contract.
 *
 * The card is UI for a backend that already shipped (table, CRUD routes,
 * `run_schedules` job). The failures worth catching are the ones no render
 * sees: a card that quietly uses `window.confirm`, a run-now button wired to
 * a route that does not exist, or a route that re-implements the runner
 * instead of delegating to it. Source assertions, matching the repo's
 * `quota-alerts-wiring.test.ts` convention — there is no DB in these tests.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const PORTAL = new URL("../", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(PORTAL, p), "utf8");
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const PANEL = "components/chat/schedule-panel.tsx";
const RUNNER = "lib/chat/schedule-run.ts";
const ROUTE = "app/api/chat/scheduled/[id]/run/route.ts";

describe("scheduled prompts — card", () => {
  it("uses the house settings grammar, not a hand-rolled card", () => {
    const src = code(PANEL);
    expect(src).toContain("<SettingsSection");
    expect(src).toContain("<SettingsFooter");
  });

  it("confirms deletion in a Dialog, never a browser popup", () => {
    const src = code(PANEL);
    expect(src).not.toContain("window.confirm");
    expect(src).toContain("<Dialog");
  });

  it("talks to the real endpoints, including run-now", () => {
    const src = code(PANEL);
    expect(src).toContain("/api/chat/scheduled");
    expect(src).toContain("/run");
  });

  it("labels every input it renders", () => {
    const src = code(PANEL);
    const ids = [...src.matchAll(/<(?:Input|Textarea)\b[^>]*?\bid="([^"]+)"/g)].map((m) => m[1]!);
    const labelled = new Set([...src.matchAll(/htmlFor="([^"]+)"/g)].map((m) => m[1]!));
    const unlabelled = ids.filter((id) => !labelled.has(id));
    expect(unlabelled, `unlabelled controls: ${unlabelled.join(", ")}`).toEqual([]);
  });
});

describe("scheduled prompts — run-now wiring", () => {
  it("exports a scoped run function from the runner", () => {
    // One execution path. A route that called `runOne` directly (or re-ran
    // the model call itself) would be a second place that knows how a
    // scheduled turn is metered.
    expect(code(RUNNER)).toContain("export async function runScheduleNow");
  });

  it("has a route that delegates to it, not to the cron claim", () => {
    expect(existsSync(join(PORTAL, ROUTE))).toBe(true);
    const src = code(ROUTE);
    expect(src).toContain("runScheduleNow");
    expect(src).not.toContain("runDueSchedules");
  });
});
