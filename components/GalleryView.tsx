"use client";

import { useMemo, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import { EncryptedImage } from "@/components/EncryptedImage";
import { EncryptedVideo } from "@/components/EncryptedVideo";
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
  onSaveVideo?: (url: string, attachment: MediaAttachment) => void;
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
  onSaveVideo,
}: GalleryViewProps) {
  const [filter, setFilter] = useState<"all" | "photos" | "videos">("all");

  const allMedia = useMemo(
    () =>
      messages
        .filter(
          (m) =>
            (m.msgType === "image" || m.msgType === "video") &&
            Boolean(m.media) &&
            !m.media?.viewOnce
        )
        .reverse(),
    [messages]
  );

  const items = useMemo(() => {
    if (filter === "photos") return allMedia.filter((m) => m.msgType === "image");
    if (filter === "videos") return allMedia.filter((m) => m.msgType === "video");
    return allMedia;
  }, [allMedia, filter]);

  const photoCount = useMemo(
    () => allMedia.filter((m) => m.msgType === "image").length,
    [allMedia]
  );
  const videoCount = allMedia.length - photoCount;

  return (
    <div className="space-y-3.5 pb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xs tabular-nums ${mutedClass}`}>
          {photoCount} {photoCount === 1 ? "photo" : "photos"} · {videoCount}{" "}
          {videoCount === 1 ? "video" : "videos"}
        </p>

        <div
          role="tablist"
          aria-label="Filter media"
          className={`inline-flex items-center gap-1 rounded-xl p-1 ${
            dark ? "bg-[#171816]" : "bg-[#ece5d9]"
          }`}
        >
          {(
            [
              { id: "all", label: "All" },
              { id: "photos", label: "Photos" },
              { id: "videos", label: "Videos" },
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
                className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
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

      <div className={`rounded-3xl border p-3.5 shadow-sm backdrop-blur-xl ${panelClass}`}>
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div
              className={`mb-3 flex h-12 w-12 items-center justify-center rounded-2xl ${
                dark ? "bg-white/[0.06]" : "bg-[#f2ece1]"
              } ${mutedClass}`}
            >
              <ImageIcon size={20} />
            </div>
            <p className="font-display text-base font-medium">No media yet</p>
            <p className={`mt-1 max-w-[240px] text-xs leading-relaxed ${mutedClass}`}>
              Shared photos and videos are encrypted on your device and collected here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {items.map((m) =>
              m.media ? (
                <div key={m.id} className="group space-y-1">
                  <div className="relative overflow-hidden rounded-xl transition-transform duration-150 group-hover:scale-[1.015]">
                    {m.msgType === "video" ? (
                      <EncryptedVideo
                        code={code}
                        attachment={m.media}
                        cachedUrl={cachedUrls.get(m.media.mediaId)}
                        deleteAfterLocalSave={m.sender !== myRole}
                        onCacheUrl={onCacheMediaUrl}
                        onSaveVideo={onSaveVideo}
                        mine={m.sender === myRole}
                        dark={dark}
                        compact
                      />
                    ) : (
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
                    )}
                  </div>
                  <div className={`flex items-center justify-between gap-1.5 px-0.5 text-[10px] ${mutedClass}`}>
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
