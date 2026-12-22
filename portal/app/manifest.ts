import type { MetadataRoute } from "next";

/**
 * Web app manifest. Served at /manifest.webmanifest and linked automatically
 * by Next. Beyond installability, a manifest with `name`/`description` is one
 * more place an engine reads the canonical brand string.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Zaino AI — One API for Every Model",
    short_name: "Zaino AI",
    description:
      "A single OpenAI- and Anthropic-compatible API for every model, with usage-based limits, instant keys, and paid plans arranged over WhatsApp.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0A0A0A",
    categories: ["developer", "productivity", "utilities"],
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
