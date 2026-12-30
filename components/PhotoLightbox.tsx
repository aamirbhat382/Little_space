"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type TouchEvent,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ImageOff,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { downloadEncryptedImage } from "@/lib/transport";
import type { MediaAttachment } from "@/lib/types";

export interface LightboxItem {
  id: string;
  media: MediaAttachment;
  caption?: string;
  createdAt: number;
}

interface PhotoLightboxProps {
  code: string;
  items: LightboxItem[];
  initialMediaId: string;
  initialUrl?: string;
  getCachedUrl: (mediaId: string) => string | undefined;
  onCacheUrl: (mediaId: string, url: string) => void;
  onSave: (url: string, mime?: string) => void;
  onClose: () => void;
}

function formatPhotoDate(ts: number): string {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function PhotoLightbox({
  code,
  items,
  initialMediaId,
  initialUrl,
  getCachedUrl,
  onCacheUrl,
  onSave,
  onClose,
}: PhotoLightboxProps) {
  const initialIndex = Math.max(
    0,
    items.findIndex((it) => it.media.mediaId === initialMediaId)
  );
  const [index, setIndex] = useState(initialIndex);
  const [activeUrl, setActiveUrl] = useState<string | null>(
    initialUrl || getCachedUrl(items[initialIndex]?.media.mediaId || "") || null
  );
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  // Zoom / pan / swipe state
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const panStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null
  );
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);
  const lastTapRef = useRef(0);

  const activeItem = items[index] || items[0];
  const canPrev = index > 0;
  const canNext = index < items.length - 1;

  const resetTransform = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragX(0);
    setIsDragging(false);
  }, []);

  const goPrev = useCallback(() => {
    if (!canPrev) return;
    resetTransform();
    setIndex((i) => Math.max(0, i - 1));
  }, [canPrev, resetTransform]);

  const goNext = useCallback(() => {
    if (!canNext) return;
    resetTransform();
    setIndex((i) => Math.min(items.length - 1, i + 1));
  }, [canNext, items.length, resetTransform]);

  // Load current item URL (uses cache first, otherwise decrypts lazily)
  useEffect(() => {
    if (!activeItem) return;
    const mediaId = activeItem.media.mediaId;
    const cached = getCachedUrl(mediaId);
    if (cached) {
      setActiveUrl(cached);
      setLoading(false);
      setFailed(false);
      return;
    }

    let cancelled = false;
    setActiveUrl(null);
    setLoading(true);
    setFailed(false);

    downloadEncryptedImage(code, activeItem.media, false)
      .then((url) => {
        if (cancelled) return;
        onCacheUrl(mediaId, url);
        setActiveUrl(url);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeItem, code, getCachedUrl, onCacheUrl]);

  // Quietly warm adjacent photos so swiping feels instantaneous
  useEffect(() => {
    const neighbors = [items[index - 1], items[index + 1]].filter(
      Boolean
    ) as LightboxItem[];
    for (const n of neighbors) {
      if (getCachedUrl(n.media.mediaId)) continue;
      void downloadEncryptedImage(code, n.media, false)
        .then((url) => onCacheUrl(n.media.mediaId, url))
        .catch(() => undefined);
    }
  }, [code, getCachedUrl, index, items, onCacheUrl]);

  // Keyboard navigation on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, onClose]);

  function toggleZoom() {
    if (scale > 1.05) {
      resetTransform();
    } else {
      setScale(2.4);
      setOffset({ x: 0, y: 0 });
    }
  }

  function handleTouchStart(e: TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { dist: Math.hypot(dx, dy) || 1, scale };
      swipeStartRef.current = null;
      panStartRef.current = null;
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      if (scale > 1.05) {
        panStartRef.current = {
          x: t.clientX,
          y: t.clientY,
          ox: offset.x,
          oy: offset.y,
        };
      } else {
        swipeStartRef.current = { x: t.clientX, y: t.clientY };
        setIsDragging(true);
      }
    }
  }

  function handleTouchMove(e: TouchEvent<HTMLDivElement>) {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy) || 1;
      const next = Math.min(
        4,
        Math.max(1, pinchStartRef.current.scale * (dist / pinchStartRef.current.dist))
      );
      setScale(next);
      if (next <= 1.02) setOffset({ x: 0, y: 0 });
      return;
    }

    if (e.touches.length === 1 && panStartRef.current && scale > 1.05) {
      const t = e.touches[0];
      setOffset({
        x: panStartRef.current.ox + (t.clientX - panStartRef.current.x),
        y: panStartRef.current.oy + (t.clientY - panStartRef.current.y),
      });
      return;
    }

    if (e.touches.length === 1 && swipeStartRef.current && scale <= 1.05) {
      const t = e.touches[0];
      const dx = t.clientX - swipeStartRef.current.x;
      const dy = t.clientY - swipeStartRef.current.y;
      if (Math.abs(dx) > Math.abs(dy) * 0.9) {
        const damped =
          (dx > 0 && !canPrev) || (dx < 0 && !canNext) ? dx * 0.25 : dx;
        setDragX(damped);
      }
    }
  }

  function handleTouchEnd() {
    if (pinchStartRef.current) {
      pinchStartRef.current = null;
      if (scale < 1.1) resetTransform();
      return;
    }

    if (panStartRef.current) {
      panStartRef.current = null;
      return;
    }

    if (swipeStartRef.current) {
      const threshold = 60;
      if (dragX < -threshold && canNext) {
        goNext();
      } else if (dragX > threshold && canPrev) {
        goPrev();
      } else {
        setDragX(0);
      }
      setIsDragging(false);
      swipeStartRef.current = null;
    }
  }

  function handleImagePointerUp(e: PointerEvent<HTMLImageElement>) {
    if (e.pointerType === "mouse") return;
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      toggleZoom();
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  }

  if (!activeItem) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo gallery viewer"
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-black/95 text-white select-none"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="z-20 flex items-center justify-between gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5"
      >
        <div className="min-w-0">
          {items.length > 1 && (
            <p className="text-xs font-semibold tabular-nums text-white/90">
              {index + 1} / {items.length}
            </p>
          )}
          <p className="truncate text-[11px] text-white/60">
            {formatPhotoDate(activeItem.createdAt)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {activeUrl && (
            <>
              <button
                type="button"
                onClick={toggleZoom}
                aria-label={scale > 1.05 ? "Zoom out" : "Zoom in"}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22 active:scale-95"
              >
                {scale > 1.05 ? <ZoomOut size={17} /> : <ZoomIn size={17} />}
              </button>
              <button
                type="button"
                onClick={() => onSave(activeUrl, activeItem.media.mime)}
                aria-label="Save photo to phone"
                className="flex h-9 items-center gap-1.5 rounded-full bg-white/12 px-3.5 text-xs font-medium text-white transition hover:bg-white/22 active:scale-95"
              >
                <Download size={15} />
                <span className="hidden sm:inline">Save</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gallery viewer"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22 active:scale-95"
          >
            <X size={19} />
          </button>
        </div>
      </div>

      {/* Main Swipeable Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-2 touch-none sm:px-14"
      >
        {/* Desktop Prev / Next Arrows */}
        {canPrev && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous photo"
            className="absolute left-3 z-20 hidden h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95 sm:flex"
          >
            <ChevronLeft size={22} />
          </button>
        )}
        {canNext && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next photo"
            className="absolute right-3 z-20 hidden h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95 sm:flex"
          >
            <ChevronRight size={22} />
          </button>
        )}

        {loading ? (
          <div className="flex flex-col items-center gap-2 text-white/70">
            <Loader2 size={26} className="animate-spin" />
            <span className="text-xs">Decrypting photo…</span>
          </div>
        ) : failed || !activeUrl ? (
          <div className="flex flex-col items-center gap-2 text-white/60">
            <ImageOff size={28} />
            <span className="text-xs">Could not load this photo</span>
          </div>
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={activeUrl}
            alt={activeItem.caption || "Shared photo"}
            draggable={false}
            onPointerUp={handleImagePointerUp}
            onDoubleClick={toggleZoom}
            onError={() => setFailed(true)}
            style={{
              transform: `translate3d(${dragX + offset.x}px, ${offset.y}px, 0) scale(${scale})`,
              transition: isDragging || pinchStartRef.current ? "none" : "transform 180ms ease-out",
            }}
            className="max-h-[78dvh] max-w-full rounded-xl object-contain will-change-transform"
          />
        )}
      </div>

      {/* Bottom Caption & Swipe Hint */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="z-20 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2 text-center"
      >
        {activeItem.caption ? (
          <p className="mx-auto max-w-[540px] text-sm leading-snug text-white/92">
            {activeItem.caption}
          </p>
        ) : items.length > 1 ? (
          <p className="text-[11px] text-white/45">
            Swipe left or right · Double-tap to zoom
          </p>
        ) : (
          <p className="text-[11px] text-white/45">Double-tap or pinch to zoom</p>
        )}
      </div>
    </div>
  );
}
