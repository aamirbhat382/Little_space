"use client";

import { useMemo, useState } from "react";
import { Search, Star, X } from "lucide-react";
import { EncryptedImage } from "@/components/EncryptedImage";
import { formatStickerPreview } from "@/lib/emoji-stickers";
import { formatTime12h } from "@/lib/format-time";
import type { ChatMessage, MediaAttachment, Role } from "@/lib/types";

function highlightMatch(text: string, query: string) {
  if (!query) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-amber-300/60 px-0.5 text-inherit">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

interface SpaceSearchViewProps {
  messages: ChatMessage[];
  myRole: Role;
  partnerDisplay: string;
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  onJumpToMessage: (messageId: string) => void;
}

export function SpaceSearchView({
  messages,
  myRole,
  partnerDisplay,
  dark,
  panelClass,
  mutedClass,
  onJumpToMessage,
}: SpaceSearchViewProps) {
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "saved">("all");
  const trimmed = query.trim();

  const savedCount = useMemo(
    () => messages.filter((m) => m.starred).length,
    [messages]
  );

  const searchResults = useMemo(() => {
    const q = trimmed.toLowerCase();
    if (!q && filterMode === "all") return [];
    const matches: ChatMessage[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (filterMode === "saved" && !m.starred) continue;
      if (q) {
        if (!m.text || !m.text.toLowerCase().includes(q)) continue;
      }
      matches.push(m);
      if (matches.length >= 80) break;
    }
    return matches;
  }, [filterMode, messages, trimmed]);

  return (
    <div className={`rounded-3xl border p-4 ${panelClass}`}>
      <div
        className={`mb-3 inline-flex items-center gap-1 rounded-xl p-1 ${
          dark ? "bg-[#171816]" : "bg-[#f1ece3]"
        }`}
      >
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            filterMode === "all"
              ? dark
                ? "bg-[#31322d] text-white shadow-sm"
                : "bg-white text-[#24211b] shadow-sm"
              : mutedClass
          }`}
        >
          All messages
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("saved")}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            filterMode === "saved"
              ? dark
                ? "bg-[#31322d] text-white shadow-sm"
                : "bg-white text-[#24211b] shadow-sm"
              : mutedClass
          }`}
        >
          <Star size={12} className="fill-amber-400 text-amber-400" />
          <span className="tabular-nums">
            Starred{savedCount > 0 ? ` (${savedCount})` : ""}
          </span>
        </button>
      </div>

      <div
        className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 transition-colors focus-within:border-[#9d907a] ${
          dark
            ? "border-[#3a3b35] bg-[#181917]"
            : "border-[#e3dbce] bg-[#f7f3ec]"
        }`}
      >
        <Search size={15} className={`shrink-0 ${mutedClass}`} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            filterMode === "saved"
              ? "Filter starred moments…"
              : "Search messages on this device…"
          }
          className="w-full bg-transparent text-sm outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className={mutedClass}
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="mt-3 space-y-2">
        {!trimmed && filterMode === "all" ? (
          <p className={`py-8 text-center text-xs leading-relaxed ${mutedClass}`}>
            Type a word or phrase to search{" "}
            <span className="tabular-nums font-medium">{messages.length}</span>{" "}
            saved {messages.length === 1 ? "message" : "messages"}.
          </p>
        ) : searchResults.length === 0 ? (
          <p className={`py-8 text-center text-xs leading-relaxed ${mutedClass}`}>
            {filterMode === "saved" && !trimmed
              ? "Long-press or open … on any message to star and keep it here."
              : `No messages matching "${trimmed}".`}
          </p>
        ) : (
          searchResults.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onJumpToMessage(m.id)}
              className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                dark
                  ? "border-[#363732] hover:bg-white/[0.04]"
                  : "border-[#ece4d8] hover:bg-[#f6f1e8]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold">
                  {m.sender === myRole ? "You" : partnerDisplay}
                  {m.starred && (
                    <Star size={10} className="fill-amber-400 text-amber-400" />
                  )}
                </span>
                <span className={`tabular-nums ${mutedClass}`}>
                  {new Date(m.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}{" "}
                  ·{" "}
                  {formatTime12h(m.createdAt)}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed opacity-90">
                {m.text
                  ? highlightMatch(formatStickerPreview(m.text), trimmed)
                  : m.msgType === "image"
                  ? "Photo"
                  : m.msgType === "audio"
                  ? "Voice note"
                  : "Moment"}
              </p>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

interface SpacePhotosViewProps {
  messages: ChatMessage[];
  myRole: Role;
  code: string;
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  cachedUrls: Map<string, string>;
  onCacheMediaUrl: (mediaId: string, url: string) => void;
  onPreviewImage: (url: string, attachment: MediaAttachment) => void;
}

export function SpacePhotosView({
  messages,
  myRole,
  code,
  dark,
  panelClass,
  mutedClass,
  cachedUrls,
  onCacheMediaUrl,
  onPreviewImage,
}: SpacePhotosViewProps) {
  const sharedPhotos = useMemo(() => {
    const photos: ChatMessage[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.msgType === "image" && m.media && !m.media.viewOnce) {
        photos.push(m);
      }
    }
    return photos;
  }, [messages]);

  return (
    <div className={`rounded-3xl border p-3.5 ${panelClass}`}>
      {sharedPhotos.length === 0 ? (
        <div className={`py-10 text-center text-xs ${mutedClass}`}>
          No shared photos saved in this chat yet.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {sharedPhotos.map((m) =>
            m.media ? (
              <div
                key={m.id}
                className="relative overflow-hidden rounded-2xl transition-transform duration-150 hover:scale-[1.02]"
              >
                <EncryptedImage
                  code={code}
                  attachment={m.media}
                  cachedUrl={cachedUrls.get(m.media.mediaId)}
                  deleteAfterLocalSave={m.sender !== myRole}
                  onCacheUrl={onCacheMediaUrl}
                  onPreview={onPreviewImage}
                  dark={dark}
                  square
                />
              </div>
            ) : null
          )}
        </div>
      )}
    </div>
  );
}
