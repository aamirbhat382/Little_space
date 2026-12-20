"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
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
  const trimmed = query.trim();

  const searchResults = useMemo(() => {
    if (!trimmed) return [];
    const q = trimmed.toLowerCase();
    const matches: ChatMessage[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.text && m.text.toLowerCase().includes(q)) {
        matches.push(m);
        if (matches.length >= 60) break;
      }
    }
    return matches;
  }, [messages, trimmed]);

  return (
    <div className={`rounded-2xl border p-4 ${panelClass}`}>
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
          placeholder="Search saved chats on this phone…"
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
        {!trimmed ? (
          <p className={`py-8 text-center text-xs ${mutedClass}`}>
            Type a word or phrase to search {messages.length} saved{" "}
            {messages.length === 1 ? "message" : "messages"}.
          </p>
        ) : searchResults.length === 0 ? (
          <p className={`py-8 text-center text-xs ${mutedClass}`}>
            No messages matching &ldquo;{trimmed}&rdquo;.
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
                <span className="font-semibold">
                  {m.sender === myRole ? "You" : partnerDisplay}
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
                {highlightMatch(m.text, trimmed)}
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
