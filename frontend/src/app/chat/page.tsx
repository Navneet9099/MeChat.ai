"use client";

import { useState } from "react";

import { useChat } from "@/components/ChatProvider";
import { Composer } from "@/components/Composer";
import { BrandLogo } from "@/components/Icons";
import { ModeSelector } from "@/components/ModeSelector";
import type { ConversationMode } from "@/lib/types";

export default function NewChatPage() {
  const { startNewChatAndSend, notice, clearNotice } = useChat();
  const [mode, setMode] = useState<ConversationMode>("general");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSend(content: string) {
    setError(null);
    setCreating(true);
    try {
      await startNewChatAndSend(mode, content);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start conversation.");
      setCreating(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8">
        <div className="w-full max-w-3xl space-y-6">
          {notice && (
            <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-950/30 px-4 py-2.5 text-sm text-amber-200">
              <span>{notice}</span>
              <button type="button" onClick={clearNotice} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          <div className="flex flex-col items-center text-center">
            <BrandLogo className="mb-4 h-11 w-11 shadow-[0_0_30px_-6px_rgba(163,230,134,0.35)]" />
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              How can I help you today?
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              Choose a mode and send a message to start a new conversation.
            </p>
          </div>

          <ModeSelector selected={mode} onChange={setMode} />

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-300"
            >
              {error}
            </p>
          )}
        </div>
      </div>

      <Composer
        streaming={false}
        disabled={creating}
        onSend={(content) => void handleSend(content)}
        placeholder="Ask anything..."
      />
    </div>
  );
}
