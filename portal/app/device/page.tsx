/**
 * /device — Zaino Desktop device-code approval page.
 *
 * The desktop app opens this URL (verification_url from /api/auth/device)
 * in the system browser, showing user_code. The person signs in to the
 * portal (Auth.js) and approves the device here; approval mints the
 * device-scoped gateway key which the desktop app collects by polling
 * /api/auth/device/token.
 *
 * No secret ever renders on this page: the key plaintext travels from the
 * server to the desktop app only, through the token endpoint.
 */

import { getT } from "@/lib/i18n/server";
import { redirect } from 'next/navigation';
import type { Metadata } from "next";
import { currentUser } from '@/lib/auth/authorize';
import { store } from '@/lib/auth/device/store';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApproveForm } from './device-approve-form';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.device.title") };
}

export default async function DevicePage({
  searchParams,
}: {
  searchParams: Promise<{ user_code?: string }>;
}) {
  const { user_code } = await searchParams;
  // currentUser() and not auth(): a token that parses but no longer resolves
  // (stale password stamp) would render an ApproveForm whose submit then
  // fails the membership check server-side. Sending it back to /sign-in is
  // also what keeps the sign-in/device pair from redirecting forever.
  const user = await currentUser();
  const code = user_code ? await store.findByUserCode(user_code) : null;

  if (!user_code) {
    redirect('/sign-in');
  }
  if (!user) {
    // After sign-in the portal returns here to finish the approval.
    redirect(
      `/sign-in?callbackUrl=${encodeURIComponent(
        `/device?user_code=${encodeURIComponent(user_code)}`,
      )}`,
    );
  }
  if (!code) {
    return <UnknownCode />;
  }

  switch (code.status) {
    case 'expired':
      return <ExpiredCode />;
    case 'consumed':
      return <ConsumedCode />;
    case 'revoked':
      return <RevokedCode />;
    case 'approved':
      return <ApprovedCode />;
    case 'pending':
      if (isExpired(code.expiresAt)) {
        return <ExpiredCode />;
      }
      return <ApproveForm userCode={code.userCode} email={user.email} />;
  }
}

function isExpired(expiresAt: Date | null): boolean {
  return !expiresAt || new Date() >= expiresAt;
}

async function UnknownCode() {
  const { t } = await getT();
  return (
    <Card className="w-full max-w-md mx-auto mt-12">
      <CardHeader>
        <CardTitle>{t("device.notFoundTitle")}</CardTitle>
        <CardDescription>{t("device.notFoundBody")}</CardDescription>
      </CardHeader>
      <CardContent className="flex justify-end">
        <a href="/dashboard" className="mt-6 block w-fit text-sm text-primary hover:underline">
          {t("device.goDashboard")}
        </a>
      </CardContent>
    </Card>
  );
}

async function ExpiredCode() {
  const { t } = await getT();
  return (
    <Card className="w-full max-w-md mx-auto mt-12">
      <CardHeader>
        <CardTitle>{t("device.expiredTitle")}</CardTitle>
        <CardDescription>{t("device.expiredBody")}</CardDescription>
      </CardHeader>
      <CardContent className="flex justify-end">
        <a href="/dashboard" className="mt-6 block w-fit text-sm text-primary hover:underline">
          {t("device.goDashboard")}
        </a>
      </CardContent>
    </Card>
  );
}

async function ConsumedCode() {
  const { t } = await getT();
  return (
    <Card className="w-full max-w-md mx-auto mt-12">
      <CardHeader>
        <CardTitle>{t("device.consumedTitle")}</CardTitle>
        <CardDescription>{t("device.consumedBody")}</CardDescription>
      </CardHeader>
      <CardContent className="flex justify-end">
        <a href="/dashboard" className="mt-6 block w-fit text-sm text-primary hover:underline">
          {t("device.goDashboard")}
        </a>
      </CardContent>
    </Card>
  );
}

async function RevokedCode() {
  const { t } = await getT();
  return (
    <Card className="w-full max-w-md mx-auto mt-12">
      <CardHeader>
        <CardTitle>{t("device.revokedTitle")}</CardTitle>
        <CardDescription>{t("device.revokedBody")}</CardDescription>
      </CardHeader>
      <CardContent className="flex justify-end">
        <a href="/dashboard" className="mt-6 block w-fit text-sm text-primary hover:underline">
          {t("device.goDashboard")}
        </a>
      </CardContent>
    </Card>
  );
}

async function ApprovedCode() {
  const { t } = await getT();
  return (
    <Card className="w-full max-w-md mx-auto mt-12">
      <CardHeader>
        <CardTitle>{t("device.approvedTitle")}</CardTitle>
        <CardDescription>{t("device.approvedBody")}</CardDescription>
      </CardHeader>
      <CardContent className="flex justify-end">
        <a href="/dashboard" className="mt-6 block w-fit text-sm text-primary hover:underline">
          {t("device.goDashboard")}
        </a>
      </CardContent>
    </Card>
  );
}
