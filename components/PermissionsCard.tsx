"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Camera, CheckCircle2, Mic, RefreshCw, ShieldAlert } from "lucide-react";

type PermState = "granted" | "prompt" | "denied" | "unsupported" | "unknown";

interface PermissionsCardProps {
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  accentBg: string;
  onNotificationsGranted?: () => void;
  onStatusNotice?: (msg: string) => void;
  onPickerStart?: () => void;
  onPickerEnd?: () => void;
}

async function queryBrowserPermission(name: "microphone" | "camera"): Promise<PermState> {
  if (typeof navigator === "undefined") return "unsupported";
  if (!navigator.mediaDevices?.getUserMedia) return "unsupported";
  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({
        name: name as PermissionName,
      });
      if (status.state === "granted" || status.state === "denied" || status.state === "prompt") {
        return status.state;
      }
    } catch {
      // Safari/iOS may not support permissions.query for mic/camera
    }
  }
  return "unknown";
}

function queryNotificationPermission(): PermState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return "prompt";
}

function badgeMeta(state: PermState): { label: string; tone: string } {
  switch (state) {
    case "granted":
      return {
        label: "Allowed",
        tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
      };
    case "denied":
      return {
        label: "Blocked",
        tone: "bg-red-500/15 text-red-700 dark:text-red-300",
      };
    case "unsupported":
      return {
        label: "Unsupported",
        tone: "bg-stone-500/15 text-stone-600 dark:text-stone-400",
      };
    case "prompt":
      return {
        label: "Not asked",
        tone: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
      };
    default:
      return {
        label: "Check",
        tone: "bg-stone-500/15 text-stone-700 dark:text-stone-300",
      };
  }
}

export function PermissionsCard({
  dark,
  panelClass,
  mutedClass,
  accentBg,
  onNotificationsGranted,
  onStatusNotice,
  onPickerStart,
  onPickerEnd,
}: PermissionsCardProps) {
  const [mic, setMic] = useState<PermState>("unknown");
  const [camera, setCamera] = useState<PermState>("unknown");
  const [notif, setNotif] = useState<PermState>("unknown");
  const [checking, setChecking] = useState(false);
  const [busyKey, setBusyKey] = useState<"mic" | "camera" | "notif" | null>(null);

  const checkAll = useCallback(async () => {
    setChecking(true);
    try {
      const [m, c] = await Promise.all([
        queryBrowserPermission("microphone"),
        queryBrowserPermission("camera"),
      ]);
      setMic(m);
      setCamera(c);
      setNotif(queryNotificationPermission());
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkAll();
    const onFocusOrVis = () => {
      if (document.visibilityState === "visible") {
        void checkAll();
      }
    };
    window.addEventListener("focus", onFocusOrVis);
    document.addEventListener("visibilitychange", onFocusOrVis);
    return () => {
      window.removeEventListener("focus", onFocusOrVis);
      document.removeEventListener("visibilitychange", onFocusOrVis);
    };
  }, [checkAll]);

  async function requestMic() {
    if (busyKey || !navigator.mediaDevices?.getUserMedia) return;
    setBusyKey("mic");
    onPickerStart?.();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMic("granted");
      onStatusNotice?.("Microphone allowed");
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setMic("denied");
        onStatusNotice?.("Microphone blocked — enable it in browser site settings.");
      } else {
        onStatusNotice?.("Could not access microphone on this device.");
      }
    } finally {
      onPickerEnd?.();
      setBusyKey(null);
    }
  }

  async function requestCamera() {
    if (busyKey || !navigator.mediaDevices?.getUserMedia) return;
    setBusyKey("camera");
    onPickerStart?.();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setCamera("granted");
      onStatusNotice?.("Camera allowed");
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setCamera("denied");
        onStatusNotice?.("Camera blocked — enable it in browser site settings.");
      } else {
        onStatusNotice?.("Could not access camera on this device.");
      }
    } finally {
      onPickerEnd?.();
      setBusyKey(null);
    }
  }

  async function requestNotif() {
    if (busyKey || typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    setBusyKey("notif");
    onPickerStart?.();
    try {
      const res = await Notification.requestPermission();
      const mapped: PermState =
        res === "granted" ? "granted" : res === "denied" ? "denied" : "prompt";
      setNotif(mapped);
      if (mapped === "granted") {
        onNotificationsGranted?.();
        onStatusNotice?.("Notifications allowed");
      } else if (mapped === "denied") {
        onStatusNotice?.("Notifications blocked — enable them in browser site settings.");
      }
    } catch {
      onStatusNotice?.("Could not request notification permission.");
    } finally {
      onPickerEnd?.();
      setBusyKey(null);
    }
  }

  const rows: Array<{
    key: "mic" | "camera" | "notif";
    label: string;
    desc: string;
    state: PermState;
    icon: typeof Mic;
    onRequest: () => void;
  }> = [
    {
      key: "mic",
      label: "Microphone",
      desc: "Voice notes and calls",
      state: mic,
      icon: Mic,
      onRequest: () => void requestMic(),
    },
    {
      key: "camera",
      label: "Camera",
      desc: "Video calls",
      state: camera,
      icon: Camera,
      onRequest: () => void requestCamera(),
    },
    {
      key: "notif",
      label: "Notifications",
      desc: "Discreet alerts for new messages",
      state: notif,
      icon: Bell,
      onRequest: () => void requestNotif(),
    },
  ];

  const anyDenied = mic === "denied" || camera === "denied" || notif === "denied";

  return (
    <div className={`rounded-3xl border p-4 ${panelClass}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">App permissions</p>
          <p className={`mt-0.5 text-xs ${mutedClass}`}>
            Check or request browser access for calls, voice notes, and alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void checkAll()}
          disabled={checking}
          aria-label="Re-check permissions"
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition active:scale-95 ${
            dark
              ? "border-[#3c3d37] bg-white/5 hover:bg-white/10"
              : "border-[#dfd6c8] bg-[#f7f2ea] hover:bg-[#efe8dc]"
          }`}
        >
          <RefreshCw size={12} className={checking ? "animate-spin" : ""} />
          <span>Check</span>
        </button>
      </div>

      <div className="mt-3 space-y-2">
        {rows.map((row) => {
          const Icon = row.icon;
          const badge = badgeMeta(row.state);
          const canRequest = row.state === "prompt" || row.state === "unknown";
          return (
            <div
              key={row.key}
              className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 ${
                dark
                  ? "border-[#343530] bg-white/[0.03]"
                  : "border-[#e7dfd2] bg-[#faf7f1]"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    dark ? "bg-white/8 text-[#e7e0d3]" : "bg-[#efe9de] text-[#453e33]"
                  }`}
                >
                  <Icon size={16} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold">{row.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.tone}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className={`truncate text-[11px] ${mutedClass}`}>{row.desc}</p>
                </div>
              </div>

              {row.state === "granted" ? (
                <CheckCircle2
                  size={18}
                  className="shrink-0 text-emerald-500"
                  aria-label={`${row.label} allowed`}
                />
              ) : canRequest ? (
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={row.onRequest}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-[11px] font-medium text-white transition active:scale-95 disabled:opacity-50 ${accentBg}`}
                >
                  {busyKey === row.key ? "Asking…" : "Allow"}
                </button>
              ) : row.state === "denied" ? (
                <ShieldAlert
                  size={17}
                  className="shrink-0 text-red-500"
                  aria-label={`${row.label} blocked`}
                />
              ) : null}
            </div>
          );
        })}
      </div>

      {anyDenied && (
        <p className={`mt-2.5 text-[11px] leading-relaxed ${dark ? "text-amber-300/90" : "text-amber-800"}`}>
          A blocked permission cannot be asked again automatically. Tap the lock or site-info icon in your browser&apos;s address bar (or device App Settings), switch it to Allow, then press Check.
        </p>
      )}
    </div>
  );
}
