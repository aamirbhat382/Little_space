"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { Check, EyeOff, Image as ImageIcon, Mic, Pencil, Send, Smile, Trash2, X } from "lucide-react";
import { EmojiPicker } from "@/components/EmojiPicker";
import { loadDraft, saveDraft } from "@/lib/storage";
import type { ChatMessage, ReplyRef, Role } from "@/lib/types";

interface ChatComposerProps {
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  accentClass: string;
  myRole: Role;
  partnerDisplay: string;
  draftStorageRoom?: string;
  replyingTo: ReplyRef | null;
  editingMessage: ChatMessage | null;
  uploadingMedia: boolean;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onTyping: () => void;
  onSendText: (text: string) => void;
  onSubmitEdit: (message: ChatMessage, nextText: string) => void;
  onPickImage: (file: File, caption: string, viewOnce: boolean) => void;
  onSendAudio: (bytes: Uint8Array, mime: string, durationSec: number) => void;
  onMediaPickerOpen: () => void;
  onMediaPickerClose: () => void;
  onMicError: (message: string) => void;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

export function ChatComposer({
  dark,
  panelClass,
  mutedClass,
  accentClass,
  myRole,
  partnerDisplay,
  draftStorageRoom,
  replyingTo,
  editingMessage,
  uploadingMedia,
  onCancelReply,
  onCancelEdit,
  onTyping,
  onSendText,
  onSubmitEdit,
  onPickImage,
  onSendAudio,
  onMediaPickerOpen,
  onMediaPickerClose,
  onMicError,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [pendingPhoto, setPendingPhoto] = useState<{
    file: File;
    previewUrl: string;
    caption: string;
    viewOnce: boolean;
  } | null>(null);

  const fileInputId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recStartedAtRef = useRef<number>(0);
  const recCancelledRef = useRef(false);
  const recTimerRef = useRef<number | null>(null);

  const cleanupRecording = () => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
    setRecSec(0);
  };

  useEffect(() => {
    if (!draftStorageRoom || editingMessage) return;
    const saved = loadDraft(draftStorageRoom);
    setDraft(saved);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) {
        autoResize(textareaRef.current);
      }
    });
  }, [draftStorageRoom, editingMessage]);

  useEffect(() => {
    if (editingMessage) {
      setDraft(editingMessage.text || "");
      window.requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          autoResize(textareaRef.current);
        }
      });
    }
  }, [editingMessage]);

  useEffect(() => {
    return () => {
      recCancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      cleanupRecording();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pendingPhoto) {
        URL.revokeObjectURL(pendingPhoto.previewUrl);
      }
    };
  }, [pendingPhoto]);

  function autoResize(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }

  function syncSelection(el: HTMLTextAreaElement) {
    selectionRef.current = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  }

  function handleChange(val: string) {
    setDraft(val);
    if (!editingMessage && draftStorageRoom) {
      saveDraft(draftStorageRoom, val);
    }
    if (textareaRef.current) {
      syncSelection(textareaRef.current);
      autoResize(textareaRef.current);
    }
    if (val.trim()) onTyping();
  }

  function submitText() {
    const trimmed = draft.trim();
    if (uploadingMedia) return;
    if (editingMessage) {
      if (editingMessage.msgType === "text" && !trimmed) return;
      setDraft("");
      setEmojiOpen(false);
      if (textareaRef.current) textareaRef.current.style.height = "auto";
      onSubmitEdit(editingMessage, trimmed);
      return;
    }
    if (!trimmed) return;
    setDraft("");
    if (draftStorageRoom) {
      saveDraft(draftStorageRoom, "");
    }
    setEmojiOpen(false);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onSendText(trimmed);
  }

  function toggleEmojiDrawer() {
    const isCoarsePointer =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    setEmojiOpen((open) => {
      const next = !open;
      if (next && isCoarsePointer) {
        if (textareaRef.current) syncSelection(textareaRef.current);
        textareaRef.current?.blur();
      } else if (!next && !isCoarsePointer) {
        window.requestAnimationFrame(() => textareaRef.current?.focus());
      }
      return next;
    });
  }

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    const isCoarsePointer =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(pointer: coarse)").matches);
    if (!el) {
      const next = draft + emoji;
      setDraft(next);
      if (!editingMessage && draftStorageRoom) saveDraft(draftStorageRoom, next);
      return;
    }
    const start = el.selectionStart ?? selectionRef.current.start ?? draft.length;
    const end = el.selectionEnd ?? selectionRef.current.end ?? draft.length;
    const nextValue = draft.slice(0, start) + emoji + draft.slice(end);
    const cursor = start + emoji.length;
    selectionRef.current = { start: cursor, end: cursor };
    setDraft(nextValue);
    if (!editingMessage && draftStorageRoom) {
      saveDraft(draftStorageRoom, nextValue);
    }
    window.requestAnimationFrame(() => {
      if (!isCoarsePointer) {
        el.focus();
        el.setSelectionRange(cursor, cursor);
      }
      autoResize(el);
    });
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    onMediaPickerClose();
    if (!file) return;
    if (pendingPhoto) {
      URL.revokeObjectURL(pendingPhoto.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    setEmojiOpen(false);
    setPendingPhoto({
      file,
      previewUrl,
      caption: draft.trim(),
      viewOnce: false,
    });
  }

  function cancelPendingPhoto() {
    if (!pendingPhoto) return;
    URL.revokeObjectURL(pendingPhoto.previewUrl);
    setPendingPhoto(null);
  }

  function sendPendingPhoto() {
    if (!pendingPhoto || uploadingMedia) return;
    const { file, previewUrl, caption, viewOnce } = pendingPhoto;
    setPendingPhoto(null);
    URL.revokeObjectURL(previewUrl);
    setDraft("");
    if (draftStorageRoom) saveDraft(draftStorageRoom, "");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onPickImage(file, caption.trim(), viewOnce);
  }

  async function startRecording() {
    if (recording || uploadingMedia) return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      onMicError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      setEmojiOpen(false);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recCancelledRef.current = false;
      recStartedAtRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const cancelled = recCancelledRef.current;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recStartedAtRef.current) / 1000)
        );
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const parts = [...chunksRef.current];
        cleanupRecording();

        if (cancelled || parts.length === 0) return;
        const blob = new Blob(parts, { type: finalMime });
        if (blob.size < 200) return;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        onSendAudio(bytes, finalMime, durationSec);
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      setRecSec(0);

      recTimerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - recStartedAtRef.current) / 1000);
        setRecSec(sec);
        if (sec >= 120 && recorderRef.current?.state === "recording") {
          recorderRef.current.stop();
        }
      }, 400);
    } catch {
      cleanupRecording();
      onMicError("Allow microphone permission to send voice notes.");
    }
  }

  function stopAndSendRecording() {
    if (!recorderRef.current || recorderRef.current.state === "inactive") return;
    recCancelledRef.current = false;
    recorderRef.current.stop();
  }

  function cancelRecording() {
    recCancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      cleanupRecording();
    }
  }

  const mm = String(Math.floor(recSec / 60));
  const ss = String(recSec % 60).padStart(2, "0");

  return (
    <div className="shrink-0 pt-1.5">
      {pendingPhoto && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between bg-black/92 p-4 text-white backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Preview photo before sending"
        >
          <div className="mx-auto flex w-full max-w-[640px] items-center justify-between">
            <button
              type="button"
              onClick={cancelPendingPhoto}
              aria-label="Cancel photo"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
            >
              <X size={20} />
            </button>
            <span className="font-display text-base font-medium">Preview photo</span>
            <label
              htmlFor={fileInputId}
              onPointerDown={onMediaPickerOpen}
              className="cursor-pointer rounded-full bg-white/12 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/22"
            >
              Replace
            </label>
          </div>

          <div className="mx-auto flex min-h-0 w-full max-w-[640px] flex-1 items-center justify-center py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pendingPhoto.previewUrl}
              alt="Photo preview before sending"
              className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </div>

          <div className="mx-auto w-full max-w-[640px] space-y-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {pendingPhoto.viewOnce && (
              <p className="text-center text-xs text-amber-200/90">
                View-once photo · Disappears after being opened once
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPendingPhoto();
              }}
              className="flex items-center gap-2"
            >
              <button
                type="button"
                aria-pressed={pendingPhoto.viewOnce}
                aria-label="Toggle view once"
                title="View once"
                onClick={() =>
                  setPendingPhoto((prev) =>
                    prev ? { ...prev, viewOnce: !prev.viewOnce } : null
                  )
                }
                className={`flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-medium transition ${
                  pendingPhoto.viewOnce
                    ? "border-amber-300 bg-amber-400/25 text-amber-100"
                    : "border-white/20 bg-white/10 text-white/85 hover:bg-white/20"
                }`}
              >
                <EyeOff size={15} />
                <span>1×</span>
              </button>
              <input
                type="text"
                value={pendingPhoto.caption}
                onChange={(e) =>
                  setPendingPhoto((prev) =>
                    prev ? { ...prev, caption: e.target.value } : null
                  )
                }
                maxLength={500}
                placeholder="Add a caption…"
                className="h-11 min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-4 text-sm text-white placeholder:text-white/55 outline-none focus:border-white/45"
              />
              <button
                type="submit"
                disabled={uploadingMedia}
                aria-label="Send photo now"
                className={`flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-sm font-medium transition active:scale-95 disabled:opacity-40 ${accentClass}`}
              >
                <Send size={16} />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {emojiOpen && (
        <EmojiPicker
          dark={dark}
          onSelect={insertEmoji}
          onClose={() => setEmojiOpen(false)}
        />
      )}

      {editingMessage && (
        <div
          className={`ls-fade-up mb-1.5 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs shadow-sm backdrop-blur-xl ${panelClass}`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                dark ? "bg-white/10" : "bg-black/5"
              }`}
            >
              <Pencil size={12} />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">Editing message</p>
              <p className={`truncate ${mutedClass}`}>
                {editingMessage.text || "Photo caption"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setDraft("");
              if (textareaRef.current) textareaRef.current.style.height = "auto";
              onCancelEdit();
            }}
            aria-label="Cancel edit"
            className={`flex h-8 w-8 items-center justify-center rounded-full hover:bg-black/5 ${mutedClass}`}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {!editingMessage && replyingTo && (
        <div
          className={`ls-fade-up mb-1.5 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs shadow-sm backdrop-blur-xl ${panelClass}`}
        >
          <div className="min-w-0 rounded-xl px-1">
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
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-black/5 ${mutedClass}`}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {recording ? (
        <div
          className={`flex items-center justify-between gap-3 rounded-[26px] border p-2 shadow-sm backdrop-blur-xl ${panelClass}`}
        >
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Cancel voice note"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-red-500 transition hover:bg-red-500/10"
          >
            <Trash2 size={18} />
          </button>
          <div className="flex items-center gap-3 text-sm font-medium">
            <div className="flex h-5 items-center gap-[3px]" aria-hidden="true">
              {[0, 120, 240, 80, 190].map((delay, i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${delay}ms` }}
                  className="ls-wave-bar h-4 w-[3px] rounded-full bg-red-500"
                />
              ))}
            </div>
            <span className="tabular-nums">
              {mm}:{ss}
            </span>
          </div>
          <button
            type="button"
            onClick={stopAndSendRecording}
            aria-label="Send voice note"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition active:scale-95 ${accentClass}`}
          >
            <Send size={17} />
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitText();
          }}
          className={`flex items-end gap-1 rounded-[26px] border p-1.5 shadow-[0_8px_28px_-14px_rgba(0,0,0,0.18)] backdrop-blur-xl transition-colors ${panelClass}`}
        >
          <button
            type="button"
            data-emoji-toggle="true"
            onClick={toggleEmojiDrawer}
            aria-label="Toggle emoji picker"
            aria-expanded={emojiOpen}
            className={`flex h-10 w-10 shrink-0 touch-manipulation items-center justify-center rounded-2xl transition-colors ${
              emojiOpen
                ? dark
                  ? "bg-white/15 text-white"
                  : "bg-[#ebe3d6] text-[#24211b]"
                : `${mutedClass} hover:bg-black/5`
            }`}
          >
            <Smile size={19} />
          </button>
          <label
            htmlFor={fileInputId}
            aria-label="Send photo"
            title="Send photo"
            className={`relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-2xl transition-colors hover:bg-black/5 ${mutedClass}`}
          >
            <ImageIcon size={18} />
            <input
              id={fileInputId}
              type="file"
              accept="image/*"
              onPointerDown={onMediaPickerOpen}
              onClick={onMediaPickerOpen}
              onChange={handleFileChange}
              className="absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => handleChange(e.target.value)}
            onFocus={() => setEmojiOpen(false)}
            onSelect={(e) => syncSelection(e.currentTarget)}
            onKeyUp={(e) => syncSelection(e.currentTarget)}
            onClick={(e) => syncSelection(e.currentTarget)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitText();
              }
            }}
            rows={1}
            maxLength={3000}
            placeholder={uploadingMedia ? "Encrypting…" : "Write a message…"}
            className={`max-h-[120px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-5 outline-none sm:text-[14.5px] ${
              dark
                ? "placeholder:text-[#847f76]"
                : "placeholder:text-[#9c9385]"
            }`}
          />
          {editingMessage ? (
            <button
              type="submit"
              disabled={uploadingMedia || (editingMessage.msgType === "text" && !draft.trim())}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition active:scale-95 disabled:opacity-40 ${accentClass}`}
              aria-label="Save edit"
            >
              <Check size={18} />
            </button>
          ) : draft.trim() ? (
            <button
              type="submit"
              disabled={uploadingMedia}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition active:scale-95 disabled:opacity-40 ${accentClass}`}
              aria-label="Send message"
            >
              <Send size={17} />
            </button>
          ) : (
            <button
              type="button"
              disabled={uploadingMedia}
              onClick={() => void startRecording()}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition active:scale-95 disabled:opacity-40 ${accentClass}`}
              aria-label="Record voice note"
            >
              <Mic size={18} />
            </button>
          )}
        </form>
      )}
    </div>
  );
}
