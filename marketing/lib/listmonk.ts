/**
 * The listmonk client — create a newsletter campaign from a draft.
 *
 * WHAT LISTMONK IS, HERE. The opted-in newsletter list every WhatsApp or
 * social channel cannot replace: an email you own. listmonk is one Go binary
 * on the app box (127.0.0.1:9000, behind Caddy), its own Postgres, and the
 * content is a campaign. This module is the only place the publisher knows
 * listmonk exists.
 *
 * WHY SMTP IS NOT HERE. listmonk sends the mail; its SMTP block (Resend's
 * relay, the same RESEND_API_KEY and MAIL_FROM the gateway's REST transport
 * uses) is written once into listmonk's DB settings by configure-listmonk.sh.
 * The publisher never sees an SMTP password.
 *
 * API SHAPES (listmonk v6 docs):
 *   auth:   Authorization: Basic base64("api_user:token")  (or token header)
 *   POST /api/campaigns { name, subject, lists:[id], from_email, type:"regular",
 *                         content_type:"html", body, altbody, send_at?, tags }
 *   PUT  /api/campaigns/:id  → update while status is draft
 *   PUT  /api/campaigns/:id/status {"status":"schedule"}  (or "draft")
 * A campaign created without send_at stays `draft`; setting send_at and
 * changing status to `schedule` is what queues it — two calls, done here.
 */
import type { Draft } from "./draft.ts";
import { URL as SITE } from "../facts.ts";

export interface ListmonkConfig {
  /** e.g. http://127.0.0.1:9000 (loopback; Caddy fronts the public host). */
  url: string;
  /** Basic-auth pair: the API user and its token. */
  user: string;
  token: string;
  /** The list id campaigns go to (the newsletter list). */
  listId: number;
  /** From header. Must match a verified sender on the SMTP relay. */
  fromEmail: string;
}

/**
 * Build the campaign HTML + plaintext from a Draft.
 *
 * Same six slots as the social captions, so a post and an email never say
 * different numbers: the facts come from one file.
 */
export function composeEmail(d: Draft): { html: string; text: string; subject: string } {
  const subject = d.hook;
  const bulletsHtml = d.how.map((h) => `<li>${escapeHtml(h)}</li>`).join("\n      ");
  const bulletsText = d.how.map((h) => `• ${h}`).join("\n");

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(d.hook)}</title>
</head>
<body style="margin:0;padding:0;background:#050507;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,system-ui,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050507;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#0b0b0f;border-radius:16px;">
          <tr>
            <td style="padding:32px 32px 8px;">
              <p style="margin:0;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#A558FB;font-weight:600;">Zaino AI</p>
              <h1 style="margin:12px 0 0;font-size:28px;line-height:1.2;color:#ffffff;">${escapeHtml(d.hook)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px 0;">
              <p style="margin:0;font-size:16px;line-height:1.6;color:#d4d4d8;">${escapeHtml(d.what)}</p>
              <ul style="margin:20px 0 0;padding-left:20px;font-size:16px;line-height:1.7;color:#e4e4e7;">
      ${bulletsHtml}
              </ul>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px 32px;">
              <p style="margin:0 0 16px;font-size:16px;font-weight:600;color:#ffffff;">${escapeHtml(d.cta)}</p>
              <p style="margin:0;font-size:14px;color:#a1a1aa;">→ <a href="https://${SITE}" style="color:#A558FB;text-decoration:none;">${SITE}</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    d.hook,
    "",
    d.what,
    "",
    bulletsText,
    "",
    d.cta,
    "",
    `https://${SITE}`,
  ].join("\n");

  return { html, text, subject };
}

export interface CreateCampaignArgs {
  draft: Draft;
  /** "draft" stages it; "schedule" queues for sendAt (ISO 8601). */
  mode: "draft" | "schedule";
  sendAt?: string;
}

export async function createCampaign(
  cfg: ListmonkConfig,
  a: CreateCampaignArgs,
): Promise<{ id: number; status: string }> {
  const { html, text, subject } = composeEmail(a.draft);
  const auth = "Basic " + Buffer.from(`${cfg.user}:${cfg.token}`).toString("base64");

  const body = {
    name: `${a.draft.angle} — ${new Date().toISOString().slice(0, 10)}`,
    subject,
    lists: [cfg.listId],
    from_email: cfg.fromEmail,
    type: "regular",
    content_type: "html",
    body: html,
    altbody: text,
    tags: ["zaino", a.draft.angle],
    ...(a.mode === "schedule" && a.sendAt ? { send_at: a.sendAt } : {}),
  };

  const res = await fetch(`${cfg.url}/api/campaigns`, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`listmonk create ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = (await res.json()) as { data?: { id?: number; status?: string } };
  const id = data.data?.id;
  if (!id) throw new Error(`listmonk create returned no id: ${JSON.stringify(data).slice(0, 200)}`);

  if (a.mode === "schedule") {
    const sres = await fetch(`${cfg.url}/api/campaigns/${id}/status`, {
      method: "PUT",
      headers: { Authorization: auth, "Content-Type": "application/json" },
      body: JSON.stringify({ status: "schedule" }),
    });
    if (!sres.ok) {
      throw new Error(`listmonk schedule ${sres.status}: ${(await sres.text()).slice(0, 300)}`);
    }
    return { id, status: "schedule" };
  }

  return { id, status: data.data?.status ?? "draft" };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

