"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Smartphone,
  XCircle,
} from "lucide-react";

interface CheckResult {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
}

interface PhoneCheckCardProps {
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  accentBg: string;
}

function formatMb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

async function runDeviceChecks(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];

  // 1. Secure context & Web Crypto encryption
  const hasCrypto = Boolean(window.isSecureContext && window.crypto?.subtle);
  results.push({
    id: "crypto",
    label: "Encryption & security",
    status: hasCrypto ? "pass" : "fail",
    detail: hasCrypto
      ? "HTTPS & AES-GCM encryption ready."
      : "Requires HTTPS and a modern browser.",
  });

  // 2. Photo decoding & canvas support
  const hasBitmap = typeof createImageBitmap === "function";
  const hasFileReader = typeof FileReader === "function";
  let hasCanvasBlob = false;
  try {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 4;
    const ctx = c.getContext("2d");
    hasCanvasBlob = Boolean(ctx && typeof c.toBlob === "function");
    c.width = 0;
    c.height = 0;
  } catch {
    hasCanvasBlob = false;
  }
  results.push({
    id: "photos",
    label: "Photos & screenshots",
    status: hasFileReader && hasCanvasBlob ? (hasBitmap ? "pass" : "warn") : "fail",
    detail:
      hasFileReader && hasCanvasBlob
        ? hasBitmap
          ? "Full photo decoding & safe resizing supported."
          : "Basic photo mode active (older browser engine)."
        : "Browser cannot process photos properly — try updating Chrome/Safari.",
  });

  // 3. Voice recording format
  let recStatus: CheckResult["status"] = "fail";
  let recDetail = "Voice recording is not supported in this browser.";
  if (
    typeof MediaRecorder !== "undefined" &&
    typeof MediaRecorder.isTypeSupported === "function" &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  ) {
    const supportsMp4 =
      MediaRecorder.isTypeSupported("audio/mp4;codecs=mp4a.40.2") ||
      MediaRecorder.isTypeSupported("audio/mp4");
    const supportsWebm =
      MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ||
      MediaRecorder.isTypeSupported("audio/webm");
    if (supportsMp4) {
      recStatus = "pass";
      recDetail = "Records universal MP4/AAC (plays on iPhone & Android).";
    } else if (supportsWebm) {
      recStatus = "warn";
      recDetail = "Records WebM/Opus (may play silently on older iPhones).";
    } else {
      recStatus = "warn";
      recDetail = "Recorder available with browser default format.";
    }
  }
  results.push({
    id: "recording",
    label: "Voice note recording",
    status: recStatus,
    detail: recDetail,
  });

  // 4. Audio playback support
  const audioEl = document.createElement("audio");
  const playMp4 = Boolean(
    audioEl.canPlayType("audio/mp4") ||
      audioEl.canPlayType('audio/mp4; codecs="mp4a.40.2"')
  );
  const playWebm = Boolean(
    audioEl.canPlayType('audio/webm; codecs="opus"') ||
      audioEl.canPlayType("audio/webm")
  );
  results.push({
    id: "playback",
    label: "Voice note playback",
    status: playMp4 && playWebm ? "pass" : playMp4 ? "warn" : "fail",
    detail:
      playMp4 && playWebm
        ? "Plays both MP4 & WebM voice notes."
        : playMp4
        ? "Plays MP4 notes; older WebM clips may not play on this phone."
        : "Limited audio playback — update browser or Chrome/Safari.",
  });

  // 5. Local storage & IndexedDB
  let lsOk = false;
  try {
    localStorage.setItem("__ls_chk", "1");
    localStorage.removeItem("__ls_chk");
    lsOk = true;
  } catch {
    lsOk = false;
  }
  const hasIdb = typeof indexedDB !== "undefined";
  let quotaNote = "";
  if (typeof navigator.storage?.estimate === "function") {
    try {
      const est = await navigator.storage.estimate();
      if (est.quota && typeof est.usage === "number") {
        const free = Math.max(0, est.quota - est.usage);
        quotaNote = ` · ~${formatMb(free)} free`;
      }
    } catch {
      // Ignore quota estimation errors
    }
  }
  results.push({
    id: "storage",
    label: "On-device storage",
    status: lsOk && hasIdb ? "pass" : "warn",
    detail:
      lsOk && hasIdb
        ? `Ready for encrypted cache${quotaNote}.`
        : "Storage is restricted (private/incognito mode or low space).",
  });

  return results;
}

export function PhoneCheckCard({
  dark,
  panelClass,
  mutedClass,
  accentBg,
}: PhoneCheckCardProps) {
  const [results, setResults] = useState<CheckResult[] | null>(null);
  const [running, setRunning] = useState(false);

  async function handleRun() {
    setRunning(true);
    try {
      const next = await runDeviceChecks();
      setResults(next);
    } finally {
      setRunning(false);
    }
  }

  const issueCount = results
    ? results.filter((r) => r.status !== "pass").length
    : 0;

  return (
    <div className={`rounded-3xl border p-4 ${panelClass}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Smartphone size={15} /> Phone check
          </p>
          <p className={`mt-1 text-xs leading-relaxed ${mutedClass}`}>
            Test photo handling, voice notes, encryption, and storage on this device.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRun()}
          disabled={running}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-white transition active:scale-95 disabled:opacity-50 ${accentBg}`}
        >
          <RefreshCw size={12} className={running ? "animate-spin" : ""} />
          <span>{results ? "Re-run" : "Run check"}</span>
        </button>
      </div>

      {results && (
        <div className="mt-3.5 space-y-2">
          {results.map((item) => {
            const Icon =
              item.status === "pass"
                ? CheckCircle2
                : item.status === "warn"
                ? AlertTriangle
                : XCircle;
            const iconClass =
              item.status === "pass"
                ? "text-emerald-500"
                : item.status === "warn"
                ? "text-amber-500"
                : "text-red-500";

            return (
              <div
                key={item.id}
                className={`flex items-start gap-2.5 rounded-2xl border px-3 py-2.5 ${
                  dark
                    ? "border-white/8 bg-white/[0.03]"
                    : "border-black/[0.06] bg-black/[0.015]"
                }`}
              >
                <Icon size={15} className={`mt-0.5 shrink-0 ${iconClass}`} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight">
                    {item.label}
                  </p>
                  <p className={`mt-0.5 text-[11px] leading-snug ${mutedClass}`}>
                    {item.detail}
                  </p>
                </div>
              </div>
            );
          })}

          <p className={`pt-0.5 text-center text-[11px] ${mutedClass}`}>
            {issueCount === 0
              ? "Everything looks great on this phone."
              : "Share a screenshot of any amber/red item to troubleshoot fast."}
          </p>
        </div>
      )}
    </div>
  );
}
