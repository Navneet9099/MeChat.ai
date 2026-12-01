"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { CheckIcon, CloseIcon, PencilIcon, TrashIcon } from "@/components/Icons";
import type { Conversation } from "@/lib/types";

interface ConversationItemProps {
  conversation: Conversation;
  active: boolean;
  onSelect: () => void;
  onRename: (id: number, title: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function ConversationItem({
  conversation,
  active,
  onSelect,
  onRename,
  onDelete,
}: ConversationItemProps) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(conversation.title);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleRenameSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = draftTitle.trim();
    if (!trimmed || trimmed.length > 100) return;
    setBusy(true);
    try {
      await onRename(conversation.id, trimmed);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete() {
    setBusy(true);
    try {
      await onDelete(conversation.id);
    } finally {
      setBusy(false);
      setConfirmingDelete(false);
    }
  }

  if (editing) {
    return (
      <form
        onSubmit={handleRenameSubmit}
        className="flex items-center gap-1.5 rounded-xl bg-[#181b21] px-2 py-1.5 border border-[#a3e686]/30"
      >
        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setEditing(false);
              setDraftTitle(conversation.title);
            }
          }}
          maxLength={100}
          autoFocus
          aria-label="Rename conversation"
          className="min-w-0 flex-1 rounded-lg bg-[#0b0c0f] px-2 py-1 text-xs text-zinc-100 outline-none border border-white/[0.08] focus:border-[#a3e686]/60"
        />
        <button
          type="submit"
          disabled={busy || !draftTitle.trim()}
          aria-label="Save title"
          className="rounded-lg bg-[#a3e686] p-1 text-[#0b0e09] disabled:opacity-50"
        >
          <CheckIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setEditing(false);
            setDraftTitle(conversation.title);
          }}
          aria-label="Cancel rename"
          className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
        >
          <CloseIcon className="h-3.5 w-3.5" />
        </button>
      </form>
    );
  }

  if (confirmingDelete) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-950/30 px-2.5 py-2 text-xs">
        <span className="truncate text-red-300">Delete chat?</span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleConfirmDelete}
            className="rounded-lg bg-red-600 px-2 py-0.5 font-medium text-white hover:bg-red-500 disabled:opacity-50"
          >
            Yes
          </button>
          <button
            type="button"
            onClick={() => setConfirmingDelete(false)}
            className="rounded-lg px-2 py-0.5 text-zinc-300 hover:bg-white/[0.08]"
          >
            No
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`group relative flex items-center justify-between gap-1.5 rounded-xl px-3 py-2 text-[13px] transition ${
        active
          ? "bg-[#181b21] font-medium text-white"
          : "text-zinc-400 hover:bg-[#14171d] hover:text-zinc-200"
      }`}
    >
      {active && (
        <span
          className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-[#a3e686]"
          aria-hidden="true"
        />
      )}

      <Link
        href={`/chat/${conversation.id}`}
        onClick={onSelect}
        className="min-w-0 flex-1 truncate focus:outline-none"
        title={conversation.title}
      >
        {conversation.title}
      </Link>

      <div className="flex shrink-0 items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={() => {
            setDraftTitle(conversation.title);
            setEditing(true);
          }}
          aria-label={`Rename ${conversation.title}`}
          title="Rename"
          className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100"
        >
          <PencilIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setConfirmingDelete(true)}
          aria-label={`Delete ${conversation.title}`}
          title="Delete"
          className="rounded-lg p-1 text-zinc-400 hover:bg-red-500/15 hover:text-red-400"
        >
          <TrashIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
