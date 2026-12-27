"use client";

import { useMemo, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { EncryptedImage } from "@/components/EncryptedImage";
import type { ChatMessage, MediaAttachment, Role } from "@/lib/types";

interface GalleryViewProps {
  messages: ChatMessage[];
  myRole: Role;
  partnerDisplay: string;
  code: string;
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  cachedUrls: Map<string, string>;
  onCacheMediaUrl: (mediaId: string, url: string) => void;
  onPreviewImage: (url: string, attachment?: MediaAttachment) => void;
}

export function GalleryView({
  messages,
  myRole,
  partnerDisplay,
  code,
  dark,
  panelClass,
  mutedClass,
  cachedUrls,
  onCacheMediaUrl,
  onPreviewImage,
}: GalleryViewProps) {
  const [filter, setFilter] = useState<"all" | "mine" | "partner">("all");

  const allPhotos = useMemo(
    () =>
      messages
        .filter((m) => m.msgType === "image" && Boolean(m.media) && !m.media?.viewOnce)
        .reverse(),
    [messages]
  );

  const photos = useMemo(() => {
    if (filter === "mine") return allPhotos.filter((m) => m.sender === myRole);
    if (filter === "partner") return allPhotos.filter((m) => m.sender !== myRole);
    return allPhotos;
  }, [allPhotos, filter, myRole]);

  return (
    <div className="ls-fade-up space-y-5 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">
            Gallery
          </h1>
          <p className={`mt-1 text-xs tabular-nums ${mutedClass}`}>
            {allPhotos.length} encrypted {allPhotos.length === 1 ? "photo" : "photos"} shared in this space
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter photos"
          className={`inline-flex items-center gap-1 rounded-xl p-1 ${
            dark ? "bg-[#171816]" : "bg-[#ece5d9]"
          }`}
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "mine", label: "From you" },
              { id: "partner", label: partnerDisplay },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`max-w-[140px] truncate whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? dark
                      ? "bg-[#31322d] text-[#f5f0e7] shadow-sm"
                      : "bg-white text-[#24211b] shadow-sm"
                    : mutedClass
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className={`rounded-[26px] border p-4 shadow-sm backdrop-blur-xl sm:p-5 ${panelClass}`}>
        {photos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div
              className={`mb-4 flex h-14 w-14 items-center justify-center rounded-2xl ${
                dark ? "bg-white/[0.06]" : "bg-[#f2ece1]"
              } ${mutedClass}`}
            >
              <ImageIcon size={22} />
            </div>
            <p className="font-display text-lg font-medium">No photos here yet</p>
            <p className={`mt-1 max-w-[260px] text-xs leading-relaxed ${mutedClass}`}>
              Photos you share in chat are encrypted locally and collected here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {photos.map((m) =>
              m.media ? (
                <div key={m.id} className="group space-y-1.5">
                  <div className="relative overflow-hidden rounded-2xl transition-transform duration-150 group-hover:scale-[1.015]">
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
                  <div className={`flex items-center justify-between gap-2 px-0.5 text-[11px] ${mutedClass}`}>
                    <span className="truncate">
                      {m.text || (m.sender === myRole ? "You" : partnerDisplay)}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {new Date(m.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                </div>
              ) : null
            )}
          </div>
        )}
      </div>
    </div>
  );
}
