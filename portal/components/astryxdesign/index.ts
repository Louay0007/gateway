// @astryxdesign/core — every component exported by the library.
// The system stylesheet (`astryx.css`), reset and neutral theme are imported
// globally in app/globals.css after Tailwind. Do NOT import
// `@astryxdesign/core/tailwind-theme.css` — it remaps Tailwind theme names
// onto Astryx tokens and would repaint the app (see tests/astryx-integration).
export * from "@astryxdesign/core";
