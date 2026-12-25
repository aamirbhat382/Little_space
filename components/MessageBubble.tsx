"use client";

import { memo, useEffect, useRef, useState, type TouchEvent } from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  MoreHorizontal,
  Pencil,
  Phone,
  PhoneMissed,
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

function renderMessageText(text: string, mine: boolean) {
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
            className={`underline underline-offset-2 break-all ${
              mine
                ? "text-white decoration-white/75 hover:decoration-white"
                : "text-sky-600 dark:text-sky-300 decoration-sky-500/60"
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
  myRole: Role;
  partnerDisplay: string;
  code: string;
  dark: boolean;
  theme: ChatTheme;
  mutedClass: string;
  menuOpen: boolean;
  highlighted?: boolean;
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
  onUnsend: (msg: ChatMessage) => void;
  onToggleMenu: (messageId: string | null) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  showDate,
  myRole,
  partnerDisplay,
  code,
  dark,
  theme,
  mutedClass,
  menuOpen,
  highlighted = false,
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
      <div>
        {showDate && (
          <div className="my-2 flex justify-center">
            <span
              className={`rounded-full px-3 py-0.5 text-[10px] ${
                dark
                  ? "bg-[#30312d] text-[#aaa79e]"
                  : "bg-[#ebe6dc] text-[#898477]"
              }`}
            >
              {formatDayLabel(message.createdAt)}
            </span>
          </div>
        )}
        <div className="flex justify-center py-1">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${
              dark
                ? "border-[#41413c] bg-[#2b2c29] text-[#cbc6bb]"
                : "border-[#e6dfd2] bg-[#fffdf8] text-[#5e584c]"
            }`}
          >
            {missed ? (
              <PhoneMissed size={13} className="text-red-500" />
            ) : message.callMeta?.callType === "video" ? (
              <Video size={13} />
            ) : (
              <Phone size={13} />
            )}
            <span>{message.text}</span>
            <span className={mutedClass}>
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
  const reactionEntries = message.reactions
    ? (Object.entries(message.reactions).filter(
        ([, emoji]) => Boolean(emoji)
      ) as Array<[Role, string]>)
    : [];

  const actionButton = (
    <button
      type="button"
      onClick={() => onToggleMenu(menuOpen ? null : message.id)}
      aria-label="Message actions"
      className={`mb-1 rounded-full p-1 transition-opacity ${
        menuOpen
          ? "opacity-100"
          : "opacity-40 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
      } ${mutedClass}`}
    >
      <MoreHorizontal size={14} />
    </button>
  );

  return (
    <div
      data-message-id={message.id}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {showDate && (
        <div className="my-2 flex justify-center">
          <span
            className={`rounded-full px-3 py-0.5 text-[10px] font-medium shadow-sm backdrop-blur-sm ${
              dark
                ? "bg-[#30312d]/85 text-[#aaa79e]"
                : "bg-white/80 text-[#7d7669]"
            }`}
          >
            {formatDayLabel(message.createdAt)}
          </span>
        </div>
      )}

      <div
        className={`relative group flex items-end gap-1.5 ${
          mine ? "justify-end" : "justify-start"
        } ${reactionEntries.length > 0 ? "mb-2" : ""}`}
      >
        {swipeX > 10 && (
          <span
            style={{ opacity: Math.min(1, swipeX / 40) }}
            className={`absolute left-1 top-1/2 -translate-y-1/2 rounded-full p-1.5 ${
              dark ? "bg-[#353631]" : "bg-[#ebe6dc]"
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
          className={`relative max-w-[82%] select-none sm:select-text rounded-2xl px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.07)] ${
            swipeX === 0 ? "transition-transform duration-150" : ""
          } ${
            highlighted ? "ring-2 ring-amber-400/80 ring-offset-1" : ""
          } ${
            mine
              ? `rounded-br-sm ${dark ? theme.myBubbleDark : theme.myBubbleLight}`
              : `rounded-bl-sm ${
                  dark ? theme.partnerBubbleDark : theme.partnerBubbleLight
                }`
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
              className={`mb-1.5 block w-full rounded-lg border-l-2 px-2.5 py-1 text-left text-[11px] transition active:opacity-75 ${
                mine
                  ? "border-white/50 bg-black/15 text-white/85 hover:bg-black/25"
                  : dark
                  ? "border-[#a89b84] bg-black/20 text-[#ccc7bc] hover:bg-black/30"
                  : "border-[#8c7d65] bg-[#f4efe6] text-[#5e584c] hover:bg-[#ebe3d5]"
              }`}
            >
              <span className="block font-semibold">
                {message.replyTo.sender === myRole ? "You" : partnerDisplay}
              </span>
              <span className="line-clamp-1">{message.replyTo.preview}</span>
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
                        ? "border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        : "border-amber-600/30 bg-amber-500/10 text-amber-900 hover:bg-amber-500/20"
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
              className={`whitespace-pre-wrap break-words leading-relaxed ${
                jumbo ? "text-3xl leading-snug" : "text-[14px]"
              }`}
            >
              {renderMessageText(message.text, mine)}
            </p>
          )}

          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
              mine ? "text-white/70" : mutedClass
            }`}
          >
            {message.editedAt && <span className="italic opacity-80">edited</span>}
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
                className="text-sky-300"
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
                className="inline-flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium text-red-200 underline"
              >
                <AlertCircle size={11} />
                <span>Failed · Retry</span>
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
              className={`absolute -bottom-3 ${
                mine ? "right-2" : "left-2"
              } flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-xs shadow-sm ${
                dark
                  ? "border-[#4a4b44] bg-[#2b2c29]"
                  : "border-[#e6dfd2] bg-[#fffdf8]"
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
          className={`mt-1.5 flex ${
            mine ? "justify-end" : "justify-start"
          }`}
        >
          <div
            className={`inline-flex flex-wrap items-center gap-1 rounded-2xl border px-2 py-1.5 shadow-md ${
              dark
                ? "border-[#41413c] bg-[#2b2c29]"
                : "border-[#e5ddd0] bg-[#fffdf8]"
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
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-base transition-transform active:scale-90 ${
                    active
                      ? dark
                        ? "bg-[#45453e]"
                        : "bg-[#ebe4d7]"
                      : "hover:bg-black/5"
                  }`}
                >
                  {emoji}
                </button>
              );
            })}
            <span className="mx-0.5 h-4 w-px bg-current opacity-15" />
            <button
              type="button"
              onClick={() => {
                triggerReply();
                onToggleMenu(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-black/5"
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
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-black/5"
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
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-black/5"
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
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-black/5"
                >
                  <Download size={12} /> Save
                </button>
              )}
            {onToggleStar && (
              <button
                type="button"
                onClick={() => {
                  onToggleStar(message);
                  onToggleMenu(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-black/5"
              >
                <Star
                  size={12}
                  className={message.starred ? "fill-amber-400 text-amber-400" : ""}
                />{" "}
                {message.starred ? "Saved" : "Save"}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onUnsend(message);
                onToggleMenu(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-red-500 hover:bg-red-500/10"
            >
              <Trash2 size={12} /> {mine ? "Unsend" : "Delete"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
