"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Envelope,
  Key,
  ShieldCheck,
  UserCircle,
  Warning,
} from "@phosphor-icons/react";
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
import { InputGroup, InputGroupAddon } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { PanelSkeleton, ErrorState } from "@/components/dashboard/states";
import { useShellIdentity } from "@/components/dashboard/shell-identity";
import {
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
      setSaveError("Enter a name.");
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
    toast.success("Profile updated.");
    router.refresh();
  }

  async function uploadPicture(file: File) {
    setImageError(null);
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setImageError("Use a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setImageError(`Pictures are limited to ${MAX_UPLOAD_MB} MB.`);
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
      setImageError(e instanceof Error ? e.message : "Could not read that file.");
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
    toast.success("Profile picture updated.");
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
    toast.success("Profile picture removed.");
    router.refresh();
  }

  if (loading) return <PanelSkeleton rows={3} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <PanelSkeleton rows={3} />;

  const verified = data.emailVerifiedAt !== null;
  const memberSince = new Date(data.createdAt).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <SettingsSection
      id="profile"
      icon={<UserCircle />}
      title="Profile"
      description="How you appear across the dashboard — your picture and name sit beside every message you send."
      footer={
        <SettingsFooter
          status={
            saveError ? (
              <span role="alert" className="text-destructive">
                {saveError}
              </span>
            ) : dirty ? (
              "Unsaved changes."
            ) : (
              "All changes saved."
            )
          }
        >
          <Button size="sm" disabled={!dirty || saving} onClick={() => void saveName()}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </SettingsFooter>
      }
    >
      {/* Identity: the avatar and the facts about the account. No `htmlFor` —
          there is no single control here, only a picture and a file picker. */}
      <SettingsRow
        label="Account"
        align="start"
        className="bg-muted/20"
        hint={
          imageError ? (
            <span role="alert" className="text-destructive">
              {imageError}
            </span>
          ) : (
            `PNG, JPEG, or WebP up to ${MAX_UPLOAD_MB} MB — resized to 256px when saved. Member since ${memberSince}.`
          )
        }
      >
        <div className="flex flex-wrap items-center gap-4">
          <Avatar size="lg" className="size-14 shrink-0 ring-2 ring-background">
            {data.image ? (
              <AvatarImage src={data.image} alt={data.name || "Profile picture"} />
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
                  Verified
                </Badge>
              ) : (
                <Badge variant="outline" className="border-warning/40 text-warning">
                  Unverified
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(",")}
                className="hidden"
                aria-label="Upload profile picture"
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
                {uploading ? "Uploading…" : data.image ? "Change picture" : "Upload picture"}
              </Button>
              {data.image ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={uploading}
                  onClick={() => void removePicture()}
                >
                  Remove
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      </SettingsRow>

      <SettingsRow
        label="Display name"
        htmlFor="profile-name"
        hint="Up to 120 characters. Shown beside your picture in the header."
      >
        <Input
          id="profile-name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaveError(null);
          }}
          maxLength={120}
          placeholder="Your name"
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
            Email
          </span>
        }
        htmlFor="profile-email"
        hint={
          verified
            ? "Verified. Email changes are handled by an operator — it is the identity your session resolves to."
            : "Not verified yet — check your inbox for the verification link. You cannot pay or create keys until it is verified."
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
  const [revealed, setRevealed] = React.useState(false);
  return (
    <InputGroup className="h-8 flex-row items-center rounded-lg">
      <Input
        id={id}
        type={revealed ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="h-7 min-w-0 border-0 bg-transparent px-2.5 pr-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      <InputGroupAddon align="end" className="shrink-0 px-1.5 pb-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={revealed ? "Hide password" : "Show password"}
          aria-pressed={revealed}
          onClick={() => setRevealed((v) => !v)}
          className="text-muted-foreground"
        >
          {revealed ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </Button>
      </InputGroupAddon>
    </InputGroup>
  );
}

export function PasswordCard() {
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
    toast.success("Password updated. Sign in again on your other devices.");
    router.push("/sign-in?passwordChanged=1");
  }

  return (
    <SettingsSection
      id="password"
      icon={<Key />}
      title="Password"
      description="Changing your password signs out every device, including this one."
      footer={
        <SettingsFooter
          status={
            preferredStatus(errors, mismatch, next.length > 0, current.length > 0) ?? (
              /* Always offered. It used to render only once the current
                 password field had text — so the person who has FORGOTTEN
                 it, the only person who needs this link, could not see it. */
              <a
                href="/reset-password"
                className="underline underline-offset-4 hover:text-foreground"
              >
                Forgotten your password?
              </a>
            )
          }
        >
          <Button size="sm" disabled={!canSubmit} onClick={() => void submit()}>
            {saving ? "Updating…" : "Update password"}
          </Button>
        </SettingsFooter>
      }
    >
      <SettingsRow
        label="Current password"
        htmlFor="current-password"
        hint={
          errors.currentPassword ? (
            <span role="alert" className="text-destructive">
              {errors.currentPassword}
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
        label="New password"
        htmlFor="new-password"
        align="start"
        hint={
          errors.newPassword ? (
            <span role="alert" className="text-destructive">
              {errors.newPassword}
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
        label="Confirm new password"
        htmlFor="confirm-password"
        hint={
          mismatch ? (
            <span role="alert" className="text-destructive">
              Passwords do not match.
            </span>
          ) : confirm.length > 0 && next.length > 0 ? (
            <span className="text-success">Passwords match.</span>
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
  errors: Record<string, string>,
  mismatch: boolean,
  hasNew: boolean,
  hasCurrent: boolean,
): React.ReactNode | null {
  if (errors.currentPassword || errors.newPassword) return null; // shown on the row
  if (mismatch) return "The two new passwords do not match.";
  if (hasNew && !hasCurrent) return "Enter your current password to continue.";
  if (hasNew) return "Ready to update.";
  return null;
}

// ───────────────────────────────────────────────────────────────────────
//  Deletion
// ───────────────────────────────────────────────────────────────────────

export function DangerCard() {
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
      `Account deleted. ${result.data.revokedKeys} key${result.data.revokedKeys === 1 ? "" : "s"} revoked.`,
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
        icon={<Warning />}
        title="Delete account"
        description="Permanent, and it takes effect immediately. Plan, usage and API keys each have their own page if one of those is what you were looking for."
      >
        {!isOwner ? (
          <div className="px-5 py-5 text-xs text-muted-foreground sm:px-6">
            Only the account owner can delete it.
          </div>
        ) : (
          <>
            {/* What goes, what stays. Two columns rather than a paragraph:
                the question a person actually asks before this button is
                "what do I lose", and a sentence buries the answer. */}
            <div className="grid gap-px border-b border-border bg-border sm:grid-cols-2">
              <div className="grid content-start gap-2.5 bg-card px-5 py-5 sm:px-6">
                <p className="text-xs font-medium text-destructive">Removed for good</p>
                <ul className="grid gap-1.5 text-xs leading-relaxed text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-1.5 size-1 shrink-0 rounded-full bg-destructive/70"
                    />
                    <span>
                      <span className="font-medium text-foreground">{org.name}</span>{" "}
                      (<code className="font-mono">{org.slug}</code>), the organisation
                      this account owns
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-1.5 size-1 shrink-0 rounded-full bg-destructive/70"
                    />
                    <span>Every API key — calls using one fail with 401 immediately</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-1.5 size-1 shrink-0 rounded-full bg-destructive/70"
                    />
                    <span>The subscription, and every quota mail with it</span>
                  </li>
                </ul>
              </div>
              <div className="grid content-start gap-2.5 bg-card px-5 py-5 sm:px-6">
                <p className="text-xs font-medium text-foreground">Kept</p>
                <ul className="grid gap-1.5 text-xs leading-relaxed text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-1.5 size-1 shrink-0 rounded-full bg-success/70"
                    />
                    <span>
                      Your usage history — it is the billing record, and an invoice
                      cannot be reconstructed without it
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
              <p className="max-w-md text-xs text-muted-foreground">
                You will be asked to type the account slug. The server checks it
                too, so a mistake in the dialog cannot delete anything.
              </p>
              <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
                <Warning className="size-4" aria-hidden />
                Delete account
              </Button>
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
            <DialogTitle>Delete {org?.name}?</DialogTitle>
            <DialogDescription>
              This cannot be undone. Every API key stops working immediately,
              the subscription is canceled, and the dashboard becomes
              unreachable. Your usage history is retained for billing.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2 py-2">
            <Label htmlFor="confirm-slug">
              Type <span className="font-mono">{org?.slug}</span> to confirm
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
                  ? "That does not match the account slug."
                  : "The server checks this too, so it cannot be skipped.")}
            </p>
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline">Keep account</Button>} />
            <Button
              variant="destructive"
              disabled={!matches || busy}
              onClick={() => void destroy()}
            >
              {busy ? "Deleting…" : "Delete this account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
