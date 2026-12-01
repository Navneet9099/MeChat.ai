"use client";

import { useEffect, useRef, useState } from "react";

import { useChat } from "@/components/ChatProvider";
import { Composer } from "@/components/Composer";
import { ArrowDownIcon, ChatBubbleIcon } from "@/components/Icons";
import { MessageBubble } from "@/components/MessageBubble";
import { MODE_OPTIONS } from "@/components/ModeSelector";
import type { Conversation, ConversationMode } from "@/lib/types";

interface ChatWindowProps {
  conversation: Conversation;
}

export function ChatWindow({ conversation }: ChatWindowProps) {
  const {
    messages,
    messagesLoading,
    streamingConversationId,
    sendMessageInConversation,
    stopStreaming,
    changeConversationMode,
  } = useChat();

  const isStreaming = streamingConversationId === conversation.id;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [modeBusy, setModeBusy] = useState(false);

  function handleScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScroll(distanceFromBottom < 80);
  }

  useEffect(() => {
    if (autoScroll) {
      bottomRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [messages, autoScroll]);

  function scrollToBottom() {
    setAutoScroll(true);
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  async function handleModeChange(newMode: ConversationMode) {
    setModeBusy(true);
    try {
      await changeConversationMode(conversation.id, newMode);
    } finally {
      setModeBusy(false);
    }
  }

  const modeLabel =
    MODE_OPTIONS.find((opt) => opt.value === conversation.mode)?.label ?? conversation.mode;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#121418] px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <ChatBubbleIcon className="h-4 w-4 shrink-0 text-zinc-400" />
          <h1 className="truncate text-sm font-semibold text-zinc-100">{conversation.title}</h1>
          <span className="shrink-0 rounded-full border border-[#a3e686]/25 bg-[#a3e686]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#a3e686]">
            {modeLabel}
          </span>
        </div>

        <label className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="hidden sm:inline">Mode</span>
          <select
            value={conversation.mode}
            disabled={modeBusy || isStreaming}
            onChange={(e) => void handleModeChange(e.target.value as ConversationMode)}
            aria-label="Conversation mode"
            className="rounded-xl border border-white/[0.08] bg-[#1a1d24] px-2.5 py-1.5 text-xs font-medium text-zinc-200 outline-none transition hover:border-white/[0.16] focus:border-[#a3e686]/50 disabled:opacity-50"
          >
            {MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#1a1d24] text-zinc-100">
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto px-4 py-6 sm:px-6"
        aria-busy={isStreaming}
      >
        <div className="mx-auto max-w-3xl space-y-6">
          {messagesLoading ? (
            <div className="space-y-4">
              <div className="ml-auto h-11 w-2/3 animate-pulse rounded-2xl bg-white/[0.05]" />
              <div className="h-24 w-full animate-pulse rounded-2xl bg-white/[0.04]" />
            </div>
          ) : messages.length === 0 ? (
            <p className="py-12 text-center text-sm text-zinc-500">
              Send a message below to start this conversation.
            </p>
          ) : (
            messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
          )}
          <div ref={bottomRef} />
        </div>

        {!autoScroll && (
          <div className="sticky bottom-3 flex justify-center">
            <button
              type="button"
              onClick={scrollToBottom}
              className="flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#1a1d24] px-3.5 py-1.5 text-xs font-medium text-zinc-200 shadow-lg transition hover:border-[#a3e686]/40 hover:text-white"
            >
              <ArrowDownIcon className="h-3.5 w-3.5 text-[#a3e686]" />
              <span>Scroll to bottom</span>
            </button>
          </div>
        )}
      </div>

      <Composer
        streaming={isStreaming}
        onSend={(content) => void sendMessageInConversation(conversation.id, content)}
        onStop={stopStreaming}
      />
    </div>
  );
}
