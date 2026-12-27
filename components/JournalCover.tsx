"use client";

import { useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";

type JournalSection = "today" | "gratitude" | "ideas";

const SECTION_PROMPTS: Record<JournalSection, string[]> = {
  today: [
    "One small thing that felt lighter today:",
    "Right now, my energy feels like:",
    "What deserves my calm attention tonight:",
  ],
  gratitude: [
    "A quiet moment I want to remember:",
    "Someone who made today easier:",
    "Something ordinary I'm glad exists:",
  ],
  ideas: [
    "A project or plan worth sketching out:",
    "A place to visit or song to look up:",
    "Something to read or revisit this week:",
  ],
};

const STORAGE_KEYS: Record<JournalSection, string> = {
  today: "ls-journal-note",
  gratitude: "ls-journal-gratitude",
  ideas: "ls-journal-ideas",
};

const SECTION_META: Array<{ id: JournalSection; label: string; title: string; placeholder: string }> = [
  {
    id: "today",
    label: "Today",
    title: "Today's page",
    placeholder: "Write a little something…",
  },
  {
    id: "gratitude",
    label: "Gratitude",
    title: "Quiet gratitude",
    placeholder: "Three small things worth keeping…",
  },
  {
    id: "ideas",
    label: "Ideas",
    title: "Loose notes & ideas",
    placeholder: "Capture a half-formed thought before it drifts…",
  },
];

interface JournalCoverProps {
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  notes: string;
  onNotesChange: (next: string) => void;
  onSparkleTap: () => void;
}

export function JournalCover({
  dark,
  panelClass,
  mutedClass,
  notes,
  onNotesChange,
  onSparkleTap,
}: JournalCoverProps) {
  const [section, setSection] = useState<JournalSection>("today");
  const [extraNotes, setExtraNotes] = useState<{ gratitude: string; ideas: string }>({
    gratitude: "",
    ideas: "",
  });
  const [savedAt, setSavedAt] = useState<string>("");
  const [dateLine, setDateLine] = useState<{
    weekday: string;
    monthDay: string;
    year: number;
  } | null>(null);

  useEffect(() => {
    const now = new Date();
    setDateLine({
      weekday: now.toLocaleDateString(undefined, { weekday: "long" }),
      monthDay: now.toLocaleDateString(undefined, {
        month: "long",
        day: "numeric",
      }),
      year: now.getFullYear(),
    });
    try {
      setExtraNotes({
        gratitude: localStorage.getItem(STORAGE_KEYS.gratitude) || "",
        ideas: localStorage.getItem(STORAGE_KEYS.ideas) || "",
      });
    } catch {
      // Ignore storage errors
    }
  }, []);

  const currentMeta = SECTION_META.find((s) => s.id === section) ?? SECTION_META[0];
  const currentValue = section === "today" ? notes : extraNotes[section];

  function handleChange(val: string) {
    if (section === "today") {
      onNotesChange(val);
    } else {
      setExtraNotes((prev) => ({ ...prev, [section]: val }));
      try {
        localStorage.setItem(STORAGE_KEYS[section], val);
      } catch {
        // Ignore storage errors
      }
    }
    setSavedAt(
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  }

  function appendPrompt(prompt: string) {
    const trimmed = currentValue.trimEnd();
    const next = trimmed ? `${trimmed}\n\n${prompt} ` : `${prompt} `;
    handleChange(next);
  }

  const wordCount = useMemo(() => {
    const trimmed = currentValue.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).length;
  }, [currentValue]);

  return (
    <section className="ls-fade-up flex flex-1 flex-col justify-between gap-8 lg:grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-start lg:gap-12 lg:pt-8">
      {/* Left editorial masthead */}
      <div className="flex flex-col justify-between lg:sticky lg:top-8 lg:min-h-[460px]">
        <div>
          <p className={`mb-4 min-h-[1rem] text-xs tracking-wide ${mutedClass}`}>
            {dateLine ? (
              <>
                <span>{dateLine.weekday}</span>
                <span className="mx-2 opacity-50" aria-hidden="true">·</span>
                <span>{dateLine.monthDay}</span>
                <span className="mx-2 opacity-50" aria-hidden="true">·</span>
                <span className="tabular-nums">{dateLine.year}</span>
              </>
            ) : (
              <span aria-hidden="true">&nbsp;</span>
            )}
          </p>

          <h1 className="font-display text-[clamp(2.35rem,5vw,3.5rem)] font-medium leading-[1.06] tracking-[-0.03em] [text-wrap:balance]">
            A little room
            <br />
            to breathe.
          </h1>

          <p className={`mt-5 max-w-[360px] text-[15px] leading-relaxed ${mutedClass}`}>
            Collect your thoughts, keep small moments, and leave a quiet margin
            for whatever matters today.
          </p>

          {/* Calm interactive prompt starters */}
          <div className="mt-8 hidden lg:block">
            <p className={`mb-3 text-xs font-medium ${mutedClass}`}>
              Gentle prompts
            </p>
            <div className="flex flex-col items-start divide-y divide-current/10">
              {SECTION_PROMPTS[section].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => appendPrompt(prompt)}
                  className={`w-full py-2.5 text-left text-[13px] transition-colors ${
                    dark
                      ? "text-[#c7c0b4] hover:text-[#f5f0e7]"
                      : "text-[#5a5347] hover:text-[#1f1c16]"
                  }`}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`mt-8 hidden border-t pt-4 text-xs lg:flex lg:items-center lg:gap-2 ${dark ? "border-[#2f302c]" : "border-[#e3dbce]"} ${mutedClass}`}>
          <span>Stored privately on this device</span>
          <span aria-hidden="true">·</span>
          <span>No account required</span>
        </div>
      </div>

      {/* Right tactile ruled-paper sheet */}
      <div className="w-full">
        <div
          className={`overflow-hidden rounded-[28px] border shadow-[0_18px_50px_-28px_rgba(36,33,27,0.28)] transition-colors ${panelClass}`}
        >
          {/* Sheet header with interactive section selector */}
          <div
            className={`flex items-center justify-between gap-3 border-b px-5 py-3.5 sm:px-6 ${
              dark ? "border-[#343530]" : "border-[#ebe3d7]"
            }`}
          >
            <div
              role="tablist"
              aria-label="Journal pages"
              className={`inline-flex items-center gap-1 rounded-xl p-1 ${
                dark ? "bg-[#181917]" : "bg-[#f1ece3]"
              }`}
            >
              {SECTION_META.map((item) => {
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSection(item.id)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-150 ${
                      active
                        ? dark
                          ? "bg-[#2e2f2b] text-[#f4efe6] shadow-sm"
                          : "bg-white text-[#24211b] shadow-sm"
                        : `${mutedClass} hover:text-current`
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onSparkleTap}
              aria-label="Page sparkle"
              className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full transition-colors ${
                dark
                  ? "text-[#aaa79e] hover:bg-[#31322e] hover:text-[#eee9df]"
                  : "text-[#847c6e] hover:bg-[#f0e9dd] hover:text-[#24211b]"
              }`}
            >
              <Sparkles size={16} />
            </button>
          </div>

          {/* Ruled paper writing area */}
          <div className="ls-ruled-paper relative px-5 pb-4 pt-5 sm:px-7">
            <p className={`mb-2 font-display text-lg font-medium tracking-tight ${dark ? "text-[#e9e3d8]" : "text-[#353027]"}`}>
              {currentMeta.title}
            </p>
            <textarea
              value={currentValue}
              onChange={(e) => handleChange(e.target.value)}
              rows={9}
              aria-label={currentMeta.title}
              className={`w-full resize-none bg-transparent text-[15px] leading-[32px] outline-none ${
                dark
                  ? "text-[#ede8de] placeholder:text-[#78746b]"
                  : "text-[#3a342b] placeholder:text-[#a1998b]"
              }`}
              placeholder={currentMeta.placeholder}
            />
          </div>

          {/* Sheet footer */}
          <div
            className={`flex items-center justify-between gap-3 border-t px-5 py-3 text-xs sm:px-6 ${
              dark ? "border-[#343530]" : "border-[#ebe3d7]"
            } ${mutedClass}`}
          >
            <span className="tabular-nums">
              {wordCount} {wordCount === 1 ? "word" : "words"}
            </span>
            <span>{savedAt ? `Saved ${savedAt}` : "Saved locally"}</span>
          </div>
        </div>

        {/* Mobile compact prompt strip */}
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 lg:hidden">
          {SECTION_PROMPTS[section].slice(0, 2).map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => appendPrompt(prompt)}
              className={`text-left text-xs underline decoration-current/25 underline-offset-4 transition-colors hover:decoration-current/60 ${mutedClass}`}
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      <p className={`mt-2 text-center text-[11px] lg:col-span-2 lg:mt-10 ${mutedClass}`}>
        Little Space · Keep the small things close.
      </p>
    </section>
  );
}
