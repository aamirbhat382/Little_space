"use client";

import { useEffect, useState } from "react";
import { Image as ImageIcon, ImageOff, Loader2, RefreshCw } from "lucide-react";
import { downloadEncryptedImage } from "@/lib/transport";
import type { MediaAttachment } from "@/lib/types";

interface EncryptedImageProps {
  code: string;
  attachment: MediaAttachment;
  cachedUrl?: string;
  sending?: boolean;
  deleteAfterLocalSave?: boolean;
  onCacheUrl: (mediaId: string, url: string) => void;
  onPreview: (url: string, attachment: MediaAttachment) => void;
  dark: boolean;
  square?: boolean;
}

export function EncryptedImage({
  code,
  attachment,
  cachedUrl,
  sending = false,
  deleteAfterLocalSave = false,
  onCacheUrl,
  onPreview,
  dark,
  square = false,
}: EncryptedImageProps) {
  const [url, setUrl] = useState<string | null>(cachedUrl || null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (cachedUrl) {
      setUrl(cachedUrl);
      setFailed(false);
      return;
    }
    // Wait until upload finishes and attachment.iv is populated instead of failing with empty iv
    if (!attachment.iv) {
      setFailed(false);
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
  }, [attachment, cachedUrl, code, deleteAfterLocalSave, onCacheUrl, attempt]);

  if (failed) {
    return (
      <button
        type="button"
        onClick={() => {
          setFailed(false);
          setUrl(null);
          setAttempt((n) => n + 1);
        }}
        className={`ls-press flex flex-col items-center justify-center gap-1.5 rounded-xl text-xs transition ${
          square ? "aspect-square w-full" : "h-40 w-56"
        } ${
          dark
            ? "bg-black/25 text-[#c8c4ba] hover:bg-black/35"
            : "bg-black/5 text-[#6e695c] hover:bg-black/10"
        }`}
        aria-label="Retry loading image"
      >
        <ImageOff size={20} />
        {!square && (
          <>
            <span className="font-medium">Photo couldn&apos;t load</span>
            <span className="inline-flex items-center gap-1 text-[11px] opacity-80">
              <RefreshCw size={11} /> Tap to retry
            </span>
          </>
        )}
      </button>
    );
  }

  if (!url) {
    const ratio =
      !square && attachment.width && attachment.height
        ? `${attachment.width} / ${attachment.height}`
        : undefined;
    return (
      <div
        style={ratio ? { aspectRatio: ratio } : undefined}
        className={`relative flex items-center justify-center overflow-hidden rounded-xl ${
          square
            ? "aspect-square w-full"
            : ratio
            ? "max-h-64 w-56 max-w-[260px]"
            : "h-44 w-56"
        } ${dark ? "bg-black/25" : "bg-black/5"}`}
      >
        <ImageIcon size={24} className="opacity-25" />
        <span className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm">
          <Loader2 size={13} className="animate-spin" />
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onPreview(url, attachment)}
      className={`relative block overflow-hidden rounded-xl focus:outline-none ${
        square ? "aspect-square w-full" : ""
      }`}
      aria-label="View full image"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="Shared photo"
        loading="eager"
        decoding="async"
        onError={() => setFailed(true)}
        className={
          square
            ? "h-full w-full rounded-xl object-cover"
            : "max-h-64 w-full max-w-[260px] rounded-xl object-cover"
        }
      />
      {sending && (
        <span
          aria-label="Uploading photo"
          className="absolute bottom-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm"
        >
          <Loader2 size={13} className="animate-spin" />
        </span>
      )}
    </button>
  );
}
