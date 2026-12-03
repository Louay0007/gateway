/**
 * The settings page's layout contract.
 *
 * WHY THIS EXISTS. The bug this prevents is not a crash: it is four cards on
 * one screen with four different right-hand edges, and around 500px of empty
 * card beside every form, because each card capped its own fields at its own
 * width inside the same full-width surface. Profile said `sm:max-w-md`, chat
 * defaults said `max-w-xl`, memory said nothing. Nothing fails; the page just
 * looks unfinished.
 *
 * The fix is one grammar — `SettingsSection` of `SettingsRow`s — and these
 * assertions are what keep the next card from inventing a fifth measure.
 * They are source assertions rather than renders because the failure mode is
 * "someone adds one more hand-rolled card", which no snapshot catches.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const PORTAL = new URL("../", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(PORTAL, p), "utf8");

/** Strip comments: several of these files DOCUMENT the old shape. */
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const CARDS = [
  "components/dashboard/settings-forms.tsx",
  "components/settings/notifications-card.tsx",
  "components/chat/memory-panel.tsx",
  "components/chat/chat-settings.tsx",
  "components/chat/schedule-panel.tsx",
];

describe("settings — one layout grammar", () => {
  it("ships the section and row primitives", () => {
    const src = code("components/settings/settings-section.tsx");
    expect(src).toContain("export function SettingsSection");
    expect(src).toContain("export function SettingsRow");
    expect(src).toContain("export function SettingsFooter");
    expect(src).toContain("export function SettingsToggleRow");
  });

  it("routes every card through SettingsSection", () => {
    const missing = CARDS.filter((f) => !code(f).includes("<SettingsSection"));
    expect(missing, missing.join("\n")).toEqual([]);
  });

  it("gives every writing card an action bar with a state", () => {
    // A save button with nothing beside it cannot answer "did that work",
    // which is the one question a settings page exists to answer.
    const missing = CARDS.filter((f) => !code(f).includes("<SettingsFooter"));
    expect(missing, missing.join("\n")).toEqual([]);
  });

  it("does not send a label element with no target", () => {
    // `<label>` without `htmlFor` promises assistive tech a pairing that the
    // markup does not make. SettingsRow renders a plain `div` in that case.
    const src = code("components/settings/settings-section.tsx");
    expect(src).toContain('const Rail = htmlFor ? "label" : "div"');
  });

  it("labels every interactive field", () => {
    // Placeholder-only inputs fail SC 1.3.1 / 3.3.2. The row rail IS the
    // label when `htmlFor` is passed, so each field must have one or the
    // other.
    for (const f of CARDS) {
      const src = code(f);
      const ids = [...src.matchAll(/<(?:Input|Textarea)\b[^>]*?\bid="([^"]+)"/g)].map((m) => m[1]!);
      const labelled = new Set([...src.matchAll(/htmlFor="([^"]+)"/g)].map((m) => m[1]!));
      const unlabelled = ids.filter((id) => !labelled.has(id));
      expect(unlabelled, `${f} has unlabelled controls: ${unlabelled.join(", ")}`).toEqual([]);
    }
  });
});

describe("settings — behaviour lives on one tab", () => {
  it("renders Chat defaults on AI, next to Custom instructions", () => {
    // Two prompt fields about the same thing on two different tabs is the
    // shape where a user edits one, sees no change, and concludes the
    // product ignores them.
    const panel = code("components/settings/settings-panel.tsx");
    const ai = panel.slice(panel.indexOf('value="ai"'));
    const profile = panel.slice(panel.indexOf('value="profile"'), panel.indexOf('value="ai"'));
    expect(ai).toContain("<ChatSettings />");
    expect(ai).toContain("<InstructionsPanel />");
    expect(ai).toContain("<SchedulePanel />");
    expect(profile).not.toContain("<ChatSettings />");
  });

  it("keeps account details on Profile and off AI", () => {
    const panel = code("components/settings/settings-panel.tsx");
    const profile = panel.slice(panel.indexOf('value="profile"'), panel.indexOf('value="ai"'));
    const ai = panel.slice(panel.indexOf('value="ai"'), panel.indexOf('value="notifications"'));
    expect(profile).toContain("<ProfileCard />");
    expect(profile).toContain("<PasswordCard />");
    expect(ai).not.toContain("<ProfileCard />");
    expect(ai).not.toContain("<PasswordCard />");
  });
});

describe("settings — destructive actions use the house dialog", () => {
  it("confirms 'forget everything' in a Dialog, not window.confirm", () => {
    // Key revocation and account deletion both use `Dialog`; the one action
    // that wipes every remembered fact must not be a browser popup.
    const src = code("components/chat/memory-panel.tsx");
    expect(src).not.toContain("window.confirm");
    expect(src).toContain("<Dialog");
  });
});

describe("settings — the phone keeps all four tabs", () => {
  it("lays the strip out as a 2-column grid below sm", () => {
    // `flex-wrap` at 375px produced three tabs and then "Danger" alone on a
    // second row, which reads as a bug and costs 44px of first screen.
    const src = code("components/settings/settings-tabs.tsx");
    expect(src).toContain("grid-cols-2");
    expect(src).toContain("sm:grid-cols-4");
  });

  it("hides the tab icons from assistive tech", () => {
    const src = code("components/settings/settings-tabs.tsx");
    expect(src).toMatch(/<Icon className="[^"]*" aria-hidden \/>/);
  });
});
