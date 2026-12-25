"use client";

import { localize } from "@/lib/i18n/messages";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Envelope, ShieldCheck } from "@phosphor-icons/react";
import { Eye, EyeOff } from "lucide-react";

import { PasswordChecklist } from "@/components/auth/password-checklist";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PanelSkeleton, ErrorState } from "@/components/dashboard/states";
import { useShellIdentity } from "@/components/dashboard/shell-identity";
import {
  AffixInput,
  SettingsFooter,
  SettingsRow,
  SettingsSection,
} from "@/components/settings/settings-section";
import { apiSend, useApi } from "@/lib/api/use-api";
import { MAX_UPLOAD_BYTES } from "@/lib/account/avatar";
import { downscaleImage } from "@/lib/account/downscale-image";
import type { OrgListItem, ProfileView } from "@/lib/api/types";
import { initialsFor } from "@/lib/dashboard/format";
import { toast } from "sonner";
import { useLocale, useT } from "@/lib/i18n/client";

/**
 * The settings cards — profile, password, deletion.
 *
 * These are CARDS, not a page. `SettingsPanel`
 * (components/settings/settings-panel.tsx) composes them into the profile
 * tab, so there is one settings page with one body.
 *
 * Every card here has a backend. Previously all four submitted into a
 * `toast("saved")` and reloaded to the same value, which is the worst
 * possible version of a settings page: it looks finished, and it lies.
 *
 *   profile read   → GET    /api/profile            (self-scoped)
 *   profile write  → PATCH  /api/profile            (self-scoped)
 *   password       → POST   /api/profile/password   (re-auth + session kill)
 *   delete account → POST   /api/account/delete     (owner only, type-to-confirm)
 *
 * The delete card is the one place this page is deliberately slow: it asks
 * for the slug, states exactly what survives (the ledger) and what does not
 * (every key), and the server checks the slug too — a confirmation that
 * lives only in the UI is not a confirmation.
 */

// ───────────────────────────────────────────────────────────────────────
//  Profile
// ───────────────────────────────────────────────────────────────────────

/**
 * What the file picker accepts.
 *
 * 10MB, and the picture is SHRUNK before it is sent: `uploadPicture` runs the
 * file through `downscaleImage`, which re-encodes it to a 256px WebP. The
 * limit is on what a customer may choose; what is stored is a few KB. The
 * server re-checks everything (magic bytes, decoded size) — the accept
 * attribute and the size check here only fail fast, before a doomed upload
 * crosses the network or locks the tab in a decoder.
 */
const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Human form of the upload cap, so the copy and the check cannot drift. */
const MAX_UPLOAD_MB = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

export function ProfileCard() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const { refresh: refreshShell } = useShellIdentity();
  const { data, error, loading, reload, set } = useApi<ProfileView>("/api/profile");
  const [name, setName] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [imageError, setImageError] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);

  // Seeded once, when the profile first arrives — writing to state during
  // render would fight the user typing.
  const seeded = React.useRef(false);
  React.useEffect(() => {
    if (data && !seeded.current) {
      seeded.current = true;
      setName(data.name);
    }
  }, [data]);

  const dirty = data ? name.trim() !== data.name : false;

  async function saveName() {
    if (saving || !dirty) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setSaveError(t("dash.profile.errorName"));
      return;
    }
    setSaving(true);
    setSaveError(null);

    const result = await apiSend<{ name: string; image: string | null }>("/api/profile", {
      method: "PATCH",
      body: { name: trimmed },
    });
    setSaving(false);

    if ("error" in result) {
      setSaveError(result.error.message);
      return;
    }
    set((prev) => (prev ? { ...prev, name: result.data.name } : prev));
    // The sidebar and header read the shell snapshot, not this component's
    // state. Without this they keep showing the old name until a reload.
    refreshShell();
    toast.success(t("dash.profile.toastSaved"));
    router.refresh();
  }

  async function uploadPicture(file: File) {
    setImageError(null);
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setImageError(t("dash.profile.errorImageType"));
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setImageError(t("dash.profile.errorImageSize", { mb: String(MAX_UPLOAD_MB) }));
      return;
    }
    setUploading(true);

    // SHRINK, THEN SEND. The file may be 10MB; what crosses the network is a
    // 256px WebP. Doing this in the browser means no image work on the
    // control plane, and the row that stores it stays small enough to read
    // back on every page load.
    let dataUrl: string;
    try {
      const shrunk = await downscaleImage(file);
      dataUrl = shrunk.dataUrl;
    } catch (e) {
      setUploading(false);
      setImageError(e instanceof Error ? e.message : t("dash.profile.errorImageRead"));
      return;
    }

    const result = await apiSend<{ name: string; image: string | null }>("/api/profile", {
      method: "PATCH",
      body: { image: dataUrl },
    });
    setUploading(false);

    if ("error" in result) {
      setImageError(result.error.message);
      return;
    }
    set((prev) => (prev ? { ...prev, image: result.data.image } : prev));
    refreshShell();
    toast.success(t("dash.profile.toastPictureUpdated"));
    router.refresh();
  }

  async function removePicture() {
    setImageError(null);
    setUploading(true);
    const result = await apiSend<{ name: string; image: string | null }>("/api/profile", {
      method: "PATCH",
      body: { image: null },
    });
    setUploading(false);

    if ("error" in result) {
      setImageError(result.error.message);
      return;
    }
    set((prev) => (prev ? { ...prev, image: null } : prev));
    refreshShell();
    toast.success(t("dash.profile.toastPictureRemoved"));
    router.refresh();
  }

  if (loading) return <PanelSkeleton rows={3} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PanelSkeleton rows={3} />;

  const verified = data.emailVerifiedAt !== null;
  const memberSince = new Date(data.createdAt).toLocaleDateString(
    locale === "fr" ? "fr-FR" : "en-US",
    {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    },
  );

  return (
    <SettingsSection
      id="profile"
      title={t("dash.profile.title")}
      description={t("dash.profile.description")}
      footer={
        <SettingsFooter
          status={
            saveError ? (
              <span role="alert" className="text-destructive">
                {localize(saveError)}
              </span>
            ) : dirty ? (
              t("dash.profile.unsaved")
            ) : (
              t("dash.profile.saved")
            )
          }
        >
          <Button disabled={!dirty || saving} onClick={() => void saveName()}>
            {saving ? t("dash.profile.saving") : t("dash.profile.save")}
          </Button>
        </SettingsFooter>
      }
    >
      {/* Identity: the avatar and the facts about the account. No `htmlFor` —
          there is no single control here, only a picture and a file picker. */}
      <SettingsRow
        label={t("dash.profile.account")}
        align="start"
        hint={
          imageError ? (
            <span role="alert" className="text-destructive">
              {localize(imageError)}
            </span>
          ) : (
            t("dash.profile.pictureHint", {
              mb: String(MAX_UPLOAD_MB),
              date: memberSince,
            })
          )
        }
      >
        <div className="flex flex-wrap items-center gap-4">
          <Avatar size="lg" className="size-14 shrink-0 ring-2 ring-background">
            {data.image ? (
              <AvatarImage src={data.image} alt={data.name || t("dash.profile.pictureAlt")} />
            ) : null}
            <AvatarFallback className="text-base font-medium">
              {initialsFor(data.name, data.email)}
            </AvatarFallback>
          </Avatar>

          <div className="grid min-w-0 gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-base font-medium text-foreground">
                {data.name || data.email}
              </span>
              {verified ? (
                <Badge variant="secondary">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  {t("dash.profile.verified")}
                </Badge>
              ) : (
                <Badge variant="outline" className="border-warning/40 text-warning">
                  {t("dash.profile.unverified")}
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(",")}
                className="hidden"
                aria-label={t("dash.profile.uploadAria")}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void uploadPicture(file);
                }}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                {uploading
                  ? t("dash.profile.uploading")
                  : data.image
                    ? t("dash.profile.changePicture")
                    : t("dash.profile.uploadPicture")}
              </Button>
              {data.image ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={uploading}
                  onClick={() => void removePicture()}
                >
                  {t("dash.profile.remove")}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </SettingsRow>

      <SettingsRow
        label={t("dash.profile.displayName")}
        htmlFor="profile-name"
        hint={t("dash.profile.displayNameHint")}
      >
        <Input
          id="profile-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaveError(null);
          }}
          maxLength={120}
          placeholder={t("dash.profile.namePlaceholder")}
          aria-invalid={Boolean(saveError) || undefined}
          onKeyDown={(e) => {
            if (e.key === "Enter") void saveName();
          }}
        />
      </SettingsRow>

      <SettingsRow
        label={
          <span className="flex items-center gap-1.5">
            <Envelope className="size-3.5 text-muted-foreground" aria-hidden />
            {t("dash.profile.email")}
          </span>
        }
        htmlFor="profile-email"
        hint={
          verified
            ? t("dash.profile.emailVerifiedHint")
            : t("dash.profile.emailUnverifiedHint")
        }
      >
        {/* readOnly, not disabled: the field is informational (email is
            changed by an operator), and a disabled Input dims to 50%
            opacity, which dropped this placeholder to 1.64:1 — the
            remaining Lighthouse color-contrast failure on this page. A
            readOnly field stays non-editable but keeps full-contrast,
            selectable text. */}
        <Input id="profile-email" readOnly value={data.email} />
      </SettingsRow>
    </SettingsSection>
  );
}

// ───────────────────────────────────────────────────────────────────────
//  Password
// ───────────────────────────────────────────────────────────────────────

/**
 * A password input with a reveal toggle.
 *
 * `type="button"` so it never submits, and the caret stays in the field when
 * the toggle is clicked. The accessible name and `aria-pressed` announce the
 * state; the icon is `aria-hidden`.
 */
function RevealInput({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  invalid?: boolean;
  describedBy?: string;
}) {
  const t = useT();
  const [revealed, setRevealed] = React.useState(false);
  return (
    <AffixInput
      id={id}
      type={revealed ? "text" : "password"}
      autoComplete={autoComplete}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      affix={
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={revealed ? t("dash.password.hide") : t("dash.password.show")}
          aria-pressed={revealed}
          onClick={() => setRevealed((v) => !v)}
          className="text-muted-foreground"
        >
          {revealed ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </Button>
      }
    />
  );
}

export function PasswordCard() {
  const t = useT();
  const router = useRouter();
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const mismatch = confirm.length > 0 && confirm !== next;
  const canSubmit =
    current.length > 0 && next.length >= 12 && next === confirm && !saving;

  async function submit() {
    if (!canSubmit) return;
    setSaving(true);
    setErrors({});

    const result = await apiSend<{ changed: boolean; reauthenticate: boolean }>(
      "/api/profile/password",
      { body: { currentPassword: current, newPassword: next } },
    );
    setSaving(false);

    if ("error" in result) {
      // The service tags which field failed; without a field we cannot
      // place it, so it goes on the one field the customer most likely got
      // wrong.
      const field = result.error.message.toLowerCase().includes("current")
        ? "currentPassword"
        : "newPassword";
      setErrors({ [field]: result.error.message });
      return;
    }

    // Every session was invalidated server-side, including this one. Going
    // anywhere else would bounce to sign-in anyway; going there directly is
    // honest about what just happened.
    toast.success(t("dash.password.toast"));
    router.push("/sign-in?passwordChanged=1");
  }

  return (
    <SettingsSection
      id="password"
      title={t("dash.password.title")}
      description={t("dash.password.description")}
      footer={
        <SettingsFooter
          status={
            preferredStatus(t, errors, mismatch, next.length > 0, current.length > 0) ?? (
              /* Always offered. It used to render only once the current
                 password field had text — so the person who has FORGOTTEN
                 it, the only person who needs this link, could not see it. */
              <a
                href="/reset-password"
                className="underline underline-offset-4 hover:text-foreground"
              >
                {t("dash.password.forgot")}
              </a>
            )
          }
        >
          <Button disabled={!canSubmit} onClick={() => void submit()}>
            {saving ? t("dash.password.updating") : t("dash.password.update")}
          </Button>
        </SettingsFooter>
      }
    >
      <SettingsRow
        label={t("dash.password.current")}
        htmlFor="current-password"
        hint={
          errors.currentPassword ? (
            <span role="alert" className="text-destructive">
              {localize(errors.currentPassword)}
            </span>
          ) : undefined
        }
      >
        <RevealInput
          id="current-password"
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
          invalid={Boolean(errors.currentPassword)}
        />
      </SettingsRow>

      <SettingsRow
        label={t("dash.password.new")}
        htmlFor="new-password"
        align="start"
        hint={
          errors.newPassword ? (
            <span role="alert" className="text-destructive">
              {localize(errors.newPassword)}
            </span>
          ) : undefined
        }
      >
        <RevealInput
          id="new-password"
          value={next}
          onChange={setNext}
          autoComplete="new-password"
          invalid={Boolean(errors.newPassword) || mismatch}
          describedBy="password-hint"
        />
        {/* `aria-describedby` above means a screen reader reads the whole
            checklist when the field takes focus — no per-item live region. */}
        <PasswordChecklist password={next} />
      </SettingsRow>

      <SettingsRow
        label={t("dash.password.confirm")}
        htmlFor="confirm-password"
        hint={
          mismatch ? (
            <span role="alert" className="text-destructive">
              {t("dash.password.mismatch")}
            </span>
          ) : confirm.length > 0 && next.length > 0 ? (
            <span className="text-success">{t("dash.password.match")}</span>
          ) : undefined
        }
      >
        <RevealInput
          id="confirm-password"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          invalid={mismatch}
        />
      </SettingsRow>
    </SettingsSection>
  );
}

/**
 * What the password footer should say instead of the reset link.
 *
 * The footer holds ONE left-hand slot, and three states compete for it: a
 * field error the customer must read, the "not ready yet" reason, and the
 * forgotten-password link. Ranked, because a footer that shows the reset
 * link while the form is refusing to submit is the version of this page
 * that makes people email support.
 */
function preferredStatus(
  t: (key: string) => string,
  errors: Record<string, string>,
  mismatch: boolean,
  hasNew: boolean,
  hasCurrent: boolean,
): React.ReactNode | null {
  if (errors.currentPassword || errors.newPassword) return null; // shown on the row
  if (mismatch) return t("dash.password.statusMismatch");
  if (hasNew && !hasCurrent) return t("dash.password.statusNeedCurrent");
  if (hasNew) return t("dash.password.statusReady");
  return null;
}

// ───────────────────────────────────────────────────────────────────────
//  Deletion
// ───────────────────────────────────────────────────────────────────────

export function DangerCard() {
  const t = useT();
  const { data, loading, error: loadError, reload } = useApi<{ orgs: OrgListItem[] }>("/api/orgs");
  // The account is always one personal org plus any orgs you joined, so
  // `[0]` is the wrong one to delete as soon as a membership exists: the
  // list is not ordered, and deleting a shared org is not "delete my
  // account". Pick the one you own, and say which.
  const org = data?.orgs?.find((o) => o.role === "owner") ?? null;
  const isOwner = org !== null;

  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const matches = org ? typed.trim().toLowerCase() === org.slug.toLowerCase() : false;

  async function destroy() {
    if (!org || busy || !matches) return;
    setBusy(true);
    setError(null);

    const result = await apiSend<{ deleted: boolean; revokedKeys: number }>(
      "/api/account/delete",
      { body: { confirmSlug: typed.trim() } },
    );
    setBusy(false);

    if ("error" in result) {
      setError(result.error.message);
      return;
    }

    // The org is now `deleted` and the server has cleared the session cookie.
    // Redirect to sign-in so the user lands on a valid page instead of
    // seeing 404s from stale dashboard API calls.
    toast.success(
      t(
        result.data.revokedKeys === 1
          ? "dash.danger.toastDeleted"
          : "dash.danger.toastDeletedPlural",
        { count: String(result.data.revokedKeys) },
      ),
      { duration: 8000 },
    );
    setOpen(false);
    setTyped("");
    window.location.assign("/sign-in");
  }

  // A skeleton, not `null`: returning nothing made the Danger tab render a
  // header with an empty page under it for the first second, then pop a
  // card in. Same shape as every other panel's loading state.
  if (loading) return <PanelSkeleton rows={2} />;
  if (loadError) return <ErrorState error={loadError} onRetry={reload} />;

  return (
    <>
      <SettingsSection
        id="danger"
        tone="danger"
        title={t("dash.danger.title")}
        description={t("dash.danger.description")}
        footer={
          isOwner ? (
            <SettingsFooter status={t("dash.danger.footerStatus")}>
              <Button variant="destructive" onClick={() => setOpen(true)}>
                {t("dash.danger.delete")}
              </Button>
            </SettingsFooter>
          ) : undefined
        }
      >
        {!isOwner ? (
          <div className="px-5 py-5 text-sm text-muted-foreground sm:px-6">
            {t("dash.danger.ownerOnly")}
          </div>
        ) : (
          <>
            {/* What goes, what stays. Two columns rather than a paragraph:
                the question a person actually asks before this button is
                "what do I lose", and a sentence buries the answer. */}
            <div className="grid gap-px bg-border @lg:grid-cols-2">
              <div className="grid content-start gap-2.5 bg-card px-5 py-5 sm:px-6">
                <p className="text-xs font-medium text-destructive">{t("dash.danger.removed")}</p>
                <ul className="grid gap-1.5 text-sm leading-relaxed text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-2 size-1 shrink-0 rounded-full bg-destructive/70"
                    />
                    <span>
                      {t("dash.danger.itemOrg", { name: org.name, slug: org.slug })}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-2 size-1 shrink-0 rounded-full bg-destructive/70"
                    />
                    <span>{t("dash.danger.itemKeys")}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-2 size-1 shrink-0 rounded-full bg-destructive/70"
                    />
                    <span>{t("dash.danger.itemSubscription")}</span>
                  </li>
                </ul>
              </div>
              <div className="grid content-start gap-2.5 bg-card px-5 py-5 sm:px-6">
                <p className="text-xs font-medium text-foreground">{t("dash.danger.kept")}</p>
                <ul className="grid gap-1.5 text-sm leading-relaxed text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-2 size-1 shrink-0 rounded-full bg-success/70"
                    />
                    <span>{t("dash.danger.itemHistory")}</span>
                  </li>
                </ul>
              </div>
            </div>

          </>
        )}
      </SettingsSection>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setTyped("");
            setError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("dash.danger.dialogTitle", { name: org?.name ?? "" })}
            </DialogTitle>
            <DialogDescription>
              {t("dash.danger.dialogDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2 py-2">
            <Label htmlFor="confirm-slug">
              {t("dash.danger.confirmLabel", { slug: org?.slug ?? "" })}
            </Label>
            <Input
              id="confirm-slug"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={typed.length > 0 && !matches ? true : undefined}
              aria-describedby="confirm-slug-hint"
            />
            <p id="confirm-slug-hint" className="text-xs text-muted-foreground">
              {error ??
                (typed.length > 0 && !matches
                  ? t("dash.danger.confirmMismatch")
                  : t("dash.danger.confirmHint"))}
            </p>
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline">{t("dash.danger.keep")}</Button>} />
            <Button
              variant="destructive"
              disabled={!matches || busy}
              onClick={() => void destroy()}
            >
              {busy ? t("dash.danger.deleting") : t("dash.danger.deleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
