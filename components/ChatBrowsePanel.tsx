"use client";

import { useMemo, useState } from "react";
import { Heart, Search, Star, X } from "lucide-react";
import { EncryptedImage } from "@/components/EncryptedImage";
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
    <div className={`rounded-2xl border p-4 ${panelClass}`}>
      <div className="mb-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
            filterMode === "all"
              ? dark
                ? "bg-[#45453e] text-white"
                : "bg-[#ebe4d7] text-[#292821]"
              : mutedClass
          }`}
        >
          All messages
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("saved")}
          className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
            filterMode === "saved"
              ? dark
                ? "bg-[#45453e] text-white"
                : "bg-[#ebe4d7] text-[#292821]"
              : mutedClass
          }`}
        >
          <Star size={12} className="fill-amber-400 text-amber-400" />
          <span>Saved{savedCount > 0 ? ` (${savedCount})` : ""}</span>
        </button>
      </div>

      <div
        className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 ${
          dark
            ? "border-[#4a4b44] bg-[#20211f]"
            : "border-[#e6dfd2] bg-[#f7f4ee]"
        }`}
      >
        <Search size={15} className={mutedClass} />
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            filterMode === "saved"
              ? "Filter your saved moments…"
              : "Search saved chats on this phone…"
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

      <div className="mt-3 space-y-1.5">
        {!trimmed && filterMode === "all" ? (
          <p className={`py-8 text-center text-xs ${mutedClass}`}>
            Type a word or phrase to search {messages.length} saved{" "}
            {messages.length === 1 ? "message" : "messages"}.
          </p>
        ) : searchResults.length === 0 ? (
          <p className={`py-8 text-center text-xs ${mutedClass}`}>
            {filterMode === "saved" && !trimmed
              ? "Long-press or tap … on any sweet message to save it here."
              : `No messages matching "${trimmed}".`}
          </p>
        ) : (
          searchResults.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onJumpToMessage(m.id)}
              className={`w-full rounded-xl border p-2.5 text-left transition ${
                dark
                  ? "border-[#41413c] hover:bg-[#353631]"
                  : "border-[#ece5d9] hover:bg-[#f7f4ee]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold">
                  {m.sender === myRole ? "You" : partnerDisplay}
                  {m.starred && (
                    <Heart size={10} className="fill-rose-400 text-rose-400" />
                  )}
                </span>
                <span className={mutedClass}>
                  {new Date(m.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}{" "}
                  ·{" "}
                  {new Date(m.createdAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed">
                {m.text
                  ? highlightMatch(m.text, trimmed)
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
    <div className={`rounded-2xl border p-3.5 ${panelClass}`}>
      {sharedPhotos.length === 0 ? (
        <div className={`py-10 text-center text-xs ${mutedClass}`}>
          No shared photos saved in this chat yet.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          {sharedPhotos.map((m) =>
            m.media ? (
              <div key={m.id} className="relative overflow-hidden rounded-xl">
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
