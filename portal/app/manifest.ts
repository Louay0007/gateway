import { getT } from "@/lib/i18n/server";
import type { MetadataRoute } from "next";

/**
 * Web app manifest. Served at /manifest.webmanifest and linked automatically
 * by Next. Beyond installability, a manifest with `name`/`description` is one
 * more place an engine reads the canonical brand string.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { t } = await getT();
  return {
    name: t("meta.site.title"),
    short_name: "Zaino AI",
    description: t("meta.site.description"),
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
