"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/AuthProvider";
import { ChatProvider } from "@/components/ChatProvider";
import { BrandLogo, MenuIcon } from "@/components/Icons";
import { Sidebar } from "@/components/Sidebar";

export default function ChatLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Client-side route guard for UX only; all real data security is enforced by the FastAPI backend.
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0b0c0f] p-6">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <BrandLogo className="h-7 w-7 animate-pulse" />
          <span>Loading your workspace...</span>
        </div>
      </main>
    );
  }

  return (
    <ChatProvider>
      <div className="flex h-screen overflow-hidden bg-[#0b0c0f]">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex min-w-0 flex-1 flex-col md:py-2.5 md:pr-2.5">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#121418] md:rounded-2xl md:border md:border-white/[0.07]">
            {/* Mobile top bar */}
            <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-2.5 md:hidden">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open conversations menu"
                className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#1a1d24] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#22262f]"
              >
                <MenuIcon className="h-4 w-4" />
                <span>Chats</span>
              </button>
              <div className="flex items-center gap-2">
                <BrandLogo className="h-6 w-6" />
                <span className="text-sm font-semibold text-white">MeChat</span>
              </div>
            </div>

            <main className="flex min-h-0 flex-1 flex-col">{children}</main>
          </div>
        </div>
      </div>
    </ChatProvider>
  );
}
