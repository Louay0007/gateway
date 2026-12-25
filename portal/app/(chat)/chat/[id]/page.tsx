import { getT } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ChatView } from "@/components/chat/chat-view";
import { getConversation, listFeedbackForConversation, listMessages } from "@/lib/chat/service";
import { loadChatScreen, toChatMessages } from "@/lib/chat/screen";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t("meta.chat.title") };
}
export const dynamic = "force-dynamic";

/**
 * /chat/[id] — an existing conversation.
 *
 * Ownership is checked by `getConversation`, whose predicate includes org
 * AND user, and `listMessages` is called only after it returns a row. That
 * ordering is the whole guard: listing first and filtering afterwards is
 * how a page ships that shows one customer's transcript to another.
 *
 * A conversation that is missing, archived, or someone else's is the same
 * `notFound()` — the id is not an oracle.
 */
export default async function ConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const screen = await loadChatScreen();

  const conversation = await getConversation({
    organizationId: screen.orgId,
    userId: screen.userId,
    conversationId: id,
  });
  if (!conversation) notFound();

  const history = toChatMessages(
    await listMessages(conversation.id),
    // Seeded so a reopened chat shows the thumbs the person already pressed.
    // One query for the whole conversation, not one per turn; scoped to this
    // user, so a shared link can never surface someone else's rating.
    await listFeedbackForConversation({
      conversationId: conversation.id,
      userId: screen.userId,
    }),
  );

  return (
    <ChatView
      // The transcript is seeded from `initialMessages` once, so a client-side
      // move to another conversation must mount a new view. Without this the
      // previous chat's messages stay on screen under the new title.
      key={conversation.id}
      options={screen.options}
      allowed={screen.allowed}
      resetsAt={screen.resetsAt}
      hasPlan={screen.hasPlan}
      kind={screen.kind}
      dailyChat={screen.dailyChat}
      promptLimit={screen.promptLimit}
      promptsUsed={screen.promptsUsed}
      searchAvailable={screen.searchAvailable}
      temporary={conversation?.temporary ?? false}
      title={conversation.title}
      conversationId={conversation.id}
      initialMessages={history}
    />
  );
}
