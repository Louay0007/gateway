import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { getDictionary } from "@/lib/i18n/dictionaries";
import { translateMessage } from "@/lib/i18n/messages";

describe("server messages", () => {
  it("translates a fixed sentence and leaves English untouched", () => {
    expect(translateMessage("Key not found.", "fr")).toBe("Clé introuvable.");
    expect(translateMessage("Key not found.", "en")).toBe("Key not found.");
  });

  it("carries values into the translated sentence", () => {
    expect(translateMessage("That file is 12MB; the limit is 10MB.", "fr")).toBe(
      "Ce fichier fait 12 Mo ; la limite est de 10 Mo.",
    );
    expect(translateMessage("Your plan allows 5 keys. Revoke one to free a slot.", "fr")).toContain("5 clés");
  });

  it("translates a nested sentence and an English date", () => {
    const out = translateMessage("Out of tokens for this period — resets March 3. Upgrade for more.", "fr");
    expect(out).toContain("Plus de jetons pour cette période");
    expect(out).toContain("3 mars");
  });

  it("shows an unknown message as sent", () => {
    expect(translateMessage("Something the table does not hold", "fr")).toBe("Something the table does not hold");
  });
});

describe("msg.* entries", () => {
  function sources(dir: string): string {
    return readdirSync(dir)
      .filter((name) => name !== "i18n")
      .map((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sources(path);
        return /\.tsx?$/.test(name) ? readFileSync(path, "utf8") : "";
      })
      .join("\n");
  }

  // Spelled out in both numbers here; the server picks the plural at run time.
  const PLURAL_VARIANTS = /^(Your plan allows \{maxKeys\} key|\{live\} subscription)/;

  it("quote a sentence the server still says", () => {
    // Rewording a server sentence silently turns its translation off.
    const code = ["lib", "app"]
      .map((root) => sources(join(process.cwd(), root)))
      .join("\n")
      .replace(/\\(['"`])/g, "$1")
      .replace(/['"`]\s*\+\s*\n\s*['"`]/g, "");
    const stale = Object.entries(getDictionary("en"))
      .filter(([key, english]) => key.startsWith("msg.") && !PLURAL_VARIANTS.test(english))
      .filter(([, english]) => {
        const longest = english.split(/\{[A-Za-z_]\w*\}/).sort((a, b) => b.length - a.length)[0]!;
        return !code.includes(longest);
      })
      .map(([, english]) => english);
    expect(stale).toEqual([]);
  });
});
