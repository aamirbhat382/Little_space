"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import {
  Check,
  EyeOff,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Smile,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { EmojiPicker } from "@/components/EmojiPicker";
import { formatStickerToken } from "@/lib/emoji-stickers";
import { formatMediaSize, readVideoMetadata } from "@/lib/image-utils";
import { loadDraft, saveDraft } from "@/lib/storage";
import {
  MAX_ENCRYPTED_FILE_BYTES,
  MAX_ENCRYPTED_VIDEO_BYTES,
} from "@/lib/transport";
import {
  canCompressVideoInBrowser,
  compressVideoClientSide,
} from "@/lib/video-compress";
import type { ChatMessage, ReplyRef, Role } from "@/lib/types";

export interface PendingMediaItem {
  id: string;
  kind: "image" | "video";
  file: File;
  previewUrl: string;
  durationSec?: number;
  width?: number;
  height?: number;
}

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
  enterToSend?: boolean;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onTyping: () => void;
  onSendText: (text: string) => void;
  onSubmitEdit: (message: ChatMessage, nextText: string) => void;
  onPickImages: (
    files: File[],
    caption: string,
    viewOnce: boolean,
    hd: boolean
  ) => void;
  onPickVideo: (
    file: File,
    caption: string,
    meta: {
      durationSec: number;
      width: number;
      height: number;
      isRound?: boolean;
      viewOnce?: boolean;
    }
  ) => void;
  onPickFile: (file: File, caption: string) => void;
  onSendAudio: (
    bytes: Uint8Array,
    mime: string,
    durationSec: number,
    viewOnce?: boolean
  ) => void;
  onMediaPickerOpen: () => void;
  onMediaPickerClose: () => void;
  onMicError: (message: string) => void;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  // Prefer MP4/AAC first so voice notes play natively on BOTH iOS Safari and Android Chrome
  const candidates = [
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser quirks
    }
  }
  return "";
}

const VIDEO_EXT_RE = /\.(mp4|mov|m4v|webm|mkv|3gp|avi)$/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|heif|bmp|avif)$/i;

function inferImageMimeFromFile(rawFile: File): string {
  if (rawFile.type && rawFile.type.startsWith("image/")) return rawFile.type;
  const lower = (rawFile.name || "").toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".heic")) return "image/heic";
  if (lower.endsWith(".heif")) return "image/heif";
  if (lower.endsWith(".avif")) return "image/avif";
  return "image/jpeg";
}

function readViaFileReader(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error("Empty FileReader result"));
      }
    };
    reader.onerror = () => reject(reader.error || new Error("FileReader failed"));
    reader.onabort = () => reject(new Error("FileReader aborted"));
    reader.readAsArrayBuffer(file);
  });
}

async function snapshotFileSafely(
  rawFile: File,
  fallbackMime: string,
  fallbackName: string
): Promise<File> {
  let buffer: ArrayBuffer | null = null;
  if (typeof rawFile.arrayBuffer === "function") {
    try {
      const b = await rawFile.arrayBuffer();
      if (b && b.byteLength > 0) buffer = b;
    } catch {
      buffer = null;
    }
  }
  if (!buffer && typeof FileReader !== "undefined") {
    try {
      const b = await readViaFileReader(rawFile);
      if (b && b.byteLength > 0) buffer = b;
    } catch {
      buffer = null;
    }
  }
  if (buffer) {
    return new File([buffer], rawFile.name || fallbackName, {
      type: fallbackMime,
      lastModified: rawFile.lastModified || Date.now(),
    });
  }
  // Keep original File object as last resort instead of silently dropping it
  return rawFile;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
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
  enterToSend = false,
  onCancelReply,
  onCancelEdit,
  onTyping,
  onSendText,
  onSubmitEdit,
  onPickImages,
  onPickVideo,
  onPickFile,
  onSendAudio,
  onMediaPickerOpen,
  onMediaPickerClose,
  onMicError,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);

  // Voice recording state: idle -> recording/paused -> review
  const [recState, setRecState] = useState<"idle" | "recording" | "paused" | "review">("idle");
  const [recSec, setRecSec] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(14).fill(0.18));
  const [reviewAudio, setReviewAudio] = useState<{
    url: string;
    bytes: Uint8Array;
    mime: string;
    durationSec: number;
  } | null>(null);
  const [reviewPlaying, setReviewPlaying] = useState(false);
  const [reviewViewOnce, setReviewViewOnce] = useState(false);

  // Media preview modal state (multi-photo OR single video)
  const [pendingItems, setPendingItems] = useState<PendingMediaItem[]>([]);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [pendingCaption, setPendingCaption] = useState("");
  const [pendingViewOnce, setPendingViewOnce] = useState(false);
  const [pendingHd, setPendingHd] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFileCaption, setPendingFileCaption] = useState("");
  const [compressVideo, setCompressVideo] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [compressPct, setCompressPct] = useState(0);
  const [compressSupported, setCompressSupported] = useState(false);

  const fileInputId = useId();
  const attachFileInputId = useId();
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const attachFileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const reviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const selectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const compressAbortRef = useRef<AbortController | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recAccumMsRef = useRef(0);
  const recResumeAtRef = useRef(0);
  const recActionRef = useRef<"review" | "send" | "cancel">("review");
  const recTimerRef = useRef<number | null>(null);

  const stopWaveformLoop = () => {
    if (analyserRafRef.current !== null) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  };

  const cleanupStreams = () => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    stopWaveformLoop();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    chunksRef.current = [];
  };

  const clearReviewAudio = () => {
    setReviewAudio((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setReviewPlaying(false);
    setReviewViewOnce(false);
    setRecSec(0);
    setRecState("idle");
  };

  useEffect(() => {
    setCompressSupported(canCompressVideoInBrowser());
  }, []);

  useEffect(() => {
    if (!draftStorageRoom || editingMessage) return;
    const saved = loadDraft(draftStorageRoom);
    setDraft(saved);
    window.requestAnimationFrame(() => {
      if (textareaRef.current) autoResize(textareaRef.current);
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
      compressAbortRef.current?.abort();
      recActionRef.current = "cancel";
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      cleanupStreams();
    };
  }, []);

  useEffect(() => {
    return () => {
      pendingItems.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
    // Cleanup only on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function autoResize(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 124)}px`;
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
    if (draftStorageRoom) saveDraft(draftStorageRoom, "");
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

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const fileList = input.files ? Array.from(input.files) : [];
    onMediaPickerClose();
    if (fileList.length === 0) {
      window.setTimeout(() => {
        try {
          input.value = "";
        } catch {
          // Ignore
        }
      }, 0);
      return;
    }

    setEmojiOpen(false);
    const videoFile = fileList.find(
      (f) => f.type.startsWith("video/") || (!f.type && VIDEO_EXT_RE.test(f.name || ""))
    );

    if (videoFile) {
      // Single video preview mode
      pendingItems.forEach((it) => URL.revokeObjectURL(it.previewUrl));
      const previewUrl = URL.createObjectURL(videoFile);
      const itemId = crypto.randomUUID();
      setPendingItems([
        {
          id: itemId,
          kind: "video",
          file: videoFile,
          previewUrl,
        },
      ]);
      setActivePreviewIdx(0);
      setPendingCaption(draft.trim());
      setPendingViewOnce(false);
      setCompressVideo(
        videoFile.size > 10 * 1024 * 1024 && canCompressVideoInBrowser()
      );
      window.setTimeout(() => {
        try {
          input.value = "";
        } catch {
          // Ignore
        }
      }, 0);
      const meta = await readVideoMetadata(videoFile);
      setPendingItems((prev) =>
        prev.map((p) => (p.id === itemId ? { ...p, ...meta } : p))
      );
      return;
    }

    // One or multiple photos (append up to 8 if modal already open with images)
    const imageFiles = fileList.filter(
      (f) =>
        f.type.startsWith("image/") ||
        !f.type ||
        IMAGE_EXT_RE.test(f.name || "")
    );
    if (imageFiles.length === 0) {
      window.setTimeout(() => {
        try {
          input.value = "";
        } catch {
          // Ignore
        }
      }, 0);
      onMicError("Couldn't recognize that photo — try the paperclip icon instead.");
      return;
    }

    // Snapshot photo bytes into RAM (with FileReader fallback) BEFORE clearing input.value
    // so Android ContentResolver URIs never expire before Send. If reading fails on a quirky
    // OEM gallery, keep the original File object instead of dropping it.
    const adding: PendingMediaItem[] = [];
    for (const rawFile of imageFiles.slice(0, 8)) {
      const inferredMime = inferImageMimeFromFile(rawFile);
      const safeName = rawFile.name || `photo-${Date.now()}.jpg`;
      const stableFile = await snapshotFileSafely(rawFile, inferredMime, safeName);
      if (stableFile.size === 0 && rawFile.size === 0) continue;
      let previewUrl = "";
      try {
        previewUrl = URL.createObjectURL(stableFile);
      } catch {
        continue;
      }
      adding.push({
        id: crypto.randomUUID(),
        kind: "image",
        file: stableFile,
        previewUrl,
      });
    }

    // Safe to clear input now that all selected image bytes are buffered in memory
    try {
      input.value = "";
    } catch {
      // Ignore
    }

    if (adding.length === 0) {
      onMicError(
        "Couldn't load that photo — try the paperclip icon or pick from Downloads/Files."
      );
      return;
    }

    setPendingItems((prev) => {
      const existingImages = prev.filter((p) => p.kind === "image");
      if (existingImages.length > 0) {
        const merged = [...existingImages, ...adding].slice(0, 8);
        setActivePreviewIdx(merged.length - 1);
        return merged;
      }
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setActivePreviewIdx(0);
      setPendingCaption(draft.trim());
      setPendingViewOnce(false);
      return adding;
    });
  }

  function removePendingItem(id: string) {
    setPendingItems((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((p) => p.id !== id);
      setActivePreviewIdx((idx) => Math.max(0, Math.min(idx, next.length - 1)));
      return next;
    });
  }

  function cancelAllPending() {
    if (compressAbortRef.current) {
      compressAbortRef.current.abort();
      compressAbortRef.current = null;
    }
    setCompressing(false);
    setCompressPct(0);
    setCompressVideo(false);
    pendingItems.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPendingItems([]);
    setPendingCaption("");
    setPendingViewOnce(false);
    setActivePreviewIdx(0);
  }

  async function sendAllPending() {
    if (pendingItems.length === 0 || uploadingMedia || compressing) return;
    const activeVideo = pendingItems.find((p) => p.kind === "video");
    const caption = pendingCaption.trim();

    if (activeVideo) {
      let fileToSend = activeVideo.file;
      let width = activeVideo.width || 0;
      let height = activeVideo.height || 0;
      let durationSec = activeVideo.durationSec || 0;
      const viewOnce = pendingViewOnce;

      if (compressVideo && compressSupported) {
        const controller = new AbortController();
        compressAbortRef.current = controller;
        setCompressing(true);
        setCompressPct(2);
        try {
          const result = await compressVideoClientSide(
            activeVideo.file,
            (pct) => setCompressPct(pct),
            controller.signal
          );
          if (controller.signal.aborted) {
            return;
          }
          if (result.compressed) {
            fileToSend = result.file;
            if (result.width > 0) width = result.width;
            if (result.height > 0) height = result.height;
            if (result.durationSec > 0) durationSec = result.durationSec;
          }
        } catch {
          if (controller.signal.aborted) return;
        } finally {
          if (compressAbortRef.current === controller) {
            compressAbortRef.current = null;
          }
          setCompressing(false);
          setCompressPct(0);
        }
      }

      if (fileToSend.size > MAX_ENCRYPTED_VIDEO_BYTES) {
        onMicError("Video exceeds 34 MB limit — trim it slightly and retry.");
        return;
      }

      const meta = { durationSec, width, height, viewOnce };
      cancelAllPending();
      setDraft("");
      if (draftStorageRoom) saveDraft(draftStorageRoom, "");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
      onPickVideo(fileToSend, caption, meta);
      return;
    }

    const files = pendingItems.map((p) => p.file);
    const viewOnce = pendingViewOnce && files.length === 1;
    const hd = pendingHd;
    cancelAllPending();
    setDraft("");
    if (draftStorageRoom) saveDraft(draftStorageRoom, "");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onPickImages(files, caption, viewOnce, hd);
  }

  async function handleGenericFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const rawFile = input.files?.[0] || null;
    onMediaPickerClose();
    if (!rawFile) {
      try {
        input.value = "";
      } catch {
        // Ignore
      }
      return;
    }
    setEmojiOpen(false);
    if (rawFile.size === 0) {
      try {
        input.value = "";
      } catch {
        // Ignore
      }
      onMicError("That file appears to be empty.");
      return;
    }

    const isImage =
      rawFile.type.startsWith("image/") || IMAGE_EXT_RE.test(rawFile.name || "");
    const isVideo =
      rawFile.type.startsWith("video/") || VIDEO_EXT_RE.test(rawFile.name || "");

    // Route photos picked via Paperclip straight into the Photo preview modal
    if (isImage) {
      const inferredMime = inferImageMimeFromFile(rawFile);
      const stableFile = await snapshotFileSafely(
        rawFile,
        inferredMime,
        rawFile.name || `photo-${Date.now()}.jpg`
      );
      try {
        input.value = "";
      } catch {
        // Ignore
      }
      pendingItems.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPendingItems([
        {
          id: crypto.randomUUID(),
          kind: "image",
          file: stableFile,
          previewUrl: URL.createObjectURL(stableFile),
        },
      ]);
      setActivePreviewIdx(0);
      setPendingCaption(draft.trim());
      setPendingViewOnce(false);
      return;
    }

    // Route videos picked via Paperclip straight into the Video preview modal
    if (isVideo) {
      const previewUrl = URL.createObjectURL(rawFile);
      const itemId = crypto.randomUUID();
      try {
        input.value = "";
      } catch {
        // Ignore
      }
      pendingItems.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPendingItems([
        {
          id: itemId,
          kind: "video",
          file: rawFile,
          previewUrl,
        },
      ]);
      setActivePreviewIdx(0);
      setPendingCaption(draft.trim());
      setPendingViewOnce(false);
      setCompressVideo(
        rawFile.size > 10 * 1024 * 1024 && canCompressVideoInBrowser()
      );
      const meta = await readVideoMetadata(rawFile);
      setPendingItems((prev) =>
        prev.map((p) => (p.id === itemId ? { ...p, ...meta } : p))
      );
      return;
    }

    let fileToUse: File = rawFile;
    if (rawFile.size <= 16 * 1024 * 1024) {
      fileToUse = await snapshotFileSafely(
        rawFile,
        rawFile.type || "application/octet-stream",
        rawFile.name || "shared-file"
      );
    }

    try {
      input.value = "";
    } catch {
      // Ignore
    }
    setPendingFile(fileToUse);
    setPendingFileCaption(draft.trim());
  }

  function cancelPendingFile() {
    setPendingFile(null);
    setPendingFileCaption("");
  }

  function sendPendingFile() {
    if (!pendingFile || uploadingMedia) return;
    if (pendingFile.size > MAX_ENCRYPTED_FILE_BYTES) {
      onMicError("File exceeds 34 MB limit — compress or pick a smaller file.");
      return;
    }
    const file = pendingFile;
    const caption = pendingFileCaption.trim();
    cancelPendingFile();
    setDraft("");
    if (draftStorageRoom) saveDraft(draftStorageRoom, "");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onPickFile(file, caption);
  }

  const startAnalyser = (stream: MediaStream) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!recorderRef.current || recorderRef.current.state !== "recording") {
          analyserRafRef.current = requestAnimationFrame(tick);
          return;
        }
        analyser.getByteFrequencyData(buf);
        const bars: number[] = [];
        for (let i = 0; i < 14; i++) {
          const val = buf[Math.min(buf.length - 1, i + 1)] || 0;
          bars.push(Math.max(0.16, Math.min(1, val / 180)));
        }
        setLevels(bars);
        analyserRafRef.current = requestAnimationFrame(tick);
      };
      analyserRafRef.current = requestAnimationFrame(tick);
    } catch {
      // Waveform gracefully stays flat if AudioContext fails
    }
  };

  async function startRecording() {
    if (recState !== "idle" || uploadingMedia) return;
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
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickSupportedAudioMime();
      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 })
          : new MediaRecorder(stream);
      } catch {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      }

      chunksRef.current = [];
      recAccumMsRef.current = 0;
      recResumeAtRef.current = Date.now();
      recActionRef.current = "review";

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const action = recActionRef.current;
        const elapsedMs =
          recAccumMsRef.current +
          (recResumeAtRef.current > 0 ? Date.now() - recResumeAtRef.current : 0);
        const durationSec = Math.max(1, Math.round(elapsedMs / 1000));
        const finalMime = recorder.mimeType || mimeType || "audio/webm";
        const parts = [...chunksRef.current];
        cleanupStreams();

        if (action === "cancel" || parts.length === 0) {
          setRecState("idle");
          setRecSec(0);
          return;
        }
        const blob = new Blob(parts, { type: finalMime });
        if (blob.size < 200) {
          setRecState("idle");
          setRecSec(0);
          return;
        }
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (action === "send") {
          setRecState("idle");
          setRecSec(0);
          onSendAudio(bytes, finalMime, durationSec);
        } else {
          const url = URL.createObjectURL(blob);
          setReviewAudio({ url, bytes, mime: finalMime, durationSec });
          setRecSec(durationSec);
          setRecState("review");
        }
      };

      recorderRef.current = recorder;
      // Larger timeslice (1000ms) yields cleaner headers on mobile Safari & Chrome
      recorder.start(1000);
      setRecState("recording");
      setRecSec(0);
      startAnalyser(stream);

      recTimerRef.current = window.setInterval(() => {
        if (recorderRef.current?.state !== "recording") return;
        const totalMs = recAccumMsRef.current + (Date.now() - recResumeAtRef.current);
        const sec = Math.floor(totalMs / 1000);
        setRecSec(sec);
        if (sec >= 300) {
          recActionRef.current = "review";
          recorderRef.current.stop();
        }
      }, 250);
    } catch {
      cleanupStreams();
      setRecState("idle");
      onMicError("Allow microphone permission to send voice notes.");
    }
  }

  function togglePauseRecording() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === "recording" && typeof rec.pause === "function") {
      rec.pause();
      recAccumMsRef.current += Date.now() - recResumeAtRef.current;
      recResumeAtRef.current = 0;
      setRecState("paused");
    } else if (rec.state === "paused" && typeof rec.resume === "function") {
      rec.resume();
      recResumeAtRef.current = Date.now();
      setRecState("recording");
    }
  }

  function finishToReview() {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    recActionRef.current = "review";
    if (rec.state === "paused") recResumeAtRef.current = 0;
    rec.stop();
  }

  function stopAndSendRecording() {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    recActionRef.current = "send";
    if (rec.state === "paused") recResumeAtRef.current = 0;
    rec.stop();
  }

  function cancelRecording() {
    if (recState === "review") {
      clearReviewAudio();
      return;
    }
    recActionRef.current = "cancel";
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      cleanupStreams();
      setRecState("idle");
      setRecSec(0);
    }
  }

  function sendReviewedAudio() {
    if (!reviewAudio || uploadingMedia) return;
    const { bytes, mime, durationSec } = reviewAudio;
    const viewOnce = reviewViewOnce;
    clearReviewAudio();
    onSendAudio(bytes, mime, durationSec, viewOnce);
  }

  function toggleReviewPlayback() {
    const a = reviewAudioRef.current;
    if (!a || !reviewAudio) return;
    if (a.src !== reviewAudio.url) {
      a.src = reviewAudio.url;
      a.load();
    }
    if (reviewPlaying) {
      a.pause();
      setReviewPlaying(false);
    } else {
      a.muted = false;
      a.volume = 1;
      void a
        .play()
        .then(() => setReviewPlaying(true))
        .catch(() => {
          setReviewPlaying(false);
          onMicError("Could not preview audio on this browser.");
        });
    }
  }

  const activeItem = pendingItems[activePreviewIdx] || pendingItems[0];
  const isVideoPreview = activeItem?.kind === "video";
  const videoTooBig =
    isVideoPreview && activeItem.file.size > MAX_ENCRYPTED_VIDEO_BYTES;
  const videoSendBlocked =
    videoTooBig && !(compressVideo && compressSupported);

  const fileTooBig = Boolean(
    pendingFile && pendingFile.size > MAX_ENCRYPTED_FILE_BYTES
  );

  return (
    <div className="shrink-0 pt-1.5">
      {/* Persistent input linked by the "+ Add" label inside the preview modal */}
      <input
        ref={mediaInputRef}
        id={fileInputId}
        type="file"
        accept="image/*"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void handleFileChange(e)}
        className="sr-only"
      />
      {/* Encrypted file attachment preview modal */}
      {pendingFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 text-white backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Send file"
        >
          <div className="w-full max-w-[420px] rounded-3xl border border-white/15 bg-[#1f201d] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base font-medium">Send file</span>
              <button
                type="button"
                onClick={cancelPendingFile}
                aria-label="Cancel file"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/[0.06] p-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/12 text-white">
                <FileText size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{pendingFile.name}</p>
                <p className="mt-0.5 text-xs tabular-nums text-white/65">
                  {formatMediaSize(pendingFile.size)}
                  {pendingFile.type ? ` · ${pendingFile.type.split("/").pop()?.toUpperCase()}` : ""}
                </p>
              </div>
            </div>

            {fileTooBig && (
              <p className="mt-2.5 text-xs text-red-300">
                File is larger than 34 MB. Choose a smaller file or compress it first.
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPendingFile();
              }}
              className="mt-4 flex items-center gap-2"
            >
              <input
                type="text"
                value={pendingFileCaption}
                onChange={(e) => setPendingFileCaption(e.target.value)}
                maxLength={500}
                placeholder="Add a note (optional)…"
                className="h-11 min-w-0 flex-1 rounded-2xl border border-white/18 bg-white/10 px-3.5 text-sm text-white placeholder:text-white/50 outline-none focus:border-white/40"
              />
              <button
                type="submit"
                disabled={uploadingMedia || fileTooBig}
                className={`flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-sm font-medium transition active:scale-95 disabled:opacity-40 ${accentClass}`}
              >
                <Send size={15} />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Shared multi-photo or video preview modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-between bg-black/94 p-4 text-white backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Preview media before sending"
        >
          <div className="mx-auto flex w-full max-w-[680px] items-center justify-between">
            <button
              type="button"
              onClick={cancelAllPending}
              aria-label="Cancel media"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22"
            >
              <X size={20} />
            </button>
            <div className="text-center">
              <span className="font-display text-base font-medium">
                {isVideoPreview
                  ? "Send video"
                  : pendingItems.length > 1
                  ? `${pendingItems.length} photos`
                  : "Preview photo"}
              </span>
              {isVideoPreview && (
                <p className="text-[11px] tabular-nums text-white/65">
                  {activeItem.durationSec
                    ? `${formatDuration(activeItem.durationSec)} · `
                    : ""}
                  {formatMediaSize(activeItem.file.size)}
                </p>
              )}
            </div>
            {!isVideoPreview && pendingItems.length < 8 ? (
              <label
                htmlFor={fileInputId}
                onPointerDown={onMediaPickerOpen}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/12 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-white/22"
              >
                <Plus size={14} /> Add
              </label>
            ) : (
              <span className="w-10" />
            )}
          </div>

          <div className="mx-auto flex min-h-0 w-full max-w-[680px] flex-1 flex-col items-center justify-center gap-3 py-3">
            {isVideoPreview ? (
              <video
                src={activeItem.previewUrl}
                controls
                playsInline
                className="max-h-full max-w-full rounded-2xl bg-black shadow-2xl"
              />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={activeItem.previewUrl}
                alt="Photo preview before sending"
                className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
              />
            )}

            {!isVideoPreview && pendingItems.length > 1 && (
              <div className="flex max-w-full items-center gap-2 overflow-x-auto px-1 py-1">
                {pendingItems.map((it, idx) => (
                  <div key={it.id} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setActivePreviewIdx(idx)}
                      className={`h-14 w-14 overflow-hidden rounded-xl border-2 transition ${
                        idx === activePreviewIdx
                          ? "border-white scale-105"
                          : "border-transparent opacity-60 hover:opacity-90"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={it.previewUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePendingItem(it.id)}
                      aria-label="Remove photo"
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/80 text-white ring-1 ring-white/30"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mx-auto w-full max-w-[680px] space-y-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {compressing && (
              <div className="space-y-1.5 rounded-2xl bg-white/10 px-3.5 py-2.5 backdrop-blur-md">
                <div className="flex items-center justify-between text-xs font-medium text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 size={13} className="animate-spin" />
                    Compressing video…
                  </span>
                  <span className="tabular-nums">{compressPct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    style={{ width: `${Math.max(4, compressPct)}%` }}
                    className="h-full rounded-full bg-white transition-all duration-150"
                  />
                </div>
              </div>
            )}

            {videoTooBig && !compressing && (
              <p className="text-center text-xs text-amber-200">
                {compressSupported && compressVideo
                  ? "Over 34 MB — we'll shrink it automatically when you send."
                  : "Video is larger than 34 MB. Enable Compress or choose a shorter clip."}
              </p>
            )}

            {isVideoPreview ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  aria-pressed={pendingViewOnce}
                  disabled={compressing}
                  onClick={() => setPendingViewOnce((v) => !v)}
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition disabled:opacity-50 ${
                    pendingViewOnce
                      ? "border-amber-300 bg-amber-400/25 text-amber-100"
                      : "border-white/20 bg-white/10 text-white/80 hover:bg-white/20"
                  }`}
                >
                  <EyeOff size={13} />
                  <span>View once</span>
                </button>
                {compressSupported && (
                  <button
                    type="button"
                    aria-pressed={compressVideo}
                    disabled={compressing}
                    onClick={() => setCompressVideo((v) => !v)}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition disabled:opacity-50 ${
                      compressVideo
                        ? "border-emerald-300 bg-emerald-400/25 text-emerald-100"
                        : "border-white/20 bg-white/10 text-white/80 hover:bg-white/20"
                    }`}
                  >
                    {compressVideo ? "Compress for faster send" : "Original size"}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2">
                {pendingItems.length === 1 && (
                  <button
                    type="button"
                    aria-pressed={pendingViewOnce}
                    onClick={() => setPendingViewOnce((v) => !v)}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                      pendingViewOnce
                        ? "border-amber-300 bg-amber-400/25 text-amber-100"
                        : "border-white/20 bg-white/10 text-white/80 hover:bg-white/20"
                    }`}
                  >
                    <EyeOff size={13} />
                    <span>View once</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-pressed={pendingHd}
                  onClick={() => setPendingHd((v) => !v)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                    pendingHd
                      ? "border-sky-300 bg-sky-400/25 text-sky-100"
                      : "border-white/20 bg-white/10 text-white/80 hover:bg-white/20"
                  }`}
                >
                  {pendingHd ? "HD quality ON" : "Standard quality"}
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendAllPending();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={pendingCaption}
                onChange={(e) => setPendingCaption(e.target.value)}
                disabled={compressing}
                maxLength={500}
                placeholder={isVideoPreview ? "Add a video caption…" : "Add a caption…"}
                className="h-11 min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-4 text-sm text-white placeholder:text-white/55 outline-none focus:border-white/45 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={uploadingMedia || compressing || videoSendBlocked}
                aria-label="Send media now"
                className={`flex h-11 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-sm font-medium transition active:scale-95 disabled:opacity-40 ${accentClass}`}
              >
                {compressing ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : isVideoPreview ? (
                  <Film size={15} />
                ) : (
                  <Send size={15} />
                )}
                <span>
                  {compressing
                    ? `${compressPct}%`
                    : pendingItems.length > 1
                    ? `Send ${pendingItems.length}`
                    : "Send"}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {emojiOpen && (
        <EmojiPicker
          dark={dark}
          onSelect={insertEmoji}
          onSendSticker={(stickerId) => {
            if (uploadingMedia) return;
            setEmojiOpen(false);
            onSendText(formatStickerToken(stickerId));
          }}
          onSendCustomSticker={(file) => {
            if (uploadingMedia) return;
            setEmojiOpen(false);
            onPickImages([file], "", false, false);
          }}
          onMediaPickerOpen={onMediaPickerOpen}
          onMediaPickerClose={onMediaPickerClose}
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
                {editingMessage.text || "Caption"}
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

      {recState === "review" && reviewAudio ? (
        <div
          className={`flex items-center justify-between gap-2 rounded-[26px] border p-1.5 shadow-sm backdrop-blur-xl ${panelClass}`}
        >
          <audio
            ref={reviewAudioRef}
            preload="metadata"
            playsInline
            onEnded={() => setReviewPlaying(false)}
            onPause={() => setReviewPlaying(false)}
          />
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Delete voice note"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-red-500 transition hover:bg-red-500/10"
          >
            <Trash2 size={18} />
          </button>
          <button
            type="button"
            onClick={toggleReviewPlayback}
            aria-label={reviewPlaying ? "Pause preview" : "Play preview"}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
              dark ? "bg-white/12 text-white" : "bg-[#efe9de] text-[#3d372e]"
            }`}
          >
            {reviewPlaying ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
            <span className={`truncate font-medium ${mutedClass}`}>
              Voice note
            </span>
            <span className="shrink-0 tabular-nums font-semibold">
              {formatDuration(reviewAudio.durationSec)}
            </span>
          </div>
          <button
            type="button"
            aria-pressed={reviewViewOnce}
            onClick={() => setReviewViewOnce((v) => !v)}
            title="View once (plays once then deletes)"
            aria-label="Toggle view-once voice note"
            className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition active:scale-95 ${
              reviewViewOnce
                ? "border-amber-400/70 bg-amber-500/20 text-amber-600 dark:text-amber-300"
                : dark
                ? "border-white/15 bg-white/8 text-[#bbb4a6] hover:bg-white/14"
                : "border-[#dfd7c9] bg-[#f4efe5] text-[#6d6557] hover:bg-[#ebe3d4]"
            }`}
          >
            <EyeOff size={12} />
            <span>1×</span>
          </button>
          <button
            type="button"
            onClick={sendReviewedAudio}
            aria-label="Send voice note"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition active:scale-95 ${accentClass}`}
          >
            <Send size={17} />
          </button>
        </div>
      ) : recState === "recording" || recState === "paused" ? (
        <div
          className={`flex items-center justify-between gap-2 rounded-[26px] border p-1.5 shadow-sm backdrop-blur-xl ${panelClass}`}
        >
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Cancel voice note"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-red-500 transition hover:bg-red-500/10"
          >
            <Trash2 size={18} />
          </button>

          <div className="flex min-w-0 flex-1 items-center justify-center gap-2.5">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                recState === "recording"
                  ? "animate-pulse bg-red-500"
                  : "bg-amber-500"
              }`}
            />
            <div className="flex h-6 items-center gap-[3px]" aria-hidden="true">
              {levels.map((lvl, i) => (
                <span
                  key={i}
                  style={{ height: `${Math.round(lvl * 22)}px` }}
                  className={`w-[3px] rounded-full transition-[height] duration-75 ${
                    recState === "recording" ? "bg-red-500" : "bg-amber-500/60"
                  }`}
                />
              ))}
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums">
              {formatDuration(recSec)}
            </span>
          </div>

          <button
            type="button"
            onClick={togglePauseRecording}
            aria-label={recState === "paused" ? "Resume recording" : "Pause recording"}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
              dark ? "bg-white/10 hover:bg-white/15" : "bg-black/5 hover:bg-black/10"
            }`}
          >
            {recState === "paused" ? <Mic size={15} /> : <Pause size={15} />}
          </button>
          <button
            type="button"
            onClick={finishToReview}
            aria-label="Stop and preview voice note"
            title="Preview before sending"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
              dark ? "bg-white/10 hover:bg-white/15" : "bg-black/5 hover:bg-black/10"
            }`}
          >
            <Square size={12} className="fill-current" />
          </button>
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
          {/* Direct-touch native photo picker overlay — works on 100% of Android/iOS WebViews without synthetic .click() */}
          <label
            title="Send photos"
            aria-label="Send photos"
            className={`relative flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center overflow-hidden rounded-2xl transition-colors hover:bg-black/5 ${mutedClass}`}
          >
            <ImageIcon size={18} />
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label="Choose photos to send"
              onClick={() => {
                onMediaPickerOpen();
                setEmojiOpen(false);
              }}
              onChange={(e) => void handleFileChange(e)}
              className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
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
              if (e.key !== "Enter") return;
              if (enterToSend) {
                if (!e.shiftKey) {
                  e.preventDefault();
                  submitText();
                }
              } else if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                submitText();
              }
            }}
            rows={1}
            maxLength={3000}
            placeholder={uploadingMedia ? "Encrypting…" : "Write a message…"}
            className={`max-h-[124px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-5 outline-none sm:text-[14.5px] ${
              dark
                ? "placeholder:text-[#847f76]"
                : "placeholder:text-[#9c9385]"
            }`}
          />
          <div className="flex shrink-0 items-center gap-1">
            {!editingMessage && (
              <label
                title="Share a photo, video, or file"
                aria-label="Share a photo, video, or file"
                className={`relative flex h-10 w-9 cursor-pointer touch-manipulation items-center justify-center overflow-hidden rounded-2xl transition-colors hover:bg-black/5 ${mutedClass}`}
              >
                <Paperclip size={18} />
                <input
                  ref={attachFileInputRef}
                  id={attachFileInputId}
                  type="file"
                  aria-label="Choose a photo, video, or file to send"
                  onClick={() => {
                    onMediaPickerOpen();
                    setEmojiOpen(false);
                  }}
                  onChange={(e) => void handleGenericFileChange(e)}
                  className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            )}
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
                className={`flex h-10 w-10 items-center justify-center rounded-2xl transition active:scale-95 disabled:opacity-40 ${accentClass}`}
                aria-label="Record voice note"
              >
                <Mic size={18} />
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
