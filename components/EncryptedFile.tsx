"use client";

import { useState } from "react";
import {
  Download,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  File as FileIcon,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { formatMediaSize } from "@/lib/image-utils";
import { downloadEncryptedMediaUrl } from "@/lib/transport";
import type { MediaAttachment } from "@/lib/types";

interface EncryptedFileProps {
  code: string;
  attachment: MediaAttachment;
  cachedUrl?: string;
  sending?: boolean;
  uploadProgress?: number;
  deleteAfterLocalSave?: boolean;
  onCacheUrl: (mediaId: string, url: string) => void;
  onDownloaded?: (fileName: string) => void;
  mine: boolean;
  dark: boolean;
}

function getFileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toLowerCase().slice(0, 8);
}

function pickFileIcon(mime: string, name: string) {
  const m = (mime || "").toLowerCase();
  const ext = getFileExtension(name);
  if (m.startsWith("image/")) return FileImage;
  if (m.startsWith("video/")) return FileVideo;
  if (m.startsWith("audio/")) return FileAudio;
  if (
    m.includes("zip") ||
    m.includes("rar") ||
    m.includes("7z") ||
    m.includes("tar") ||
    m.includes("gzip") ||
    ["zip", "rar", "7z", "tar", "gz"].includes(ext)
  ) {
    return FileArchive;
  }
  if (
    m.includes("spreadsheet") ||
    m.includes("excel") ||
    m.includes("csv") ||
    ["xls", "xlsx", "csv", "ods"].includes(ext)
  ) {
    return FileSpreadsheet;
  }
  if (
    m.includes("json") ||
    m.includes("javascript") ||
    m.includes("typescript") ||
    m.includes("html") ||
    m.includes("xml") ||
    ["js", "ts", "tsx", "jsx", "py", "json", "html", "css", "md", "sql"].includes(ext)
  ) {
    return FileCode2;
  }
  if (
    m.includes("pdf") ||
    m.includes("word") ||
    m.includes("text") ||
    ["pdf", "doc", "docx", "txt", "rtf", "odt"].includes(ext)
  ) {
    return FileText;
  }
  return FileIcon;
}

function safeDownloadName(raw?: string): string {
  const cleaned = (raw || "shared-file")
    .replace(/[\r\n\t\0]/g, "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .trim();
  return cleaned || "shared-file";
}

export function EncryptedFile({
  code,
  attachment,
  cachedUrl,
  sending = false,
  uploadProgress,
  deleteAfterLocalSave = false,
  onCacheUrl,
  onDownloaded,
  mine,
  dark,
}: EncryptedFileProps) {
  const [downloading, setDownloading] = useState(false);
  const [dlProgress, setDlProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  const fileName = safeDownloadName(attachment.fileName);
  const ext = getFileExtension(fileName);
  const Icon = pickFileIcon(attachment.mime, fileName);

  async function handleDownload() {
    if (sending || downloading) return;
    setDownloading(true);
    setDlProgress(5);
    setFailed(false);
    try {
      let url = cachedUrl || null;
      if (!url) {
        url = await downloadEncryptedMediaUrl(
          code,
          attachment,
          deleteAfterLocalSave,
          (pct) => setDlProgress(pct)
        );
        onCacheUrl(attachment.mediaId, url);
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      onDownloaded?.(fileName);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
      setDlProgress(0);
    }
  }

  const metaParts: string[] = [];
  if (ext) metaParts.push(ext.toUpperCase());
  if (attachment.sizeBytes && attachment.sizeBytes > 0) {
    metaParts.push(formatMediaSize(attachment.sizeBytes));
  }
  const metaLine = sending
    ? `Encrypting… ${typeof uploadProgress === "number" ? `${uploadProgress}%` : ""}`.trim()
    : downloading
    ? `Downloading… ${dlProgress}%`
    : failed
    ? "Tap to retry download"
    : metaParts.join(" · ") || "Encrypted file";

  return (
    <button
      type="button"
      disabled={sending}
      onClick={(e) => {
        e.stopPropagation();
        void handleDownload();
      }}
      aria-label={`Download ${fileName}`}
      className={`flex w-[248px] max-w-[72vw] items-center gap-3 rounded-2xl p-2 text-left transition active:scale-[0.98] disabled:cursor-default sm:w-[276px] ${
        mine
          ? "bg-white/15 hover:bg-white/22"
          : dark
          ? "bg-white/[0.06] hover:bg-white/[0.11]"
          : "bg-[#f2ece2] hover:bg-[#e9e0d1]"
      }`}
    >
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm ${
          mine
            ? "bg-white/95 text-[#2f2b24]"
            : dark
            ? "bg-[#f0ebe2] text-[#1c1d1a]"
            : "bg-[#2e2a23] text-[#fdfbf7]"
        }`}
      >
        <Icon size={19} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium leading-tight">
          {fileName}
        </span>
        <span
          className={`mt-1 block truncate text-[10.5px] leading-none tabular-nums ${
            failed
              ? "text-red-400"
              : mine
              ? "text-white/78"
              : dark
              ? "text-[#b1aba0]"
              : "text-[#746c5f]"
          }`}
        >
          {metaLine}
        </span>
        {(sending || downloading) && (
          <span
            className={`mt-1.5 block h-1 w-full overflow-hidden rounded-full ${
              mine ? "bg-white/25" : dark ? "bg-white/12" : "bg-black/10"
            }`}
          >
            <span
              style={{
                width: `${Math.max(
                  6,
                  sending ? uploadProgress || 6 : dlProgress || 6
                )}%`,
              }}
              className={`block h-full rounded-full transition-all duration-150 ${
                mine ? "bg-white" : dark ? "bg-[#f0ebe2]" : "bg-[#2e2a23]"
              }`}
            />
          </span>
        )}
      </span>

      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          mine
            ? "bg-white/18 text-white"
            : dark
            ? "bg-white/10 text-[#f0ebe2]"
            : "bg-black/[0.06] text-[#3a342a]"
        }`}
      >
        {sending || downloading ? (
          <Loader2 size={15} className="animate-spin" />
        ) : failed ? (
          <RotateCcw size={14} />
        ) : (
          <Download size={14} />
        )}
      </span>
    </button>
  );
}
