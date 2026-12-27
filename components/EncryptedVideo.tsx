"use client";

import { useEffect, useRef, useState } from "react";
import { Download, EyeOff, Film, Loader2, Play, VideoOff } from "lucide-react";
import { formatMediaSize } from "@/lib/image-utils";
import { downloadEncryptedMediaUrl } from "@/lib/transport";
import type { MediaAttachment } from "@/lib/types";

interface EncryptedVideoProps {
  code: string;
  attachment: MediaAttachment;
  cachedUrl?: string;
  sending?: boolean;
  uploadProgress?: number;
  deleteAfterLocalSave?: boolean;
  onCacheUrl: (mediaId: string, url: string) => void;
  onSaveVideo?: (url: string, attachment: MediaAttachment) => void;
  onViewOnceFinished?: () => void;
  mine: boolean;
  dark: boolean;
  compact?: boolean;
}

function fmtDur(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "";
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function EncryptedVideo({
  code,
  attachment,
  cachedUrl,
  sending = false,
  uploadProgress,
  deleteAfterLocalSave = false,
  onCacheUrl,
  onSaveVideo,
  onViewOnceFinished,
  mine,
  dark,
  compact = false,
}: EncryptedVideoProps) {
  const [url, setUrl] = useState<string | null>(cachedUrl || null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const [playingInline, setPlayingInline] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (cachedUrl) setUrl(cachedUrl);
  }, [cachedUrl]);

  async function loadVideo() {
    if (loading || url) {
      if (url) setPlayingInline(true);
      return;
    }
    setLoading(true);
    setFailed(false);
    setProgress(0);
    try {
      const objectUrl = await downloadEncryptedMediaUrl(
        code,
        attachment,
        deleteAfterLocalSave,
        (pct) => setProgress(pct)
      );
      if (!attachment.viewOnce) {
        onCacheUrl(attachment.mediaId, objectUrl);
      }
      setUrl(objectUrl);
      setPlayingInline(true);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  const durLabel = fmtDur(attachment.durationSec);
  const sizeLabel = attachment.sizeBytes ? formatMediaSize(attachment.sizeBytes) : "";
  const isRound = Boolean(attachment.isRound) && !compact;

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 text-xs ${
          isRound
            ? "h-[208px] w-[208px] rounded-full"
            : compact
            ? "aspect-square w-full rounded-xl"
            : "h-40 w-60 rounded-xl"
        } ${dark ? "bg-black/25 text-[#aaa79e]" : "bg-black/5 text-[#898477]"}`}
      >
        <VideoOff size={20} />
        {!compact && <span>Video unavailable</span>}
      </div>
    );
  }

  // Round Telegram-style circle video note bubble
  if (isRound) {
    return (
      <div className="relative h-[212px] w-[212px]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (playingInline && videoRef.current) {
              if (videoRef.current.paused) {
                void videoRef.current.play().catch(() => undefined);
              } else {
                videoRef.current.pause();
              }
            } else {
              void loadVideo();
            }
          }}
          aria-label="Play round video note"
          className={`group relative h-full w-full overflow-hidden rounded-full bg-black shadow-lg ring-[3px] transition-transform active:scale-[0.98] ${
            mine
              ? dark
                ? "ring-white/35"
                : "ring-black/20"
              : dark
              ? "ring-white/25"
              : "ring-white"
          }`}
        >
          {url ? (
            <video
              ref={videoRef}
              src={url}
              autoPlay={playingInline}
              playsInline
              onEnded={() => {
                setPlayingInline(false);
                if (attachment.viewOnce && onViewOnceFinished) {
                  onViewOnceFinished();
                }
              }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#2d2e29] to-[#131411]" />
          )}

          {!playingInline && (
            <>
              <div className="absolute inset-0 bg-black/30" />
              <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/35 bg-black/45 text-white shadow-lg backdrop-blur-md transition-transform group-hover:scale-105">
                {sending || loading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <Play size={20} className="ml-0.5 fill-white" />
                )}
              </span>
            </>
          )}

          {(sending || loading) && (
            <div className="absolute inset-x-8 bottom-9">
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/30">
                <div
                  style={{
                    width: `${Math.max(
                      6,
                      Math.min(100, sending ? uploadProgress ?? 12 : progress)
                    )}%`,
                  }}
                  className="h-full rounded-full bg-white transition-[width] duration-200"
                />
              </div>
              <p className="mt-1 text-center text-[10px] font-medium tabular-nums text-white">
                {sending
                  ? `${uploadProgress ?? 0}%`
                  : `${progress}%`}
              </p>
            </div>
          )}

          <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-medium tabular-nums text-white backdrop-blur-sm">
            {attachment.viewOnce && <EyeOff size={10} />}
            <span>{durLabel || "Video"}</span>
          </div>
        </button>

        {playingInline && url && onSaveVideo && !attachment.viewOnce && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSaveVideo(url, attachment);
            }}
            aria-label="Save video note"
            className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white shadow-md backdrop-blur-sm transition hover:bg-black/85"
          >
            <Download size={13} />
          </button>
        )}
      </div>
    );
  }

  if (playingInline && url && !compact) {
    return (
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video
          src={url}
          controls
          autoPlay
          playsInline
          onEnded={() => {
            if (attachment.viewOnce && onViewOnceFinished) {
              onViewOnceFinished();
            }
          }}
          className="max-h-72 w-full max-w-[280px] rounded-xl bg-black object-contain"
        />
        {onSaveVideo && !attachment.viewOnce && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSaveVideo(url, attachment);
            }}
            aria-label="Save video"
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80"
          >
            <Download size={13} />
          </button>
        )}
      </div>
    );
  }

  const ratio =
    !compact && attachment.width && attachment.height
      ? `${attachment.width} / ${attachment.height}`
      : undefined;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void loadVideo();
      }}
      aria-label="Play encrypted video"
      style={ratio ? { aspectRatio: ratio } : undefined}
      className={`group relative flex flex-col items-center justify-center overflow-hidden rounded-xl text-white transition active:scale-[0.985] ${
        compact
          ? "aspect-square w-full bg-[#1a1b19]"
          : ratio
          ? "max-h-64 min-h-[156px] w-60 max-w-[270px] bg-gradient-to-br from-[#232521] to-[#121311]"
          : "h-44 w-60 bg-gradient-to-br from-[#232521] to-[#121311]"
      }`}
    >
      {url && (
        <video
          src={url}
          muted
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-cover opacity-85"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-black/25" />

      <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-black/45 shadow-lg backdrop-blur-md transition-transform group-hover:scale-105">
        {sending || loading ? (
          <Loader2 size={20} className="animate-spin" />
        ) : (
          <Play size={20} className="ml-0.5 fill-white" />
        )}
      </span>

      {(sending || loading) && (
        <div className="relative z-10 mt-2.5 w-32">
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/25">
            <div
              style={{
                width: `${Math.max(
                  6,
                  Math.min(100, sending ? uploadProgress ?? 12 : progress)
                )}%`,
              }}
              className="h-full rounded-full bg-white transition-[width] duration-200"
            />
          </div>
          <p className="mt-1 text-center text-[10px] font-medium tabular-nums text-white/90">
            {sending
              ? `Encrypting ${uploadProgress ?? 0}%`
              : `Loading ${progress}%`}
          </p>
        </div>
      )}

      <div className="absolute bottom-2 left-2 right-2 z-10 flex items-center justify-between gap-2 text-[10px] font-medium tabular-nums text-white/90">
        <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 backdrop-blur-sm">
          {attachment.viewOnce ? <EyeOff size={10} /> : <Film size={10} />}
          <span>{durLabel || "Video"}</span>
        </span>
        {!compact && sizeLabel && (
          <span
            className={`rounded-full bg-black/50 px-2 py-0.5 backdrop-blur-sm ${
              mine ? "text-white/90" : "text-white/85"
            }`}
          >
            {sizeLabel}
          </span>
        )}
      </div>
    </button>
  );
}
