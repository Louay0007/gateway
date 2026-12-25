"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { usePathname } from "next/navigation";
import { AlertTriangle, Check, Copy, Eye, Link2, Lock, Share2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiSend, useApi } from "@/lib/api/use-api";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";

interface ShareRow {
  id: string;
  /** Follows the conversation instead of freezing at creation. */
  isLive: boolean;
  expiresAt: string | null;
  createdAt: string;
}

/**
 * Share control (audit #11).
 *
 * THE URL IS SHOWN ONCE. The server stores a sha256 of the token, never the
 * token, so there is no endpoint that can reproduce this link — which is the
 * whole point (a database dump yields no working links). The UI therefore
 * has to be explicit rather than a copy button that implies "you can come
 * back for this later": the dialog says so, and the field is read-only and
 * selectable.
 *
 * A LIVE LINK IS KNOWN, EVEN IF THE URL IS NOT. `GET` returns the shares
 * that are still valid (id, expiry, view count) without the token, so
 * reopening the dialog after closing it shows "public until Thursday" and a
 * working Stop sharing — previously the panel reset to "Create link" and
 * creating another one silently revoked the first. The URL is still lost;
 * the state is not.
 *
 * REVOKE IS ALWAYS AVAILABLE while a link is live. A share you cannot
 * un-share is a data-retention incident, so the same control that created it
 * is the one that kills it.
 */
export function ShareControl() {
  const t = useT();
  const pathname = usePathname();
  const [known, setKnown] = React.useState<string | null>(null);
  const [temporary, setTemporary] = React.useState(false);

  /*
   * The conversation id, from three sources, because the first one is not
   * enough. `usePathname` is the router's view of the URL, and the chat
   * rewrites the URL with `history.replaceState` when the first send creates
   * the row — that does not necessarily re-render this component. So the
   * chat also announces the id on the same DOM channel it uses for the
   * title, and this listens.
   */
  const fromPath = React.useMemo(() => {
    const match = /^\/chat\/([0-9a-f-]{36})$/i.exec(pathname);
    return match?.[1] ?? null;
  }, [pathname]);

  React.useEffect(() => {
    function onIdentity(e: Event) {
      const detail = (e as CustomEvent<{ conversationId?: string | null; temporary?: boolean }>)
        .detail;
      if (detail?.conversationId) setKnown(detail.conversationId);
      setTemporary(detail?.temporary === true);
    }
    window.addEventListener("chat:title", onIdentity);
    return () => window.removeEventListener("chat:title", onIdentity);
  }, []);

  /*
   * A route change drops state that belonged to the previous conversation.
   * The chat re-announces itself immediately after (its effects run after
   * this one — the header mounts first), so this cannot leave a temporary
   * chat looking shareable.
   */
  React.useEffect(() => {
    setKnown(null);
    setTemporary(false);
  }, [pathname]);

  const conversationId = fromPath ?? known;

  const [open, setOpen] = React.useState(false);
  const [url, setUrl] = React.useState<string | null>(null);
  /**
   * Live is OFF by default and is chosen BEFORE the link is made, because it
   * cannot be changed afterwards — the token is shown once and never stored,
   * so there is no way to re-open this dialog and flip a mode on a link whose
   * URL the user has already sent to someone.
   */
  const [wantLive, setWantLive] = React.useState(false);
  const [createdLive, setCreatedLive] = React.useState(false);
  const [shareId, setShareId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  // Fetched only while the dialog is open: the header renders on every
  // conversation and a share lookup on each of them is a query nobody asked
  // for.
  const live = useApi<{ shares: ShareRow[] }>(
    open && conversationId ? `/api/chat/conversations/${conversationId}/share` : null,
  );
  const existing = live.data?.shares?.[0] ?? null;

  if (!conversationId) return null;

  // A temporary chat is never shareable — the user asked for it not to be
  // saved, and a public URL is the opposite of that.
  if (temporary) {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground"
        title={t("chat.share.privateTitle")}
      >
        <Lock className="size-3" aria-hidden />
        {t("chat.share.private")}
      </span>
    );
  }

  function close() {
    setOpen(false);
    // The one-time URL is not remembered across openings; the link itself
    // is, via `live`. Clearing it stops a stale URL from being copied after
    // it was revoked elsewhere.
    setUrl(null);
    setShareId(null);
    setCopied(false);
  }

  async function share() {
    if (busy || !conversationId) return;
    setBusy(true);
    const res = await apiSend<{ url: string; share: { id: string; isLive: boolean } }>(
      `/api/chat/conversations/${conversationId}/share`,
      // `isLive` is sent explicitly rather than omitted: the server defaults
      // it to false, and a body that says nothing is indistinguishable from a
      // client that did not know the option exists.
      { method: "POST", body: { isLive: wantLive } },
    );
    setBusy(false);
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    // Absolute, because this is going into a chat with someone else.
    setUrl(`${window.location.origin}${res.data.url}`);
    setShareId(res.data.share.id);
    setCreatedLive(res.data.share.isLive === true);
    setCopied(false);
    live.reload();
  }

  async function revoke(target: string | null) {
    if (!target || !conversationId) return;
    const res = await apiSend(
      `/api/chat/conversations/${conversationId}/share?shareId=${target}`,
      { method: "DELETE" },
    );
    if ("error" in res) {
      toast.error(localize(res.error.message));
      return;
    }
    setUrl(null);
    setShareId(null);
    live.reload();
    toast.success(t("chat.share.revoked"));
    setOpen(false);
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      // Revert the tick so a second copy still gives feedback.
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(t("chat.share.clipboardBlocked"));
    }
  }

  const liveId = shareId ?? existing?.id ?? null;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        // The visible label is `hidden` below `sm`, which leaves the icon
        // with no accessible name on exactly the devices that have no room
        // for one. `aria-label` is what a screen reader reads there.
        aria-label={t("chat.share.shareAria")}
        className="h-9 shrink-0 gap-2 px-2 text-[13px] text-muted-foreground hover:text-foreground sm:h-8"
      >
        <Share2 className="size-4" />
        <span className="hidden sm:inline">{t("chat.share.share")}</span>
      </Button>

      {/*
        A real Dialog, not a hand-rolled overlay. The header it mounts inside
        carries `backdrop-blur-xl`, and a backdrop filter makes an element a
        containing block for `position: fixed` — so a `fixed inset-0` overlay
        anchored to the 52px header strip instead of the viewport. Base UI's
        popup renders through a portal, which is the only version that lands
        over the page.
      */}
      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("chat.share.title")}</DialogTitle>
            <DialogDescription>
              {t("chat.share.description")}
            </DialogDescription>
          </DialogHeader>

          <div className="min-w-0">
            {url ? (
              <div className="space-y-3">
                <div className="flex gap-1.5">
                  <input
                    readOnly
                    value={url}
                    onFocus={(e) => e.currentTarget.select()}
                    aria-label={t("chat.share.linkAria")}
                    className="h-9 min-w-0 flex-1 rounded-md border border-border bg-muted/40 px-2.5 font-mono text-[12px] outline-none"
                  />
                  <Button size="sm" className="h-9 gap-1.5 px-3" onClick={copy}>
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? t("chat.share.copied") : t("chat.share.copy")}
                  </Button>
                </div>
                {/*
                  `text-success` / `text-warning` are FILL colours. On their own
                  10% tint at 11px they measure 3.0:1 and 2.4:1 — under the
                  4.5:1 floor for small text. The tint and the border keep the
                  status colour; the sentence is ink. Same rule as
                  components/docs/docs-codex.tsx.
                */}
                {createdLive ? (
                  <p className="flex items-start gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2.5 text-[12px] leading-relaxed text-foreground/85">
                    <Eye className="mt-px size-3.5 shrink-0 text-success" aria-hidden />
                    <span>{t("chat.share.liveNote")}</span>
                  </p>
                ) : (
                  <p className="flex items-start gap-2 text-[12px] leading-relaxed text-foreground/85">
                    <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
                    <span>{t("chat.share.snapshotNote")}</span>
                  </p>
                )}
                <p className="flex items-start gap-2 text-[12px] leading-relaxed text-foreground/85">
                  <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
                  <span>{t("chat.share.copyNowNote")}</span>
                </p>
                <div className="flex justify-end">
                  <Button variant="outline" size="sm" onClick={() => revoke(liveId)}>
                    {t("chat.share.stopSharing")}
                  </Button>
                </div>
              </div>
            ) : existing ? (
              /* A live link whose token this browser no longer has. The URL
                 cannot be shown, but the link working — and stopping it — is
                 the part that matters. */
              <div className="space-y-3">
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  {existing.expiresAt
                    ? t("chat.share.publicUntil", {
                        date: new Date(existing.expiresAt).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }),
                      })
                    : t("chat.share.publicNoDate")}
                </p>
                <div className="flex justify-between gap-2">
                  <Button variant="outline" size="sm" onClick={() => revoke(existing.id)}>
                    {t("chat.share.stopSharing")}
                  </Button>
                  <Button size="sm" onClick={share} disabled={busy} className="gap-1.5 px-2">
                    <Link2 className="size-3.5" />
                    {busy ? t("chat.share.creating") : t("chat.share.replaceLink")}
                  </Button>
                </div>
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  {t("chat.share.replaceNote")}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/*
                  THE CHOICE IS MADE BEFORE THE LINK EXISTS, because it cannot
                  be changed after: the token is shown once and stored only as
                  a hash, so there is no dialog to re-open and no row to flip.
                  Choosing afterwards would mean revoking a link someone has
                  already been sent.
                */}
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/60 p-3">
                  <input
                    type="checkbox"
                    checked={wantLive}
                    onChange={(e) => setWantLive(e.target.checked)}
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-foreground">
                      {t("chat.share.followLive")}
                    </span>
                    <span className="mt-1 block text-[12px] leading-relaxed text-muted-foreground">
                      {wantLive
                        ? t("chat.share.followLiveOn")
                        : t("chat.share.followLiveOff")}
                    </span>
                  </span>
                </label>

                {wantLive ? (
                  <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed text-foreground/85">
                    <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" aria-hidden />
                    <span>{t("chat.share.liveWarning")}</span>
                  </p>
                ) : null}

                <div className="flex justify-end">
                  <Button
                    size="sm"
                    onClick={share}
                    disabled={busy || live.loading}
                    className={cn("gap-1.5", busy && "opacity-70")}
                  >
                    <Link2 className="size-3.5" />
                    {busy
                      ? t("chat.share.creating")
                      : wantLive
                        ? t("chat.share.createLive")
                        : t("chat.share.createLink")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
