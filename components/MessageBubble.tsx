"use client";

import { memo } from "react";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Phone,
  PhoneMissed,
  Reply,
  Video,
} from "lucide-react";
import { EncryptedImage } from "@/components/EncryptedImage";
import type { ChatMessage, ReplyRef, Role } from "@/lib/types";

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

interface MessageBubbleProps {
  message: ChatMessage;
  showDate: boolean;
  myRole: Role;
  partnerDisplay: string;
  code: string;
  dark: boolean;
  mutedClass: string;
  cachedMediaUrl?: string;
  onCacheMediaUrl: (mediaId: string, url: string) => void;
  onPreviewImage: (url: string) => void;
  onReply: (ref: ReplyRef) => void;
  onRetry: (msg: ChatMessage) => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  showDate,
  myRole,
  partnerDisplay,
  code,
  dark,
  mutedClass,
  cachedMediaUrl,
  onCacheMediaUrl,
  onPreviewImage,
  onReply,
  onRetry,
}: MessageBubbleProps) {
  const mine = message.sender === myRole;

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

  const jumbo = message.msgType === "text" && isJumboEmoji(message.text);

  const replyButton = (
    <button
      type="button"
      onClick={() =>
        onReply({
          id: message.id,
          sender: message.sender,
          preview:
            message.msgType === "image"
              ? message.text || "Photo"
              : message.text.slice(0, 80),
        })
      }
      aria-label="Reply to message"
      className={`mb-1 rounded-full p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 ${mutedClass}`}
    >
      <Reply size={13} />
    </button>
  );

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
      <div
        className={`group flex items-end gap-1.5 ${
          mine ? "justify-end" : "justify-start"
        }`}
      >
        {mine && replyButton}

        <div
          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 ${
            mine
              ? "rounded-br-sm bg-[#5e584a] text-white"
              : dark
              ? "rounded-bl-sm bg-[#353631]"
              : "rounded-bl-sm border border-[#ebe5da] bg-white"
          }`}
        >
          {message.replyTo && (
            <div
              className={`mb-1.5 rounded-lg border-l-2 px-2.5 py-1 text-[11px] ${
                mine
                  ? "border-white/50 bg-black/15 text-white/85"
                  : dark
                  ? "border-[#a89b84] bg-black/20 text-[#ccc7bc]"
                  : "border-[#8c7d65] bg-[#f4efe6] text-[#5e584c]"
              }`}
            >
              <span className="block font-semibold">
                {message.replyTo.sender === myRole ? "You" : partnerDisplay}
              </span>
              <span className="line-clamp-1">{message.replyTo.preview}</span>
            </div>
          )}

          {message.msgType === "image" && message.media && (
            <div className="mb-1.5">
              <EncryptedImage
                code={code}
                attachment={message.media}
                cachedUrl={cachedMediaUrl}
                onCacheUrl={onCacheMediaUrl}
                onPreview={onPreviewImage}
                dark={dark}
              />
            </div>
          )}

          {message.text && (
            <p
              className={`whitespace-pre-wrap break-words leading-relaxed ${
                jumbo ? "text-3xl leading-snug" : "text-[14px]"
              }`}
            >
              {message.text}
            </p>
          )}

          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
              mine ? "text-white/70" : mutedClass
            }`}
          >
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
                onClick={() => onRetry(message)}
                className="inline-flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium text-red-200 underline"
              >
                <AlertCircle size={11} />
                <span>Failed · Retry</span>
              </button>
            )}
          </div>
        </div>

        {!mine && replyButton}
      </div>
    </div>
  );
});
