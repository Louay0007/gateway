import { AssistantLauncher } from "@/components/assistant/assistant-launcher";

/**
 * Marketing layout — passthrough for public pages, plus the assistant.
 *
 * Theme is controlled per-route: the landing page (/) forces light mode
 * via its own inline script; all other marketing routes (docs, download,
 * pricing, changelog, privacy, terms) respect the user's theme preference
 * through the root ThemeProvider.
 *
 * THE ASSISTANT IS SCOPED BY LIVING HERE, and that is the whole rule. This
 * layout wraps exactly the brochure — the landing page, pricing, FAQ, docs,
 * contact, models, playground, status, changelog, download, privacy, terms and
 * the refund policy — and nothing else. The signed-in product, auth pages,
 * checkout, share links, the device flow and the admin console each render
 * under a different layout, so they cannot inherit it. No pathname check
 * decides this, and there is nothing to forget when a route is added to one of
 * those other trees.
 *
 * It is mounted OUTSIDE `{children}` so it is a sibling of the page, not part of
 * its tree: a page that throws still leaves the visitor a way to ask a question.
 */
export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <AssistantLauncher />
    </>
  );
}
