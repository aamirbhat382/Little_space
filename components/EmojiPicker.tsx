"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

const RECENT_KEY = "ls-recent-emojis";

const CATEGORIES: Array<{ id: string; label: string; icon: string; emojis: string[] }> = [
  {
    id: "smileys",
    label: "Feelings",
    icon: "😊",
    emojis: [
      "😊", "🥰", "😍", "😘", "🥹", "😌", "😂", "🤣",
      "😭", "🥺", "😉", "🤗", "😴", "🤔", "🤭", "😳",
      "🫠", "😇", "🥳", "😎", "😔", "😞", "🥱", "🫶",
    ],
  },
  {
    id: "hearts",
    label: "Hearts",
    icon: "❤️",
    emojis: [
      "❤️", "🩷", "🧡", "💛", "💚", "🩵", "💙", "💜",
      "🤎", "🖤", "🤍", "💕", "💞", "💓", "💗", "💖",
      "💘", "💝", "❤️‍🔥", "💌", "💋", "✨", "🌸", "🌹",
    ],
  },
  {
    id: "gestures",
    label: "Reactions",
    icon: "👍",
    emojis: [
      "👍", "👎", "👏", "🙌", "🤝", "🙏", "🤞", "✌️",
      "👋", "👌", "🫡", "🫂", "🤌", "💪", "👀", "🗣️",
      "🎉", "🎊", "🥂", "🔥", "⭐", "🌙", "☀️", "☁️",
    ],
  },
  {
    id: "moments",
    label: "Moments",
    icon: "☕",
    emojis: [
      "☕", "🍵", "🥐", "🍓", "🍫", "🍰", "🍷", "🎧",
      "📖", "✍️", "🕯️", "🪴", "🏡", "✈️", "🚗", "🌧️",
      "🌈", "🦋", "🐾", "🧸", "🎁", "🎈", "📸", "🎵",
    ],
  },
];

interface EmojiPickerProps {
  dark: boolean;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

export function EmojiPicker({ dark, onSelect, onClose }: EmojiPickerProps) {
  const [activeTab, setActiveTab] = useState<string>("smileys");
  const [recent, setRecent] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      if (Array.isArray(saved)) {
        setRecent(saved.filter((v): v is string => typeof v === "string").slice(0, 16));
      }
    } catch {
      // Ignore invalid storage
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        const target = event.target as HTMLElement | null;
        if (target?.closest("[data-emoji-toggle='true']")) return;
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [onClose]);

  function handlePick(emoji: string) {
    onSelect(emoji);
    setRecent((prev) => {
      const next = [emoji, ...prev.filter((item) => item !== emoji)].slice(0, 16);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }

  const tabs = recent.length > 0
    ? [{ id: "recent", label: "Recent", icon: "🕒", emojis: recent }, ...CATEGORIES]
    : CATEGORIES;

  const activeCategory = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Emoji picker"
      className={`ls-menu-pop mb-2 rounded-3xl border p-3 shadow-xl backdrop-blur-xl ${
        dark
          ? "border-[#3a3b35] bg-[#222320]/95 text-[#eee9df]"
          : "border-[#e3dbce] bg-[#fffdf9]/95 text-[#24211b]"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div
          className={`flex items-center gap-0.5 overflow-x-auto rounded-xl p-0.5 ${
            dark ? "bg-[#171816]" : "bg-[#f2ece2]"
          }`}
        >
          {tabs.map((tab) => {
            const selected = activeCategory.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                title={tab.label}
                aria-label={tab.label}
                className={`flex touch-manipulation items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs transition-all ${
                  selected
                    ? dark
                      ? "bg-[#31322d] font-medium text-white shadow-sm"
                      : "bg-white font-medium text-[#24211b] shadow-sm"
                    : dark
                    ? "text-[#a49f94] hover:text-[#eee9df]"
                    : "text-[#7d7567] hover:text-[#24211b]"
                }`}
              >
                <span>{tab.icon}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close emoji picker"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
            dark ? "text-[#a49f94] hover:bg-[#31322e]" : "text-[#7d7567] hover:bg-[#f0e9dd]"
          }`}
        >
          <X size={15} />
        </button>
      </div>

      <div className="ls-scroll grid max-h-44 grid-cols-8 gap-1 overflow-y-auto overscroll-contain pt-1 sm:max-h-48">
        {activeCategory.emojis.map((emoji, index) => (
          <button
            key={`${activeCategory.id}-${emoji}-${index}`}
            type="button"
            onClick={() => handlePick(emoji)}
            aria-label={`Insert ${emoji}`}
            className={`flex h-10 w-full touch-manipulation items-center justify-center rounded-xl text-xl transition-transform hover:scale-110 active:scale-90 ${
              dark ? "hover:bg-[#33342f]" : "hover:bg-[#f3ece2]"
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
