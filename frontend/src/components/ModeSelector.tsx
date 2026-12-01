"use client";

import type { ReactNode } from "react";

import { BookOpenIcon, BriefcaseIcon, SparklesIcon } from "@/components/Icons";
import type { ConversationMode } from "@/lib/types";

export const MODE_OPTIONS: Array<{
  value: ConversationMode;
  label: string;
  description: string;
  icon: ReactNode;
}> = [
  {
    value: "general",
    label: "General",
    description: "Helpful, concise assistant for everyday questions, coding, and writing.",
    icon: <SparklesIcon className="h-4 w-4" />,
  },
  {
    value: "english_corrector",
    label: "English Corrector",
    description: "Proofreads your text for grammar and clarity with a list of changes.",
    icon: <BookOpenIcon className="h-4 w-4" />,
  },
  {
    value: "interview_coach",
    label: "Interview Coach",
    description: "Asks one technical interview question at a time with targeted feedback.",
    icon: <BriefcaseIcon className="h-4 w-4" />,
  },
];

interface ModeSelectorProps {
  selected: ConversationMode;
  onChange: (mode: ConversationMode) => void;
}

export function ModeSelector({ selected, onChange }: ModeSelectorProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Conversation mode">
      {MODE_OPTIONS.map((option) => {
        const isSelected = option.value === selected;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onChange(option.value)}
            className={`group rounded-2xl border p-4 text-left transition focus:outline-none focus:ring-2 focus:ring-[#a3e686]/30 ${
              isSelected
                ? "border-[#a3e686]/60 bg-[#a3e686]/[0.08] text-white shadow-[0_0_24px_-8px_rgba(163,230,134,0.28)]"
                : "border-white/[0.07] bg-[#1a1d24]/80 text-zinc-200 hover:border-white/[0.16] hover:bg-[#1e222a]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                  isSelected
                    ? "border-[#a3e686]/40 bg-[#a3e686]/15 text-[#a3e686]"
                    : "border-white/[0.08] bg-[#121418] text-zinc-400 group-hover:text-zinc-200"
                }`}
              >
                {option.icon}
              </div>
              {isSelected && (
                <span className="rounded-full bg-[#a3e686]/15 px-2 py-0.5 text-[10px] font-semibold text-[#a3e686]">
                  Active
                </span>
              )}
            </div>
            <div className="mt-3 text-sm font-semibold">{option.label}</div>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">{option.description}</p>
          </button>
        );
      })}
    </div>
  );
}
