"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import { useChat } from "@/components/ChatProvider";
import { ConversationItem } from "@/components/ConversationItem";
import { BrandLogo, CloseIcon, LogOutIcon, PlusIcon, SearchIcon } from "@/components/Icons";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const {
    conversations,
    conversationsLoading,
    conversationsError,
    renameConversation,
    removeConversation,
  } = useChat();
  const [query, setQuery] = useState("");

  const filteredConversations = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(trimmed));
  }, [conversations, query]);

  const userInitial = user?.email ? user.email.charAt(0).toUpperCase() : "U";

  const content = (
    <div className="flex h-full flex-col bg-[#0b0c0f] text-zinc-100">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <Link href="/chat" onClick={onClose} className="flex items-center gap-2.5 group">
          <BrandLogo className="h-8 w-8 transition group-hover:border-[#a3e686]/40" />
          <span className="text-base font-semibold tracking-tight text-white">MeChat</span>
        </Link>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100 md:hidden"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Primary CTA */}
      <div className="px-3 pb-3">
        <Link
          href="/chat"
          onClick={onClose}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#a3e686] px-3.5 py-2.5 text-sm font-semibold text-[#0b0e09] shadow-sm transition hover:bg-[#93dc74] focus:outline-none focus:ring-2 focus:ring-[#a3e686]/40"
        >
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0b0e09]/15">
            <PlusIcon className="h-3 w-3" />
          </span>
          New Chat
        </Link>
      </div>

      {/* Search */}
      <div className="px-3 pb-3">
        <div className="relative flex items-center">
          <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats..."
            aria-label="Search conversations"
            className="w-full rounded-xl border border-white/[0.07] bg-[#14161b] py-1.5 pl-8 pr-3 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none transition focus:border-[#a3e686]/40 focus:bg-[#171a20]"
          />
        </div>
      </div>

      {/* Section Heading */}
      <div className="flex items-center justify-between px-4 pb-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
          Chats
        </span>
        {conversations.length > 0 && (
          <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-[#a3e686]">
            {conversations.length}
          </span>
        )}
      </div>

      {/* Conversation List */}
      <nav className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5" aria-label="Conversations">
        {conversationsLoading ? (
          <div className="space-y-2 px-2 pt-1">
            <div className="h-9 animate-pulse rounded-xl bg-white/[0.04]" />
            <div className="h-9 animate-pulse rounded-xl bg-white/[0.04]" />
            <div className="h-9 animate-pulse rounded-xl bg-white/[0.04]" />
          </div>
        ) : conversationsError ? (
          <p className="px-3 py-2 text-xs text-red-400">{conversationsError}</p>
        ) : filteredConversations.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-zinc-500">
            {query.trim() ? "No matching chats." : "No conversations yet. Start a new chat!"}
          </p>
        ) : (
          filteredConversations.map((conv) => (
            <ConversationItem
              key={conv.id}
              conversation={conv}
              active={pathname === `/chat/${conv.id}`}
              onSelect={onClose}
              onRename={renameConversation}
              onDelete={removeConversation}
            />
          ))
        )}
      </nav>

      {/* User Footer */}
      <div className="border-t border-white/[0.06] p-3">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#121418] px-2.5 py-2 border border-white/[0.05]">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#a3e686]/15 text-xs font-semibold text-[#a3e686] ring-1 ring-[#a3e686]/30"
              aria-hidden="true"
            >
              {userInitial}
            </div>
            <span className="truncate text-xs text-zinc-300" title={user?.email}>
              {user?.email}
            </span>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Logout"
            aria-label="Logout"
            className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#a3e686]/30"
          >
            <LogOutIcon className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only">Logout</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden w-72 shrink-0 md:block">{content}</aside>

      {/* Mobile slide-over drawer */}
      {open && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            aria-hidden="true"
            onClick={onClose}
          />
          <aside className="relative z-50 w-72 max-w-[85vw] border-r border-white/[0.08]">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
