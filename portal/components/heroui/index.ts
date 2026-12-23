// @heroui/react (HeroUI v3, React Aria Components-based) — every component
// exported by the library plus its class-variant functions.
//
// STYLES: HeroUI v3 ships its own Tailwind v4 `@heroui/styles` sheet (475 KB,
// ~370 custom properties, its own `:root` / `.dark` blocks and a
// `@layer theme, base, components, utilities;` statement). That sheet is NOT
// imported globally because it would overwrite the app's `--background`,
// `--foreground`, `--border`, `--accent`, `--radius`… tokens. If you need
// HeroUI's look for a surface, scope the import to a route-level layout
// after the Tailwind import (never above the `@layer` line in globals.css).
export * from "@heroui/react";
export * as herouiStyles from "@heroui/styles";
