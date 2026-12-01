"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/AuthProvider";
import { BrandLogo } from "@/components/Icons";

export default function HomePage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading) {
      router.replace(user ? "/chat" : "/login");
    }
  }, [user, loading, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0b0c0f] p-6">
      <div className="flex items-center gap-3 text-sm text-zinc-400">
        <BrandLogo className="h-7 w-7 animate-pulse" />
        <span>Loading MeChat...</span>
      </div>
    </main>
  );
}
