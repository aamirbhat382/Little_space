"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface InstallAppCardProps {
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  accentBg: string;
  onStatusNotice?: (msg: string) => void;
}

export function InstallAppCard({
  dark,
  panelClass,
  mutedClass,
  accentBg,
  onStatusNotice,
}: InstallAppCardProps) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(true);
  const [isIos, setIsIos] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsInstalled(standalone);

    const ua = navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstalled(false);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      onStatusNotice?.("Added to home screen");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, [onStatusNotice]);

  if (isInstalled) return null;

  if (!deferredPrompt && !isIos) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIos) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      <div className={`rounded-3xl border p-4 ${panelClass}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Smartphone size={15} /> Install as an app
            </p>
            <p className={`mt-1 text-xs leading-relaxed ${mutedClass}`}>
              Opens full-screen with no browser bars, faster loading, and smoother gestures.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleInstall()}
            className={`ls-press inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:brightness-105 ${accentBg}`}
          >
            {isIos ? <Share size={13} /> : <Download size={13} />}
            <span>{isIos ? "How to add" : "Install"}</span>
          </button>
        </div>
      </div>

      {showIosGuide && (
        <div
          onClick={() => setShowIosGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Add to Home Screen instructions"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`ls-fade-up w-full max-w-sm rounded-[28px] border p-5 shadow-2xl ${
              dark
                ? "border-white/12 bg-[#1f1f1c] text-[#f3ede3]"
                : "border-[#e5dcd0] bg-[#fffcf8] text-[#24211b]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-medium">
                Add to Home Screen
              </h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label="Close instructions"
                className={`ls-press flex h-8 w-8 items-center justify-center rounded-full ${
                  dark ? "bg-white/10 text-white" : "bg-black/[0.06] text-[#4b4339]"
                }`}
              >
                <X size={15} />
              </button>
            </div>
            <ol className={`mt-3 space-y-2.5 text-xs leading-relaxed ${mutedClass}`}>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black/10 text-[11px] font-semibold dark:bg-white/15">
                  1
                </span>
                <span>
                  Tap the <strong className="font-semibold text-current">Share</strong>{" "}
                  button at the bottom of Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black/10 text-[11px] font-semibold dark:bg-white/15">
                  2
                </span>
                <span>
                  Scroll down and tap{" "}
                  <strong className="font-semibold text-current">
                    Add to Home Screen
                  </strong>
                  , then tap <strong className="font-semibold text-current">Add</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className={`ls-press mt-4 w-full rounded-2xl py-2.5 text-xs font-semibold text-white ${accentBg}`}
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
