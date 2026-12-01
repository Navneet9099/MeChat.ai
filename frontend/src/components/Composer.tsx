"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { SendIcon, StopIcon } from "@/components/Icons";

const MAX_CHARS = 8000;

interface ComposerProps {
  onSend: (content: string) => void;
  onStop?: () => void;
  streaming: boolean;
  disabled?: boolean;
  placeholder?: string;
}

export function Composer({
  onSend,
  onStop,
  streaming,
  disabled = false,
  placeholder = "Ask anything...",
}: ComposerProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const trimmed = value.trim();
  const tooLong = trimmed.length > MAX_CHARS;
  const canSend = !streaming && !disabled && trimmed.length > 0 && !tooLong;

  function submit() {
    if (!canSend) return;
    const text = trimmed;
    setValue("");
    onSend(text);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <div className="bg-[#121418] px-4 pt-2 pb-4">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-col gap-2 rounded-2xl border border-white/[0.09] bg-[#1a1d24] px-4 py-3 shadow-lg transition focus-within:border-[#a3e686]/50 focus-within:ring-1 focus-within:ring-[#a3e686]/20">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={streaming || disabled}
            placeholder={placeholder}
            aria-label="Message input"
            className="max-h-[200px] min-h-[24px] w-full resize-none bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 outline-none disabled:opacity-60"
          />

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-3 text-[11px] text-zinc-500">
              <span>Enter to send · Shift+Enter for new line</span>
              {value.length >= 7000 && (
                <span className={tooLong ? "font-medium text-red-400" : ""}>
                  {trimmed.length}/{MAX_CHARS}
                </span>
              )}
            </div>

            {streaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                className="flex items-center gap-1.5 rounded-xl bg-red-500/90 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-500/40"
              >
                <StopIcon className="h-3.5 w-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={!canSend}
                aria-label="Send message"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#a3e686] text-[#0b0e09] shadow-xs transition hover:bg-[#93dc74] focus:outline-none focus:ring-2 focus:ring-[#a3e686]/40 disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-zinc-500"
              >
                <SendIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
