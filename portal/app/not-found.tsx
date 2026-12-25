import { getT } from "@/lib/i18n/server";
import { rich } from "@/lib/i18n/rich";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * The 404, as product surface.
 *
 * Next ships a default "This page could not be found" that is serialized
 * into EVERY route's RSC payload (which is why a grep of any page's HTML
 * finds that string). Replacing it here does two things: it gives a lost
 * visitor a route forward instead of a dead end, and it stops the default
 * 404 markup from riding along in every response.
 *
 * Root-level on purpose. A not-found under `(marketing)` or `(app)` would
 * only catch that group; a mistyped URL can land anywhere.
 */
export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 py-24">
      <div className="w-full max-w-lg">
        <p className="font-mono text-sm tracking-widest text-muted-foreground uppercase">
          404
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {t("errors.notFound.title")}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          {t("errors.notFound.body")}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" nativeButton={false} render={<Link href="/" />}>
            {t("errors.notFound.home")}
          </Button>
          <Button
            size="lg"
            variant="outline"
            nativeButton={false}
            render={<Link href="/docs" />}
          >
            {t("errors.notFound.docs")}
          </Button>
        </div>
        <p className="mt-8 text-sm text-muted-foreground">
          {rich(t("errors.notFound.looking"), {
            link: (
              <Link
                href="/dashboard"
                className="font-medium text-foreground underline underline-offset-4"
              >
                {t("errors.notFound.dashboard")}
              </Link>
            ),
          })}
        </p>
      </div>
    </main>
  );
}
