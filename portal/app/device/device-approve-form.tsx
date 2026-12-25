/** Client island: the approve button posts to the verify endpoint. 'use client' stays in its own file so the page can remain a server component. */

'use client';

import { localize } from "@/lib/i18n/messages";
import { useT } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function ApproveForm({
  userCode,
  email,
}: {
  userCode: string;
  email: string;
}) {
  const t = useT();
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [revoked, setRevoked] = useState(0);

  async function approve() {
    setStatus('submitting');
    setErrorMsg('');
    try {
      const res = await fetch('/api/auth/device/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_code: userCode }),
      });
      if (!res.ok) {
        // The API answers `{ error: { code, message } }` (lib/api/errors.ts).
        // Reading `body.error` as a string showed every real message —
        // "subscription not active", "code expired" — as "[object Object]".
        const body = await res.json().catch(() => ({}));
        const msg =
          typeof body?.error?.message === 'string'
            ? body.error.message
            : t("device.failedStatus", { status: String(res.status) });
        throw new Error(msg);
      }
      const body = await res.json().catch(() => ({}));
      const count = Number(body?.revokedDevices ?? 0);
      setRevoked(Number.isFinite(count) && count > 0 ? count : 0);
      setStatus('done');
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : '');
      setStatus('error');
    }
  }

  return (
    <Card className="w-full max-w-md mx-auto mt-12">
      <CardHeader>
        <CardTitle>{t("device.signInTitle")}</CardTitle>
        <CardDescription>
          {rich(t("device.signInBody"), { email: <strong>{email}</strong> })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {status === 'error' ? (
          <p className="text-sm text-destructive">
            {localize(errorMsg) || t("device.failed")}
          </p>
        ) : null}
        <div className="mt-4 mb-2 text-xs text-muted-foreground">
          {t("device.code")} <span className="font-mono select-all">{userCode}</span>
        </div>
        {status === 'done' && revoked > 0 ? (
          <p className="mb-2 text-sm text-muted-foreground">
            {t(revoked === 1 ? "device.signedOutOne" : "device.signedOutMany", { count: String(revoked) })}
          </p>
        ) : null}
        <Button
          onClick={approve}
          disabled={status === 'submitting' || status === 'done'}
          className="w-full"
        >
          {status === 'submitting'
            ? t("device.approving")
            : status === 'done'
            ? t("device.approved")
            : t("device.approve")}
        </Button>
      </CardContent>
    </Card>
  );
}
