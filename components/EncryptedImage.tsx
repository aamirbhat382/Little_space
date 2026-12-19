"use client";

import { useEffect, useState } from "react";
import { ImageOff, Loader2 } from "lucide-react";
import { downloadEncryptedImage } from "@/lib/transport";
import type { MediaAttachment } from "@/lib/types";

interface EncryptedImageProps {
  code: string;
  attachment: MediaAttachment;
  cachedUrl?: string;
  deleteAfterLocalSave?: boolean;
  onCacheUrl: (mediaId: string, url: string) => void;
  onPreview: (url: string, attachment: MediaAttachment) => void;
  dark: boolean;
}

export function EncryptedImage({
  code,
  attachment,
  cachedUrl,
  deleteAfterLocalSave = false,
  onCacheUrl,
  onPreview,
  dark,
}: EncryptedImageProps) {
  const [url, setUrl] = useState<string | null>(cachedUrl || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (cachedUrl) {
      setUrl(cachedUrl);
      return;
    }
    let cancelled = false;
    setFailed(false);

    downloadEncryptedImage(code, attachment, deleteAfterLocalSave)
      .then((objectUrl) => {
        if (cancelled) return;
        onCacheUrl(attachment.mediaId, objectUrl);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [attachment, cachedUrl, code, deleteAfterLocalSave, onCacheUrl]);

  if (failed) {
    return (
      <div
        className={`flex h-40 w-56 flex-col items-center justify-center gap-1.5 rounded-xl text-xs ${
          dark ? "bg-black/25 text-[#aaa79e]" : "bg-black/5 text-[#898477]"
        }`}
      >
        <ImageOff size={20} />
        <span>Image unavailable</span>
      </div>
    );
  }

  if (!url) {
    return (
      <div
        className={`flex h-44 w-56 items-center justify-center rounded-xl ${
          dark ? "bg-black/25" : "bg-black/5"
        }`}
      >
        <Loader2 size={20} className="animate-spin opacity-60" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onPreview(url, attachment)}
      className="block overflow-hidden rounded-xl focus:outline-none"
      aria-label="View full image"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Shared photo"
        loading="lazy"
        decoding="async"
        className="max-h-64 w-full max-w-[260px] rounded-xl object-cover"
      />
    </button>
  );
}
