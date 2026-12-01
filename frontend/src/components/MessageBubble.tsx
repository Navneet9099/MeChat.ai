"use client";

import { useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { CheckIcon, CopyIcon } from "@/components/Icons";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import type { Message } from "@/lib/types";

export interface UIMessage extends Message {
  streaming?: boolean;
  error?: string | null;
}

export function MessageBubble({ message }: { message: UIMessage }) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : "U";

  async function handleCopyMessage() {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be unavailable in insecure contexts.
    }
  }

  if (message.role === "user") {
    return (
      <div className="flex items-start justify-end gap-3">
        <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl border border-white/[0.08] bg-[#1e222a] px-4 py-2.5 text-sm leading-relaxed text-zinc-100 shadow-xs">
          {message.content}
        </div>
        <div
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#a3e686]/20 text-xs font-semibold text-[#a3e686] ring-1 ring-[#a3e686]/35"
          aria-hidden="true"
        >
          {userInitial}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-2.5">
      {message.content ? (
        <MarkdownRenderer content={message.content} />
      ) : message.streaming ? (
        <div
          className="flex items-center gap-1.5 py-2 text-sm text-zinc-400"
          aria-label="Assistant is typing"
        >
          <span className="h-2 w-2 animate-bounce rounded-full bg-[#a3e686] [animation-delay:-0.2s]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-[#a3e686]/80 [animation-delay:-0.1s]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-[#a3e686]/60" />
        </div>
      ) : null}

      {message.content && !message.streaming && (
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={handleCopyMessage}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#181b21] px-2.5 py-1 text-xs font-medium text-zinc-400 transition hover:border-white/[0.15] hover:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#a3e686]/30"
          >
            {copied ? (
              <>
                <CheckIcon className="h-3.5 w-3.5 text-[#a3e686]" />
                <span className="text-[#a3e686]">Copied</span>
              </>
            ) : (
              <>
                <CopyIcon className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      )}

      {message.error && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-300"
        >
          {message.error}
        </p>
      )}
    </div>
  );
}
