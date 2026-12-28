"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Plus, Search, X } from "lucide-react";
import { StickerArt } from "@/components/StickerArt";
import {
  ALL_EMOJI_ITEMS,
  COUPLE_STICKERS,
  EMOJI_CATEGORIES,
  createSquareStickerDataUrl,
  dataUrlToFile,
  loadCustomStickers,
  saveCustomStickers,
  type CustomStickerItem,
} from "@/lib/emoji-stickers";

const RECENT_KEY = "ls-recent-emojis";

interface EmojiPickerProps {
  dark: boolean;
  onSelect: (emoji: string) => void;
  onSendSticker?: (stickerId: string) => void;
  onSendCustomSticker?: (file: File) => void;
  onMediaPickerOpen?: () => void;
  onMediaPickerClose?: () => void;
  onClose: () => void;
}

export function EmojiPicker({
  dark,
  onSelect,
  onSendSticker,
  onSendCustomSticker,
  onMediaPickerOpen,
  onMediaPickerClose,
  onClose,
}: EmojiPickerProps) {
  const [mode, setMode] = useState<"emoji" | "stickers">("emoji");
  const [activeTab, setActiveTab] = useState<string>("love");
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [customStickers, setCustomStickers] = useState<CustomStickerItem[]>([]);
  const [stickerError, setStickerError] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const stickerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      if (Array.isArray(saved)) {
        setRecent(saved.filter((v): v is string => typeof v === "string").slice(0, 24));
      }
    } catch {
      // Ignore invalid storage
    }
    setCustomStickers(loadCustomStickers());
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

  function handlePickEmoji(emoji: string) {
    onSelect(emoji);
    setRecent((prev) => {
      const next = [emoji, ...prev.filter((item) => item !== emoji)].slice(0, 24);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }

  async function handleCreateCustomSticker(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    window.setTimeout(() => {
      try {
        input.value = "";
      } catch {
        // Ignore
      }
    }, 0);
    onMediaPickerClose?.();
    if (!file) return;
    setStickerError("");
    try {
      const dataUrl = await createSquareStickerDataUrl(file);
      const nextItem: CustomStickerItem = {
        id: crypto.randomUUID(),
        dataUrl,
        createdAt: Date.now(),
      };
      const next = [nextItem, ...customStickers].slice(0, 16);
      const saved = saveCustomStickers(next);
      if (!saved) {
        setStickerError("Storage full — remove an old sticker first.");
        return;
      }
      setCustomStickers(next);
    } catch {
      setStickerError("Could not create sticker from that image.");
    }
  }

  function handleDeleteCustomSticker(id: string) {
    const next = customStickers.filter((s) => s.id !== id);
    setCustomStickers(next);
    saveCustomStickers(next);
  }

  const trimmedQuery = query.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    return ALL_EMOJI_ITEMS.filter(
      (item) =>
        item.k.toLowerCase().includes(trimmedQuery) || item.e === trimmedQuery
    ).map((item) => item.e);
  }, [trimmedQuery]);

  const tabs = useMemo(() => {
    const base = EMOJI_CATEGORIES.map((c) => ({
      id: c.id,
      label: c.label,
      icon: c.icon,
      emojis: c.items.map((i) => i.e),
    }));
    if (recent.length > 0) {
      return [{ id: "recent", label: "Recent", icon: "🕒", emojis: recent }, ...base];
    }
    return base;
  }, [recent]);

  const activeCategory = tabs.find((t) => t.id === activeTab) ?? tabs[0];
  const displayedEmojis = trimmedQuery ? searchResults : activeCategory.emojis;

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="Emoji and sticker picker"
      className={`ls-menu-pop mb-2 rounded-3xl border p-3 shadow-xl backdrop-blur-xl ${
        dark
          ? "border-[#3a3b35] bg-[#222320]/96 text-[#eee9df]"
          : "border-[#e3dbce] bg-[#fffdf9]/96 text-[#24211b]"
      }`}
    >
      {/* Top Row: Emoji / Stickers Switcher + Close */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div
          className={`inline-flex items-center gap-0.5 rounded-xl p-0.5 ${
            dark ? "bg-[#171816]" : "bg-[#f2ece2]"
          }`}
        >
          <button
            type="button"
            onClick={() => setMode("emoji")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              mode === "emoji"
                ? dark
                  ? "bg-[#31322d] text-white shadow-sm"
                  : "bg-white text-[#24211b] shadow-sm"
                : dark
                ? "text-[#a49f94] hover:text-[#eee9df]"
                : "text-[#7d7567] hover:text-[#24211b]"
            }`}
          >
            Emoji
          </button>
          <button
            type="button"
            onClick={() => setMode("stickers")}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              mode === "stickers"
                ? dark
                  ? "bg-[#31322d] text-white shadow-sm"
                  : "bg-white text-[#24211b] shadow-sm"
                : dark
                ? "text-[#a49f94] hover:text-[#eee9df]"
                : "text-[#7d7567] hover:text-[#24211b]"
            }`}
          >
            Stickers
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close picker"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
            dark ? "text-[#a49f94] hover:bg-[#31322e]" : "text-[#7d7567] hover:bg-[#f0e9dd]"
          }`}
        >
          <X size={15} />
        </button>
      </div>

      {mode === "emoji" ? (
        <>
          {/* Search Input */}
          <div
            className={`mb-2 flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
              dark
                ? "border-[#363732] bg-[#181917]"
                : "border-[#e6ded2] bg-[#f7f3ec]"
            }`}
          >
            <Search size={13} className="shrink-0 opacity-55" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search emojis (love, hug, coffee…)"
              className="w-full bg-transparent text-xs outline-none placeholder:opacity-60"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear emoji search"
                className="opacity-60 hover:opacity-100"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Category Strip */}
          {!trimmedQuery && (
            <div
              className={`mb-2 flex items-center gap-0.5 overflow-x-auto rounded-xl p-0.5 ${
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
                    className={`flex h-8 min-w-[36px] shrink-0 touch-manipulation items-center justify-center rounded-lg px-2 text-base transition-all ${
                      selected
                        ? dark
                          ? "bg-[#31322d] shadow-sm"
                          : "bg-white shadow-sm"
                        : "opacity-70 hover:opacity-100"
                    }`}
                  >
                    {tab.icon}
                  </button>
                );
              })}
            </div>
          )}

          {/* Emoji Grid */}
          {displayedEmojis.length === 0 ? (
            <p className="py-8 text-center text-xs opacity-60">
              No emojis matching &ldquo;{query.trim()}&rdquo;
            </p>
          ) : (
            <div className="ls-scroll grid max-h-48 grid-cols-8 gap-0.5 overflow-y-auto overscroll-contain pt-0.5 sm:max-h-52">
              {displayedEmojis.map((emoji, index) => (
                <button
                  key={`${trimmedQuery ? "s" : activeCategory.id}-${emoji}-${index}`}
                  type="button"
                  onClick={() => handlePickEmoji(emoji)}
                  aria-label={`Insert ${emoji}`}
                  className={`flex h-9 w-full touch-manipulation items-center justify-center rounded-xl text-[21px] transition-transform hover:scale-110 active:scale-90 ${
                    dark ? "hover:bg-[#33342f]" : "hover:bg-[#f3ece2]"
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="ls-scroll max-h-60 space-y-3 overflow-y-auto overscroll-contain pr-0.5 sm:max-h-64">
          <input
            ref={stickerInputRef}
            type="file"
            accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif,.gif"
            className="sr-only"
            onChange={(e) => void handleCreateCustomSticker(e)}
          />

          {/* Custom Photo Stickers */}
          <div>
            <div className="mb-1.5 flex items-center justify-between px-0.5">
              <p className="text-[11px] font-semibold opacity-75">
                My photo stickers
              </p>
              <button
                type="button"
                onClick={() => {
                  onMediaPickerOpen?.();
                  stickerInputRef.current?.click();
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium transition active:scale-95 ${
                  dark
                    ? "bg-white/10 text-[#f0ebe2] hover:bg-white/18"
                    : "bg-[#efe8dc] text-[#24211b] hover:bg-[#e5dccb]"
                }`}
              >
                <Plus size={11} />
                <span>Add photo</span>
              </button>
            </div>
            {stickerError && (
              <p className="mb-1.5 px-1 text-[11px] text-red-500">
                {stickerError}
              </p>
            )}
            {customStickers.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  onMediaPickerOpen?.();
                  stickerInputRef.current?.click();
                }}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed py-3 text-xs opacity-75 transition hover:opacity-100 ${
                  dark ? "border-white/15 bg-white/[0.02]" : "border-black/15 bg-black/[0.02]"
                }`}
              >
                <Plus size={14} />
                <span>Create a private sticker from any photo</span>
              </button>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {customStickers.map((item) => (
                  <div key={item.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => {
                        const file = dataUrlToFile(item.dataUrl, `sticker-${item.id}.jpg`);
                        onSendCustomSticker?.(file);
                      }}
                      aria-label="Send custom sticker"
                      className="block aspect-square w-full overflow-hidden rounded-2xl shadow-sm transition-transform hover:scale-[1.04] active:scale-95"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.dataUrl}
                        alt="Custom sticker"
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteCustomSticker(item.id);
                      }}
                      aria-label="Remove custom sticker"
                      className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-90 shadow-sm transition hover:bg-red-600"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Built-in Couple Sticker Pack */}
          <div>
            <p className="mb-1.5 px-0.5 text-[11px] font-semibold opacity-75">
              Couple pack
            </p>
            <div className="grid grid-cols-4 gap-2">
              {COUPLE_STICKERS.map((sticker) => (
                <button
                  key={sticker.id}
                  type="button"
                  onClick={() => onSendSticker?.(sticker.id)}
                  aria-label={`Send ${sticker.label} sticker`}
                  className="block w-full"
                >
                  <StickerArt sticker={sticker} dark={dark} size="sm" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
