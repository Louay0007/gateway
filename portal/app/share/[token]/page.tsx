import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import Logo from "@/assets/logo/logo";
import { SharedLive } from "@/components/chat/shared-live";
import { Button } from "@/components/ui/button";
import { readSharedConversation } from "@/lib/chat/share-read";

export const dynamic = "force-dynamic";

/**
 * /share/[token] — the public view of a shared conversation (audit #11).
 *
 * THIS PAGE HAS NO SESSION. Every visibility rule is re-derived from the
 * token by `readSharedConversation`, which applies revoked, expired,
 * temporary, archived and partial-share gates in one place. The page itself
 * only renders what it is handed, so a mistake here cannot widen access.
 *
 * DELIBERATELY MINIMAL. No sidebar, no composer, no cost figures, no
 * reasoning panel: a reader sees the conversation and a single route into
 * the product. Cost and deliberation are the owner's, not a stranger's.
 *
 * `noindex` because a shared link is a private grant, not a publication —
 * the README's own wording. Search engines indexing a share would turn
 * "share with one person" into "publish to the web".
 */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("meta.share.title"),
    robots: { index: false, follow: false },
  };
}

export default async function SharedConversationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const conversation = await readSharedConversation(token);
  if (!conversation) notFound();
  const { t } = await getT();

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-border/60 bg-background/80 px-4 backdrop-blur-xl">
        <Link href="/" aria-label="Zaino AI">
          <Logo wordmark size="sm" />
        </Link>
        <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/chat" />}>
          {t("share.startOwn")}
        </Button>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5 py-10">
        <p className="mb-6 text-[13px] text-muted-foreground">
          {t("share.notice")}
        </p>
        <h1 className="mb-8 text-[1.6rem] leading-tight font-semibold tracking-tight text-balance">
          {conversation.title}
        </h1>

        {/*
          The transcript is handed to a client component so a LIVE share can
          append what arrives. It renders the same messages the server just
          read, so with JavaScript disabled the page is still complete as of
          page load — the feature degrades to "refresh to see more", never to
          a blank page. A snapshot share ignores the stream entirely.
        */}
        <SharedLive
          token={token}
          initial={conversation.messages}
          isLive={conversation.isLive}
        />
        <footer className="mt-12 border-t border-border/60 pt-6">
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            {t("share.disclaimer")}
          </p>
        </footer>
      </main>
    </div>
  );
}
