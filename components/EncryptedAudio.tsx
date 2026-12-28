"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { EyeOff, Loader2, Mic, Pause, Play, RotateCcw } from "lucide-react";
import { downloadEncryptedMediaUrl } from "@/lib/transport";
import type { MediaAttachment } from "@/lib/types";

interface EncryptedAudioProps {
  code: string;
  attachment: MediaAttachment;
  cachedUrl?: string;
  deleteAfterLocalSave?: boolean;
  onCacheUrl: (mediaId: string, url: string) => void;
  onViewOnceFinished?: () => void;
  mine: boolean;
  dark: boolean;
}

const SPEEDS = [1, 1.5, 2] as const;

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function makeBars(seed: string, count = 30): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const raw = (Math.abs(h) % 100) / 100;
    // Gentle voice-like envelope so the waveform feels organic
    const env = 0.65 + 0.35 * Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    bars.push(Math.min(1, Math.max(0.22, (0.24 + raw * 0.76) * env)));
  }
  return bars;
}

export function EncryptedAudio({
  code,
  attachment,
  cachedUrl,
  deleteAfterLocalSave = false,
  onCacheUrl,
  onViewOnceFinished,
  mine,
  dark,
}: EncryptedAudioProps) {
  const [url, setUrl] = useState<string | null>(cachedUrl || null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(attachment.durationSec || 0);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const loadingPromiseRef = useRef<Promise<string | null> | null>(null);

  const bars = useMemo(() => makeBars(attachment.mediaId, 30), [attachment.mediaId]);

  useEffect(() => {
    if (cachedUrl) setUrl(cachedUrl);
  }, [cachedUrl]);

  useEffect(() => {
    if (attachment.durationSec && attachment.durationSec > 0) {
      setDurationSec(attachment.durationSec);
    }
  }, [attachment.durationSec]);

  // Preload non-viewOnce clips so tapping Play runs synchronously inside the user gesture (fixes silent/blocked iOS & mobile playback)
  useEffect(() => {
    if (attachment.viewOnce || url || cachedUrl) return;
    let cancelled = false;
    void (async () => {
      try {
        const loaded = await downloadEncryptedMediaUrl(
          code,
          attachment,
          deleteAfterLocalSave
        );
        if (cancelled) return;
        onCacheUrl(attachment.mediaId, loaded);
        setUrl(loaded);
      } catch {
        // Silent during passive preload; user will see retry when tapping play
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attachment, cachedUrl, code, deleteAfterLocalSave, onCacheUrl, url]);

  // Attach src eagerly once url is known so metadata loads & mobile Safari buffers properly
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !url) return;
    if (audio.src !== url) {
      audio.src = url;
      audio.load();
    }
  }, [url]);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  async function ensureLoaded(): Promise<string | null> {
    if (url) return url;
    if (loadingPromiseRef.current) return loadingPromiseRef.current;
    setLoading(true);
    setFailed(false);
    setErrorMsg(null);
    const promise = (async () => {
      try {
        const playUrl = await downloadEncryptedMediaUrl(
          code,
          attachment,
          deleteAfterLocalSave
        );
        if (!attachment.viewOnce) {
          onCacheUrl(attachment.mediaId, playUrl);
        }
        setUrl(playUrl);
        return playUrl;
      } catch {
        setFailed(true);
        setErrorMsg("Could not load audio");
        return null;
      } finally {
        setLoading(false);
        loadingPromiseRef.current = null;
      }
    })();
    loadingPromiseRef.current = promise;
    return promise;
  }

  async function togglePlay() {
    if (loading) return;
    const audio = audioRef.current;
    if (!audio) return;

    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }

    setFailed(false);
    setErrorMsg(null);

    // Use cached URL synchronously when already loaded to keep iOS/Android tap gesture intact
    const playUrl = url || (await ensureLoaded());
    if (!playUrl) return;

    if (audio.src !== playUrl) {
      audio.src = playUrl;
      audio.load();
    }
    audio.muted = false;
    audio.volume = 1;
    audio.playbackRate = SPEEDS[speedIdx];

    try {
      await audio.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
      setFailed(true);
      setErrorMsg("Audio unsupported — tap retry");
    }
  }

  function cycleSpeed() {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  }

  function seekByClientX(clientX: number) {
    const el = waveRef.current;
    const a = audioRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setProgress(frac * 100);
    const knownDur =
      a && Number.isFinite(a.duration) && a.duration > 0
        ? a.duration
        : durationSec;
    if (knownDur > 0) {
      setCurrentSec(frac * knownDur);
    }
    if (a && Number.isFinite(a.duration) && a.duration > 0) {
      a.currentTime = frac * a.duration;
    }
  }

  function handlePointerDown(e: PointerEvent<HTMLDivElement>) {
    e.stopPropagation();
    setScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    seekByClientX(e.clientX);
  }

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!scrubbing) return;
    e.stopPropagation();
    seekByClientX(e.clientX);
  }

  function handlePointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!scrubbing) return;
    e.stopPropagation();
    setScrubbing(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  }

  const speed = SPEEDS[speedIdx];
  const activeBarFloat = (progress / 100) * bars.length;

  return (
    <div className="flex w-[248px] max-w-[72vw] items-center gap-3 py-1 sm:w-[276px]">
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        onLoadedMetadata={() => {
          const a = audioRef.current;
          if (a && Number.isFinite(a.duration) && a.duration > 0) {
            setDurationSec(a.duration);
          }
        }}
        onPlaying={() => {
          setPlaying(true);
          setFailed(false);
          setErrorMsg(null);
        }}
        onTimeUpdate={() => {
          if (scrubbing) return;
          const a = audioRef.current;
          if (!a) return;
          const dur =
            Number.isFinite(a.duration) && a.duration > 0
              ? a.duration
              : durationSec || 1;
          setCurrentSec(a.currentTime);
          setProgress(Math.min(100, (a.currentTime / dur) * 100));
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentSec(0);
          if (attachment.viewOnce && onViewOnceFinished) {
            onViewOnceFinished();
          }
        }}
        onError={() => {
          setPlaying(false);
          setFailed(true);
          setErrorMsg("Format not supported here");
        }}
        onPause={() => setPlaying(false)}
      />

      {/* Crisp Circular Play/Pause Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void togglePlay();
        }}
        aria-label={
          failed
            ? "Retry voice note"
            : playing
            ? "Pause voice note"
            : "Play voice note"
        }
        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition-all active:scale-90 ${
          mine
            ? "bg-white text-[#2f2b24] hover:bg-white/95"
            : dark
            ? "bg-[#f0ebe2] text-[#1c1d1a] hover:bg-white"
            : "bg-[#2e2a23] text-[#fdfbf7] hover:bg-[#1f1c17]"
        }`}
      >
        {loading ? (
          <Loader2 size={18} className="animate-spin" />
        ) : failed ? (
          <RotateCcw size={17} />
        ) : playing ? (
          <Pause size={17} className="fill-current" />
        ) : (
          <Play size={17} className="ml-0.5 fill-current" />
        )}
      </button>

      {/* Waveform Scrubber + Metadata */}
      <div className="min-w-0 flex-1">
        <div
          ref={waveRef}
          role="slider"
          aria-label="Voice note progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={(e) => e.stopPropagation()}
          className="relative flex h-7 cursor-pointer touch-none items-center gap-[2.5px]"
        >
          {bars.map((h, i) => {
            const filled = i < activeBarFloat;
            const barHeight = Math.round(5 + h * 20);
            return (
              <span
                key={i}
                style={{ height: `${barHeight}px` }}
                className={`w-[3px] flex-1 rounded-full transition-all duration-150 ${
                  loading ? "animate-pulse opacity-60" : ""
                } ${
                  filled
                    ? mine
                      ? "bg-white"
                      : dark
                      ? "bg-[#f0ebe2]"
                      : "bg-[#2e2a23]"
                    : mine
                    ? "bg-white/32"
                    : dark
                    ? "bg-white/18"
                    : "bg-[#cfc5b5]"
                }`}
              />
            );
          })}
          {/* Subtle playhead dot */}
          {progress > 0 && (
            <span
              aria-hidden="true"
              style={{ left: `calc(${Math.min(98, Math.max(2, progress))}% - 5px)` }}
              className={`pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full shadow-sm transition-[transform] ${
                scrubbing ? "scale-125" : "scale-100"
              } ${
                mine
                  ? "bg-white"
                  : dark
                  ? "bg-[#f0ebe2]"
                  : "bg-[#2e2a23]"
              }`}
            />
          )}
        </div>

        <div
          className={`mt-0.5 flex items-center justify-between text-[10.5px] leading-none tabular-nums ${
            mine
              ? "text-white/82"
              : dark
              ? "text-[#b1aba0]"
              : "text-[#746c5f]"
          }`}
        >
          <span className="inline-flex items-center gap-1">
            {failed ? (
              <span className={mine ? "text-red-100" : "text-red-400"}>
                {errorMsg || "Tap play to retry"}
              </span>
            ) : (
              <>
                {attachment.viewOnce ? (
                  <EyeOff size={10} className="text-amber-400" />
                ) : (
                  <Mic size={10} className="opacity-75" />
                )}
                <span>
                  {playing || currentSec > 0
                    ? `${fmtSec(currentSec)}${durationSec > 0 ? ` / ${fmtSec(durationSec)}` : ""}`
                    : durationSec > 0
                    ? fmtSec(durationSec)
                    : "Voice note"}
                  {attachment.viewOnce ? " · 1×" : ""}
                </span>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              cycleSpeed();
            }}
            aria-label={`Playback speed ${speed}x`}
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition active:scale-90 ${
              speed > 1
                ? mine
                  ? "bg-white text-[#2f2b24]"
                  : dark
                  ? "bg-[#f0ebe2] text-[#1c1d1a]"
                  : "bg-[#2e2a23] text-white"
                : mine
                ? "bg-white/18 text-white hover:bg-white/28"
                : dark
                ? "bg-white/10 text-[#ebe5d9] hover:bg-white/18"
                : "bg-black/[0.06] text-[#4e473b] hover:bg-black/10"
            }`}
          >
            {speed}×
          </button>
        </div>
      </div>
    </div>
  );
}
