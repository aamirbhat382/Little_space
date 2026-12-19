"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Image as ImageIcon, Send, Smile, X } from "lucide-react";
import { EmojiPicker } from "@/components/EmojiPicker";
import type { ReplyRef, Role } from "@/lib/types";

interface ChatComposerProps {
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  myRole: Role;
  partnerDisplay: string;
  replyingTo: ReplyRef | null;
  uploadingMedia: boolean;
  onCancelReply: () => void;
  onTyping: () => void;
  onSendText: (text: string) => void;
  onPickImage: (file: File, caption: string) => void;
  onMediaPickerOpen: () => void;
}

export function ChatComposer({
  dark,
  panelClass,
  mutedClass,
  myRole,
  partnerDisplay,
  replyingTo,
  uploadingMedia,
  onCancelReply,
  onTyping,
  onSendText,
  onPickImage,
  onMediaPickerOpen,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function autoResize(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }

  function handleChange(val: string) {
    setDraft(val);
    if (textareaRef.current) autoResize(textareaRef.current);
    if (val.trim()) onTyping();
  }

  function submitText() {
    const trimmed = draft.trim();
    if (!trimmed || uploadingMedia) return;
    setDraft("");
    setEmojiOpen(false);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onSendText(trimmed);
  }

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const nextValue = draft.slice(0, start) + emoji + draft.slice(end);
    setDraft(nextValue);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + emoji.length;
      el.setSelectionRange(cursor, cursor);
      autoResize(el);
    });
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const caption = draft.trim();
    setDraft("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onPickImage(file, caption);
  }

  return (
    <div className="shrink-0 pt-1">
      {emojiOpen && (
        <EmojiPicker
          dark={dark}
          onSelect={insertEmoji}
          onClose={() => setEmojiOpen(false)}
        />
      )}

      {replyingTo && (
        <div
          className={`mb-1.5 flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${panelClass}`}
        >
          <div className="min-w-0 border-l-2 border-[#8c7d65] pl-2.5">
            <p className="font-semibold">
              Replying to{" "}
              {replyingTo.sender === myRole ? "yourself" : partnerDisplay}
            </p>
            <p className={`truncate ${mutedClass}`}>{replyingTo.preview}</p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancel reply"
            className={`p-1 ${mutedClass}`}
          >
            <X size={15} />
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitText();
        }}
        className={`flex items-end gap-1 rounded-2xl border p-1.5 ${panelClass}`}
      >
        <button
          type="button"
          data-emoji-toggle="true"
          onClick={() => setEmojiOpen((open) => !open)}
          aria-label="Toggle emoji picker"
          aria-expanded={emojiOpen}
          className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-xl ${
            emojiOpen
              ? dark
                ? "bg-[#45453e] text-white"
                : "bg-[#efe9de] text-[#292821]"
              : mutedClass
          }`}
        >
          <Smile size={19} />
        </button>
        <button
          type="button"
          disabled={uploadingMedia}
          onClick={() => {
            onMediaPickerOpen();
            fileInputRef.current?.click();
          }}
          aria-label="Send photo"
          className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-xl disabled:opacity-40 ${mutedClass}`}
        >
          <ImageIcon size={18} />
        </button>
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submitText();
            }
          }}
          rows={1}
          maxLength={3000}
          placeholder={uploadingMedia ? "Encrypting photo…" : "Message…"}
          className={`max-h-28 min-h-[40px] flex-1 resize-none bg-transparent px-1.5 py-2 text-sm leading-5 outline-none ${
            dark
              ? "placeholder:text-[#99968c]"
              : "placeholder:text-[#a19a8d]"
          }`}
        />
        <button
          type="submit"
          disabled={!draft.trim() || uploadingMedia}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#625b4d] text-white disabled:opacity-40"
          aria-label="Send message"
        >
          <Send size={17} />
        </button>
      </form>
    </div>
  );
}
