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
      className={`mb-2 rounded-2xl border p-3 shadow-lg transition-all ${
        dark
          ? "border-[#41413c] bg-[#2b2c29]/95 text-[#eee9df] backdrop-blur-md"
          : "border-[#e5ddd0] bg-[#fffdf8]/95 text-[#292821] backdrop-blur-md"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const selected = activeCategory.id === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                title={tab.label}
                aria-label={tab.label}
                className={`flex touch-manipulation items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                  selected
                    ? dark
                      ? "bg-[#45453e] text-white"
                      : "bg-[#efe9de] font-medium text-[#292821]"
                    : dark
                    ? "text-[#aaa79e] hover:bg-[#353631]"
                    : "text-[#898477] hover:bg-[#f5f0e6]"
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
          className={`rounded-lg p-1.5 ${
            dark ? "text-[#aaa79e] hover:bg-[#353631]" : "text-[#898477] hover:bg-[#f5f0e6]"
          }`}
        >
          <X size={15} />
        </button>
      </div>

      <div className="grid max-h-44 sm:max-h-48 grid-cols-8 gap-1 overflow-y-auto overscroll-contain pt-1">
        {activeCategory.emojis.map((emoji, index) => (
          <button
            key={`${activeCategory.id}-${emoji}-${index}`}
            type="button"
            onClick={() => handlePick(emoji)}
            aria-label={`Insert ${emoji}`}
            className={`flex h-10 w-full touch-manipulation items-center justify-center rounded-xl text-xl transition-transform active:scale-90 ${
              dark ? "hover:bg-[#373832]" : "hover:bg-[#f3eee4]"
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
