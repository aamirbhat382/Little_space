"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, VolumeX } from "lucide-react";
import { downloadEncryptedMediaUrl } from "@/lib/transport";
import type { MediaAttachment } from "@/lib/types";

interface EncryptedAudioProps {
  code: string;
  attachment: MediaAttachment;
  cachedUrl?: string;
  deleteAfterLocalSave?: boolean;
  onCacheUrl: (mediaId: string, url: string) => void;
  mine: boolean;
  dark: boolean;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export function EncryptedAudio({
  code,
  attachment,
  cachedUrl,
  deleteAfterLocalSave = false,
  onCacheUrl,
  mine,
  dark,
}: EncryptedAudioProps) {
  const [url, setUrl] = useState<string | null>(cachedUrl || null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (cachedUrl) setUrl(cachedUrl);
  }, [cachedUrl]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  async function togglePlay() {
    if (loading) return;

    let playUrl = url;
    if (!playUrl) {
      setLoading(true);
      setFailed(false);
      try {
        playUrl = await downloadEncryptedMediaUrl(
          code,
          attachment,
          deleteAfterLocalSave
        );
        onCacheUrl(attachment.mediaId, playUrl);
        setUrl(playUrl);
      } catch {
        setFailed(true);
        setLoading(false);
        return;
      }
      setLoading(false);
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (audio.src !== playUrl) {
      audio.src = playUrl;
    }

    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      try {
        await audio.play();
        setPlaying(true);
      } catch {
        setFailed(true);
      }
    }
  }

  function handleSeek(fraction: number) {
    const a = audioRef.current;
    if (!a || !Number.isFinite(a.duration) || a.duration <= 0) return;
    a.currentTime = Math.max(0, Math.min(1, fraction)) * a.duration;
  }

  const totalSec = attachment.durationSec || 0;

  return (
    <div className="flex min-w-[200px] max-w-[260px] items-center gap-3 py-0.5">
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={() => {
          const a = audioRef.current;
          if (!a) return;
          const dur =
            Number.isFinite(a.duration) && a.duration > 0
              ? a.duration
              : totalSec || 1;
          setCurrentSec(a.currentTime);
          setProgress(Math.min(100, (a.currentTime / dur) * 100));
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentSec(0);
        }}
        onPause={() => setPlaying(false)}
      />

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void togglePlay();
        }}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 ${
          mine
            ? "bg-white/20 text-white hover:bg-white/30"
            : dark
            ? "bg-white/10 text-white hover:bg-white/15"
            : "bg-[#efe9de] text-[#4a4439] hover:bg-[#e6decb]"
        }`}
      >
        {loading ? (
          <Loader2 size={16} className="animate-spin" />
        ) : failed ? (
          <VolumeX size={16} />
        ) : playing ? (
          <Pause size={16} />
        ) : (
          <Play size={16} className="ml-0.5" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div
          role="slider"
          aria-label="Voice note progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            handleSeek((e.clientX - rect.left) / rect.width);
          }}
          className={`flex h-5 cursor-pointer items-center`}
        >
          <div
            className={`h-1.5 w-full overflow-hidden rounded-full ${
              mine
                ? "bg-white/25"
                : dark
                ? "bg-white/15"
                : "bg-[#e3dacb]"
            }`}
          >
            <div
              style={{ width: `${progress}%` }}
              className={`h-full rounded-full transition-[width] duration-100 ${
                mine ? "bg-white" : dark ? "bg-[#e0d6c5]" : "bg-[#5a5345]"
              }`}
            />
          </div>
        </div>
        <div
          className={`mt-0.5 flex justify-between text-[10px] tabular-nums ${
            mine
              ? "text-white/75"
              : dark
              ? "text-[#a49f94]"
              : "text-[#7d7567]"
          }`}
        >
          <span>{playing || currentSec > 0 ? fmtSec(currentSec) : "Voice note"}</span>
          <span>{totalSec > 0 ? fmtSec(totalSec) : ""}</span>
        </div>
      </div>
    </div>
  );
}
