"use client";

import { useEffect, useState } from "react";
import {
  Camera,
  Heart,
  HeartHandshake,
  Images,
  Mic,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wifi,
} from "lucide-react";

export const WHATS_NEW_VERSION_KEY = "ls_whats_new_v2_1_seen";

interface WhatsNewModalProps {
  dark: boolean;
  onAccept: () => void;
  onSnooze: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Images,
    title: "Swipeable photo gallery",
    detail: "Swipe left & right, pinch to zoom, and save any photo.",
    tint: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
  },
  {
    icon: Wifi,
    title: "Spotty-data auto-retry",
    detail: "Texts, photos, videos & voice notes resend automatically.",
    tint: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  },
  {
    icon: Smartphone,
    title: "One-tap Phone check",
    detail: "Quick test in Settings → Privacy for photos, audio & storage.",
    tint: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  },
  {
    icon: ShieldCheck,
    title: "Smoother audio & photos",
    detail: "Clearer screenshots, instant voice notes & one-tap refresh.",
    tint: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
  },
];

const DEVELOPER_FEES = [
  {
    label: "A big hug",
    sub: "long & tight",
    icon: HeartHandshake,
    iconBg: "bg-violet-500 text-white",
    cardTint:
      "border-violet-200/80 bg-violet-50/90 dark:border-violet-400/25 dark:bg-violet-500/10",
  },
  {
    label: "A kiss",
    sub: "sweet one",
    icon: Heart,
    iconBg: "bg-rose-500 text-white",
    cardTint:
      "border-rose-200/80 bg-rose-50/90 dark:border-rose-400/25 dark:bg-rose-500/10",
  },
  {
    label: "A voice note",
    sub: "your voice",
    icon: Mic,
    iconBg: "bg-amber-500 text-white",
    cardTint:
      "border-amber-200/80 bg-amber-50/90 dark:border-amber-400/25 dark:bg-amber-500/10",
  },
  {
    label: "A cute picture",
    sub: "just for me",
    icon: Camera,
    iconBg: "bg-sky-500 text-white",
    cardTint:
      "border-sky-200/80 bg-sky-50/90 dark:border-sky-400/25 dark:bg-sky-500/10",
  },
];

const SKIP_MESSAGES = [
  "Caught you! Last time you crossed it out without reading… and I got zero hugs. No skipping this time.",
  "Nice try escaping again! Tap the pink button to unlock — promise it only takes one second.",
];

export function WhatsNewModal({
  dark,
  onAccept,
  onSnooze,
}: WhatsNewModalProps) {
  const [readSecondsLeft, setReadSecondsLeft] = useState(3);
  const [skipAttempts, setSkipAttempts] = useState(0);
  const [promised, setPromised] = useState(false);

  useEffect(() => {
    if (readSecondsLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setReadSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [readSecondsLeft]);

  const canAccept = readSecondsLeft === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="What's new in Little Space v2.1"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
    >
      <div
        className={`ls-fade-up relative max-h-[90dvh] w-full max-w-[420px] overflow-y-auto rounded-[30px] border shadow-[0_24px_80px_rgba(0,0,0,0.45)] ${
          dark
            ? "border-white/12 bg-[#1e1b1a] text-[#f8f2ea]"
            : "border-[#e9ddd0] bg-[#fffcf8] text-[#241e19]"
        }`}
      >
        {/* Warm romantic top hero band (no quick-dismiss X button) */}
        <div
          className={`relative overflow-hidden px-6 pb-5 pt-7 text-center ${
            dark
              ? "bg-gradient-to-b from-[#3d232b] via-[#2a1e21] to-[#1e1b1a]"
              : "bg-gradient-to-b from-[#fce8ec] via-[#fdf2f0] to-[#fffcf8]"
          }`}
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 via-rose-500 to-pink-600 text-white shadow-[0_10px_28px_rgba(244,63,94,0.4)]">
            <Heart size={26} className="fill-white" />
          </div>

          <div
            className={`mt-3.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide ${
              dark
                ? "bg-rose-400/15 text-rose-200"
                : "bg-rose-500/10 text-rose-600"
            }`}
          >
            <Sparkles size={12} />
            <span>LITTLE SPACE · v2.1</span>
          </div>

          <h2 className="mt-2.5 font-display text-[25px] font-semibold leading-tight tracking-tight">
            Please actually read this one
          </h2>
          <p
            className={`mx-auto mt-2 max-w-[310px] text-[13.5px] leading-relaxed ${
              dark ? "text-[#d4c8be]" : "text-[#63564c]"
            }`}
          >
            I built new upgrades for us — and last time you sneaked past the
            close button without saying a word.
          </p>
        </div>

        {/* Crisp readable body */}
        <div className="px-5 pb-6 pt-1 sm:px-6">
          <div className="space-y-2.5">
            {HIGHLIGHTS.map(({ icon: Icon, title, detail, tint }) => (
              <div
                key={title}
                className={`flex items-start gap-3 rounded-2xl border px-3.5 py-2.5 ${
                  dark
                    ? "border-white/8 bg-white/[0.04]"
                    : "border-[#eee4d8] bg-white"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tint}`}
                >
                  <Icon size={16} />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold leading-snug">
                    {title}
                  </p>
                  <p
                    className={`mt-0.5 text-[12px] leading-snug ${
                      dark ? "text-[#c0b3a8]" : "text-[#6e6156]"
                    }`}
                  >
                    {detail}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Playful Developer Fee */}
          <div
            className={`mt-4 rounded-[22px] border border-dashed p-4 text-center ${
              dark
                ? "border-rose-300/30 bg-white/[0.03]"
                : "border-rose-300 bg-[#fff8f6]"
            }`}
          >
            <p
              className={`text-[12px] font-bold uppercase tracking-wider ${
                dark ? "text-rose-200" : "text-rose-600"
              }`}
            >
              Non-skippable developer fee
            </p>
            <p
              className={`mt-1 text-[12.5px] ${
                dark ? "text-[#cbbfb5]" : "text-[#66594f]"
              }`}
            >
              Tapping Deal sends your receipt in chat so I know you saw it:
            </p>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {DEVELOPER_FEES.map(({ label, sub, icon: Icon, iconBg, cardTint }) => (
                <div
                  key={label}
                  className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left ${cardTint}`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-sm ${iconBg}`}
                  >
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[12.5px] font-semibold leading-tight">
                      {label}
                    </span>
                    <span
                      className={`mt-0.5 block text-[10.5px] leading-none ${
                        dark ? "text-[#bfb2a8]" : "text-[#76685d]"
                      }`}
                    >
                      {sub}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Playful skip-blocker message */}
          {skipAttempts > 0 && (
            <div
              className={`mt-3.5 rounded-2xl border px-3.5 py-2.5 text-center text-[12.5px] font-medium leading-snug ${
                dark
                  ? "border-amber-400/25 bg-amber-500/10 text-amber-200"
                  : "border-amber-300/80 bg-amber-50 text-amber-800"
              }`}
            >
              {SKIP_MESSAGES[Math.min(skipAttempts - 1, SKIP_MESSAGES.length - 1)]}
            </div>
          )}

          {/* Cute "I read it" tick so it's intentional */}
          <label
            className={`mt-3.5 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3.5 py-2.5 text-[12.5px] font-medium transition select-none ${
              promised
                ? dark
                  ? "border-rose-400/40 bg-rose-500/12 text-rose-100"
                  : "border-rose-300 bg-rose-50 text-rose-700"
                : dark
                ? "border-white/10 bg-white/[0.03] text-[#d0c4ba]"
                : "border-[#e6dacd] bg-white text-[#5e5147]"
            }`}
          >
            <input
              type="checkbox"
              checked={promised}
              onChange={(e) => setPromised(e.target.checked)}
              className="h-4 w-4 rounded accent-rose-500"
            />
            <span>I promise I actually read this</span>
          </label>

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              disabled={!canAccept || !promised}
              onClick={onAccept}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-3.5 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(244,63,94,0.34)] transition hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {canAccept ? (
                <>
                  <Heart size={16} className="fill-white" />
                  <span>Deal — I owe you all 4</span>
                </>
              ) : (
                <>
                  <RefreshCw size={15} className="animate-spin" />
                  <span>Read for {readSecondsLeft}s...</span>
                </>
              )}
            </button>

            {skipAttempts < 2 ? (
              <button
                type="button"
                onClick={() => setSkipAttempts((n) => n + 1)}
                className={`w-full rounded-xl py-2 text-[12px] font-medium transition ${
                  dark
                    ? "text-[#a99d93] hover:bg-white/5 hover:text-white"
                    : "text-[#807266] hover:bg-black/[0.04] hover:text-[#241e19]"
                }`}
              >
                {skipAttempts === 0 ? "Try to skip it" : "Still trying to skip"}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSnooze}
                className={`w-full rounded-xl py-2 text-[12px] font-medium transition ${
                  dark
                    ? "text-[#a99d93] hover:bg-white/5 hover:text-white"
                    : "text-[#807266] hover:bg-black/[0.04] hover:text-[#241e19]"
                }`}
              >
                Peek at chat (this will come back next unlock)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
