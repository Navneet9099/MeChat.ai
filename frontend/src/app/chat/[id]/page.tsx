"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";

import { useChat } from "@/components/ChatProvider";
import { ChatWindow } from "@/components/ChatWindow";

export default function ConversationPage() {
  const params = useParams<{ id: string }>();
  const conversationId = Number(params.id);
  const { activeConversation, loadConversation } = useChat();

  useEffect(() => {
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return;
    }
    void loadConversation(conversationId);
  }, [conversationId, loadConversation]);

  if (!activeConversation || activeConversation.id !== conversationId) {
    return (
      <div className="flex flex-1 flex-col p-6">
        <div className="mx-auto w-full max-w-3xl space-y-4">
          <div className="h-8 w-48 animate-pulse rounded-xl bg-white/[0.05]" />
          <div className="h-24 w-full animate-pulse rounded-2xl bg-white/[0.04]" />
        </div>
      </div>
    );
  }

  return <ChatWindow conversation={activeConversation} />;
}
