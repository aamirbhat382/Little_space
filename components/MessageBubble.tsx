"use client";

import { memo, useEffect, useRef, useState, type TouchEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Phone,
  PhoneMissed,
  Pin,
  Reply,
  Star,
  Timer,
  Trash2,
  Video,
} from "lucide-react";
import { EncryptedAudio } from "@/components/EncryptedAudio";
import { EncryptedImage } from "@/components/EncryptedImage";
import type { ChatTheme } from "@/lib/chat-themes";
import type { ChatMessage, MediaAttachment, ReplyRef, Role } from "@/lib/types";

const QUICK_REACTIONS = ["❤️", "🥰", "😂", "🥹", "👍"];

function isJumboEmoji(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  if (/[\p{L}\p{N}]/u.test(trimmed)) return false;
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    const segments = Array.from(segmenter.segment(trimmed));
    return (
      segments.length >= 1 &&
      segments.length <= 3 &&
      segments.every((seg) => /\p{Extended_Pictographic}/u.test(seg.segment))
    );
  }
  return false;
}

function formatDayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

function previewForReply(message: ChatMessage): string {
  if (message.msgType === "image") {
    return message.media?.viewOnce ? "View-once photo" : message.text || "Photo";
  }
  if (message.msgType === "audio") return "Voice note";
  return message.text.slice(0, 80);
}

const URL_SPLIT_RE = /(https?:\/\/[^\s<>]+|www\.[^\s<>]+)/gi;

function extractFirstUrl(text: string): { href: string; host: string; path: string } | null {
  const match = text.match(URL_SPLIT_RE);
  if (!match || !match[0]) return null;
  const raw = match[0].replace(/[.,!?;:)]*$/, "");
  const href = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(href);
    const host = parsed.hostname.replace(/^www\./i, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname.slice(0, 48);
    return { href, host, path };
  } catch {
    return null;
  }
}

function renderMessageText(text: string, mine: boolean, dark: boolean) {
  const parts = text.split(URL_SPLIT_RE);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^(https?:\/\/|www\.)/i.test(part)) {
      const match = part.match(/^(.*?)([.,!?;:)]*)$/);
      const rawUrl = match?.[1] || part;
      const trailing = match?.[2] || "";
      const href = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      return (
        <span key={idx}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`break-all underline underline-offset-2 ${
              mine
                ? "text-white decoration-white/75 hover:decoration-white"
                : dark
                ? "text-sky-300 decoration-sky-400/60 hover:decoration-sky-300"
                : "text-sky-700 decoration-sky-600/50 hover:decoration-sky-700"
            }`}
          >
            {rawUrl}
          </a>
          {trailing}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

interface MessageBubbleProps {
  message: ChatMessage;
  showDate: boolean;
  groupedPrev?: boolean;
  groupedNext?: boolean;
  myRole: Role;
  partnerDisplay: string;
  code: string;
  dark: boolean;
  theme: ChatTheme;
  mutedClass: string;
  menuOpen: boolean;
  highlighted?: boolean;
  isPinned?: boolean;
  cachedMediaUrl?: string;
  onCacheMediaUrl: (mediaId: string, url: string) => void;
  onPreviewImage: (url: string, attachment?: MediaAttachment) => void;
  onOpenViewOnce: (msg: ChatMessage) => void;
  onSaveImage: (msg: ChatMessage, cachedUrl?: string) => void;
  onReply: (ref: ReplyRef) => void;
  onJumpToMessage?: (messageId: string) => void;
  onEdit: (msg: ChatMessage) => void;
  onRetry: (msg: ChatMessage) => void;
  onReact: (messageId: string, emoji: string) => void;
  onToggleStar?: (msg: ChatMessage) => void;
  onPin?: (msg: ChatMessage) => void;
  onUnsend: (msg: ChatMessage) => void;
  onToggleMenu: (messageId: string | null) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  showDate,
  groupedPrev = false,
  groupedNext = false,
  myRole,
  partnerDisplay,
  code,
  dark,
  theme,
  mutedClass,
  menuOpen,
  highlighted = false,
  isPinned = false,
  cachedMediaUrl,
  onCacheMediaUrl,
  onPreviewImage,
  onOpenViewOnce,
  onSaveImage,
  onReply,
  onJumpToMessage,
  onEdit,
  onRetry,
  onReact,
  onToggleStar,
  onPin,
  onUnsend,
  onToggleMenu,
}: MessageBubbleProps) {
  const mine = message.sender === myRole;
  const [swipeX, setSwipeX] = useState(0);
  const swipeXRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number; swiping: boolean } | null>(
    null
  );
  const lastTapRef = useRef<number>(0);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => clearLongPressTimer, []);

  if (message.msgType === "call") {
    const missed = message.callMeta?.outcome !== "completed";
    return (
      <div className="py-1">
        {showDate && (
          <div className="my-4 flex items-center justify-center gap-3">
            <span className={`h-px w-8 ${dark ? "bg-white/10" : "bg-black/10"}`} />
            <span className={`text-[11px] font-medium tracking-wide ${mutedClass}`}>
              {formatDayLabel(message.createdAt)}
            </span>
            <span className={`h-px w-8 ${dark ? "bg-white/10" : "bg-black/10"}`} />
          </div>
        )}
        <div className="flex justify-center py-1">
          <span
            className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-1.5 text-[11px] backdrop-blur-md ${
              dark
                ? "border-[#363732] bg-[#222320]/85 text-[#d4cec3]"
                : "border-[#e3dbce] bg-[#fffdf9]/85 text-[#544d41]"
            }`}
          >
            {missed ? (
              <PhoneMissed size={13} className="text-red-500" />
            ) : message.callMeta?.callType === "video" ? (
              <Video size={13} />
            ) : (
              <Phone size={13} />
            )}
            <span className="font-medium">{message.text}</span>
            <span className={`tabular-nums ${mutedClass}`}>
              ·{" "}
              {new Date(message.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          </span>
        </div>
      </div>
    );
  }

  const triggerReply = () => {
    onReply({
      id: message.id,
      sender: message.sender,
      preview: previewForReply(message),
    });
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY, swiping: false };
    longPressedRef.current = false;
    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressedRef.current = true;
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(12);
      }
      onToggleMenu(message.id);
    }, 420);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    const t = e.touches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);

    if (Math.abs(dx) > 8 || dy > 8) {
      clearLongPressTimer();
    }

    if (!start.swiping) {
      if (dx > 12 && dx > dy * 1.4) {
        start.swiping = true;
      } else if (dy > 12) {
        touchStartRef.current = null;
        return;
      }
    }

    if (start.swiping && dx > 0) {
      const nextX = Math.min(54, dx * 0.7);
      swipeXRef.current = nextX;
      setSwipeX(nextX);
    }
  };

  const handleTouchEnd = () => {
    clearLongPressTimer();
    if (swipeXRef.current >= 40) {
      triggerReply();
    }
    touchStartRef.current = null;
    swipeXRef.current = 0;
    setSwipeX(0);
  };

  const handleBubbleTap = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      onReact(message.id, "❤️");
    } else {
      lastTapRef.current = now;
    }
  };

  const jumbo = message.msgType === "text" && isJumboEmoji(message.text);
  const linkPreview =
    message.msgType === "text" && !jumbo && message.text
      ? extractFirstUrl(message.text)
      : null;
  const reactionEntries = message.reactions
    ? (Object.entries(message.reactions).filter(
        ([, emoji]) => Boolean(emoji)
      ) as Array<[Role, string]>)
    : [];

  const bubbleRadius = mine
    ? `${groupedPrev ? "rounded-tr-md" : "rounded-tr-[20px]"} ${
        groupedNext ? "rounded-br-md" : "rounded-br-[6px]"
      } rounded-l-[20px]`
    : `${groupedPrev ? "rounded-tl-md" : "rounded-tl-[20px]"} ${
        groupedNext ? "rounded-bl-md" : "rounded-bl-[6px]"
      } rounded-r-[20px]`;

  const actionButton = (
    <button
      type="button"
      onClick={() => onToggleMenu(menuOpen ? null : message.id)}
      aria-label="Message actions"
      className={`mb-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all duration-150 ${
        menuOpen
          ? dark
            ? "bg-white/10 opacity-100"
            : "bg-black/5 opacity-100"
          : "opacity-35 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      } ${mutedClass}`}
    >
      <MoreHorizontal size={15} />
    </button>
  );

  return (
    <div
      data-message-id={message.id}
      className={`ls-msg-in ${groupedPrev && !showDate ? "mt-1" : "mt-2.5"}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {showDate && (
        <div className="my-4 flex items-center justify-center gap-3">
          <span className={`h-px w-10 ${dark ? "bg-white/10" : "bg-black/10"}`} />
          <span
            className={`text-[11px] font-medium tracking-wide ${
              dark ? "text-[#b6afa2]" : "text-[#7a7163]"
            }`}
          >
            {formatDayLabel(message.createdAt)}
          </span>
          <span className={`h-px w-10 ${dark ? "bg-white/10" : "bg-black/10"}`} />
        </div>
      )}

      <div
        className={`group relative flex items-end gap-1.5 ${
          mine ? "justify-end" : "justify-start"
        } ${reactionEntries.length > 0 ? "mb-2.5" : ""}`}
      >
        {swipeX > 10 && (
          <span
            style={{ opacity: Math.min(1, swipeX / 40) }}
            className={`absolute left-1 top-1/2 -translate-y-1/2 rounded-full p-2 shadow-sm ${
              dark ? "bg-[#2e2f2b] text-[#eee9df]" : "bg-[#fffdf9] text-[#4e473b]"
            }`}
          >
            <Reply size={14} />
          </span>
        )}

        {mine && actionButton}

        <div
          style={
            swipeX > 0
              ? { transform: `translateX(${swipeX}px)` }
              : undefined
          }
          onClick={handleBubbleTap}
          onDoubleClick={() => onReact(message.id, "❤️")}
          onContextMenu={(e) => {
            e.preventDefault();
            onToggleMenu(menuOpen ? null : message.id);
          }}
          className={`relative max-w-[82%] select-none sm:max-w-[74%] sm:select-text ${bubbleRadius} ${
            jumbo
              ? "px-1 py-0.5"
              : `px-4 py-2.5 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.08)]`
          } ${swipeX === 0 ? "transition-transform duration-150" : ""} ${
            highlighted ? "ring-2 ring-amber-400/85 ring-offset-2 ring-offset-transparent" : ""
          } ${
            jumbo
              ? "bg-transparent"
              : mine
              ? dark
                ? theme.myBubbleDark
                : theme.myBubbleLight
              : dark
              ? theme.partnerBubbleDark
              : theme.partnerBubbleLight
          }`}
        >
          {message.replyTo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (message.replyTo?.id) {
                  onJumpToMessage?.(message.replyTo.id);
                }
              }}
              aria-label="Jump to replied message"
              className={`mb-2 block w-full rounded-xl px-3 py-1.5 text-left text-[11px] transition-colors ${
                mine
                  ? "bg-black/15 text-white/90 hover:bg-black/25"
                  : dark
                  ? "bg-white/[0.06] text-[#d5cfc4] hover:bg-white/[0.1]"
                  : "bg-[#f2ece2] text-[#534c40] hover:bg-[#eae2d5]"
              }`}
            >
              <span className="block font-semibold">
                {message.replyTo.sender === myRole ? "You" : partnerDisplay}
              </span>
              <span className="line-clamp-1 opacity-85">{message.replyTo.preview}</span>
            </button>
          )}

          {message.msgType === "image" && message.media && (
            <div className="mb-1.5">
              {message.media.viewOnce ? (
                message.viewedOnceAt ? (
                  <div
                    className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs italic opacity-80 ${
                      mine
                        ? "bg-white/15 text-white"
                        : dark
                        ? "bg-black/25 text-[#aaa79e]"
                        : "bg-black/5 text-[#787266]"
                    }`}
                  >
                    <EyeOff size={14} />
                    <span>Opened</span>
                  </div>
                ) : mine ? (
                  <div className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-xs font-medium text-white">
                    <EyeOff size={14} />
                    <span>Photo · View once</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenViewOnce(message);
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition active:scale-[0.98] ${
                      dark
                        ? "border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        : "border-amber-600/25 bg-amber-500/10 text-amber-900 hover:bg-amber-500/20"
                    }`}
                  >
                    <Eye size={15} />
                    <span>View-once photo · Tap to open</span>
                  </button>
                )
              ) : (
                <EncryptedImage
                  code={code}
                  attachment={message.media}
                  cachedUrl={cachedMediaUrl}
                  sending={message.status === "sending"}
                  deleteAfterLocalSave={!mine}
                  onCacheUrl={onCacheMediaUrl}
                  onPreview={onPreviewImage}
                  dark={dark}
                />
              )}
            </div>
          )}

          {message.msgType === "audio" && message.media && (
            <div className="mb-1">
              <EncryptedAudio
                code={code}
                attachment={message.media}
                cachedUrl={cachedMediaUrl}
                deleteAfterLocalSave={!mine}
                onCacheUrl={onCacheMediaUrl}
                mine={mine}
                dark={dark}
              />
            </div>
          )}

          {message.text && !(message.msgType === "image" && message.media?.viewOnce) && (
            <p
              className={`whitespace-pre-wrap break-words ${
                jumbo
                  ? "text-4xl leading-snug"
                  : "text-[14.5px] leading-[1.48]"
              }`}
            >
              {renderMessageText(message.text, mine, dark)}
            </p>
          )}

          {linkPreview && (
            <a
              href={linkPreview.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`mt-2 flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                mine
                  ? "bg-black/15 text-white hover:bg-black/25"
                  : dark
                  ? "bg-white/[0.06] text-[#e6e0d5] hover:bg-white/[0.1]"
                  : "bg-[#f2ece2] text-[#3a342a] hover:bg-[#e8e0d2]"
              }`}
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold">{linkPreview.host}</span>
                {linkPreview.path && (
                  <span className="block truncate text-[10px] opacity-75">
                    {linkPreview.path}
                  </span>
                )}
              </span>
              <ExternalLink size={13} className="shrink-0 opacity-70" />
            </a>
          )}

          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] tabular-nums ${
              jumbo
                ? mutedClass
                : mine
                ? "text-white/75"
                : mutedClass
            }`}
          >
            {message.editedAt && <span className="italic opacity-80">edited</span>}
            {isPinned && (
              <Pin
                size={10}
                className="opacity-85"
                aria-label="Pinned message"
              />
            )}
            {message.starred && (
              <Star
                size={10}
                className="fill-amber-300 text-amber-300"
                aria-label="Saved favorite"
              />
            )}
            {Boolean(message.expiresAt) && (
              <Timer size={10} className="opacity-75" aria-label="Disappearing message" />
            )}
            <span>
              {new Date(message.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
            {mine && message.status === "sending" && (
              <Clock size={11} aria-label="Sending" />
            )}
            {mine && message.status === "sent" && (
              <Check size={12} aria-label="Sent" />
            )}
            {mine && message.status === "delivered" && (
              <CheckCheck size={12} aria-label="Delivered" />
            )}
            {mine && message.status === "read" && (
              <CheckCheck
                size={12}
                className={jumbo ? "text-sky-500" : "text-sky-300"}
                aria-label="Read"
              />
            )}
            {mine && message.status === "failed" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetry(message);
                }}
                className="inline-flex items-center gap-1 rounded-md bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium text-red-100 underline"
              >
                <AlertCircle size={11} />
                <span>Retry</span>
              </button>
            )}
          </div>

          {reactionEntries.length > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const mineEmoji = message.reactions?.[myRole];
                if (mineEmoji) {
                  onReact(message.id, mineEmoji);
                } else {
                  onReact(message.id, reactionEntries[0][1]);
                }
              }}
              aria-label="Message reaction"
              className={`ls-react-pop absolute -bottom-3 ${
                mine ? "right-2" : "left-2"
              } flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-xs shadow-sm transition-transform hover:scale-105 ${
                dark
                  ? "border-[#3f403a] bg-[#242521]"
                  : "border-[#e3dbce] bg-[#fffdf9]"
              }`}
            >
              {reactionEntries.map(([r, emoji]) => (
                <span key={r}>{emoji}</span>
              ))}
            </button>
          )}
        </div>

        {!mine && actionButton}
      </div>

      {menuOpen && (
        <div
          className={`ls-menu-pop mt-1.5 flex ${
            mine ? "justify-end" : "justify-start"
          }`}
        >
          <div
            className={`inline-flex flex-wrap items-center gap-1 rounded-2xl border px-2.5 py-1.5 shadow-lg backdrop-blur-xl ${
              dark
                ? "border-[#3a3b35] bg-[#222320]/95 text-[#eee9df]"
                : "border-[#e3dbce] bg-[#fffdf9]/95 text-[#24211b]"
            }`}
          >
            {QUICK_REACTIONS.map((emoji) => {
              const active = message.reactions?.[myRole] === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(message.id, emoji);
                    onToggleMenu(null);
                  }}
                  aria-label={`React ${emoji}`}
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-base transition-transform hover:scale-110 active:scale-90 ${
                    active
                      ? dark
                        ? "bg-white/15"
                        : "bg-[#ebe3d6]"
                      : "hover:bg-black/5"
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
            <span className="mx-0.5 h-5 w-px bg-current opacity-15" />
            <button
              type="button"
              onClick={() => {
                triggerReply();
                onToggleMenu(null);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium hover:bg-black/5"
            >
              <Reply size={12} /> Reply
            </button>
            {message.text && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(message.text).catch(() => undefined);
                  onToggleMenu(null);
                }}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium hover:bg-black/5"
              >
                <Copy size={12} /> Copy
              </button>
            )}
            {mine && (message.msgType === "text" || message.msgType === "image") && (
              <button
                type="button"
                onClick={() => {
                  onEdit(message);
                  onToggleMenu(null);
                }}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium hover:bg-black/5"
              >
                <Pencil size={12} /> Edit
              </button>
            )}
            {message.msgType === "image" &&
              message.media &&
              !message.media.viewOnce && (
                <button
                  type="button"
                  onClick={() => {
                    onSaveImage(message, cachedMediaUrl);
                    onToggleMenu(null);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium hover:bg-black/5"
                >
                  <Download size={12} /> Save
                </button>
              )}
            {onPin && (
              <button
                type="button"
                onClick={() => {
                  onPin(message);
                  onToggleMenu(null);
                }}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium hover:bg-black/5"
              >
                <Pin size={12} className={isPinned ? "fill-current" : ""} />
                <span>{isPinned ? "Unpin" : "Pin"}</span>
              </button>
            )}
            {onToggleStar && (
              <button
                type="button"
                onClick={() => {
                  onToggleStar(message);
                  onToggleMenu(null);
                }}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium hover:bg-black/5"
              >
                <Star
                  size={12}
                  className={message.starred ? "fill-amber-400 text-amber-400" : ""}
                />
                <span>{message.starred ? "Saved" : "Star"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onUnsend(message);
                onToggleMenu(null);
              }}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-red-500 hover:bg-red-500/10"
            >
              <Trash2 size={12} /> {mine ? "Unsend" : "Delete"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
