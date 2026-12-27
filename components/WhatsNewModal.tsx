"use client";

import {
  Camera,
  FileText,
  Heart,
  Image as ImageIcon,
  Mic,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";

export const WHATS_NEW_VERSION_KEY = "ls_whats_new_v2_0_seen";

interface WhatsNewModalProps {
  dark: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}

const HIGHLIGHTS = [
  {
    icon: Smartphone,
    title: "Seamless full-screen chat",
    detail: "Cleaner docked header & edge-to-edge wallpaper.",
    tint: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
  },
  {
    icon: FileText,
    title: "Private file sharing",
    detail: "Send documents & files, locked end to end.",
    tint: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
  },
  {
    icon: ImageIcon,
    title: "Profiles, view-once & reactions",
    detail: "Our photos up top, 1× voice notes & live call hearts.",
    tint: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
  },
];

const DEVELOPER_FEES = [
  {
    label: "A kiss",
    sub: "sweet one",
    icon: Heart,
    iconBg: "bg-rose-500 text-white",
    cardTint: "border-rose-200/80 bg-rose-50/90 dark:border-rose-400/25 dark:bg-rose-500/10",
  },
  {
    label: "A voice note",
    sub: "your voice",
    icon: Mic,
    iconBg: "bg-amber-500 text-white",
    cardTint: "border-amber-200/80 bg-amber-50/90 dark:border-amber-400/25 dark:bg-amber-500/10",
  },
  {
    label: "A picture",
    sub: "just for me",
    icon: Camera,
    iconBg: "bg-sky-500 text-white",
    cardTint: "border-sky-200/80 bg-sky-50/90 dark:border-sky-400/25 dark:bg-sky-500/10",
  },
];

export function WhatsNewModal({
  dark,
  onAccept,
  onDismiss,
}: WhatsNewModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="What's new in Little Space"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
    >
      <div
        className={`ls-fade-up relative max-h-[90dvh] w-full max-w-[420px] overflow-y-auto rounded-[30px] border shadow-[0_24px_80px_rgba(0,0,0,0.42)] ${
          dark
            ? "border-white/12 bg-[#1e1b1a] text-[#f8f2ea]"
            : "border-[#e9ddd0] bg-[#fffcf8] text-[#241e19]"
        }`}
      >
        {/* Warm romantic top hero band */}
        <div
          className={`relative overflow-hidden px-6 pb-5 pt-7 text-center ${
            dark
              ? "bg-gradient-to-b from-[#3d232b] via-[#2a1e21] to-[#1e1b1a]"
              : "bg-gradient-to-b from-[#fce8ec] via-[#fdf2f0] to-[#fffcf8]"
          }`}
        >
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close update notice"
            className={`absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full transition ${
              dark
                ? "bg-white/10 text-[#e8dcd5] hover:bg-white/20"
                : "bg-black/[0.06] text-[#5e5147] hover:bg-black/10"
            }`}
          >
            <X size={16} />
          </button>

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
            <span>LITTLE SPACE · v2.0</span>
          </div>

          <h2 className="mt-2.5 font-display text-[26px] font-semibold leading-tight tracking-tight">
            Made just for you
          </h2>
          <p
            className={`mx-auto mt-2 max-w-[310px] text-[13.5px] leading-relaxed ${
              dark ? "text-[#d4c8be]" : "text-[#63564c]"
            }`}
          >
            I spent a lot of quiet hours polishing every corner of our space —
            so it feels softer, faster, and completely ours.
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

            <div
              className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 ${
                dark
                  ? "border-rose-400/20 bg-rose-500/10 text-rose-200"
                  : "border-rose-200/80 bg-rose-50/80 text-rose-700"
              }`}
            >
              <Heart size={15} className="shrink-0 fill-rose-500 text-rose-500" />
              <p className="text-[12.5px] font-medium leading-snug">
                One bug I&apos;m never fixing: still hopelessly in love with you.
              </p>
            </div>
          </div>

          {/* Playful Developer Fee */}
          <div
            className={`mt-5 rounded-[22px] border border-dashed p-4 text-center ${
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
              Developer fee
            </p>
            <p
              className={`mt-1 text-[12.5px] ${
                dark ? "text-[#cbbfb5]" : "text-[#66594f]"
              }`}
            >
              All this love &amp; coding isn&apos;t free — send these right in chat:
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {DEVELOPER_FEES.map(({ label, sub, icon: Icon, iconBg, cardTint }) => (
                <div
                  key={label}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 ${cardTint}`}
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full shadow-sm ${iconBg}`}
                  >
                    <Icon size={16} />
                  </span>
                  <span className="text-[12.5px] font-semibold leading-tight">
                    {label}
                  </span>
                  <span
                    className={`text-[10.5px] leading-none ${
                      dark ? "text-[#bfb2a8]" : "text-[#76685d]"
                    }`}
                  >
                    {sub}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={onAccept}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-3.5 text-[14px] font-semibold text-white shadow-[0_10px_24px_rgba(244,63,94,0.34)] transition hover:brightness-105 active:scale-[0.98]"
            >
              <Heart size={16} className="fill-white" />
              <span>Deal — I&apos;ll pay my fee</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className={`w-full rounded-xl py-2.5 text-[12.5px] font-medium transition ${
                dark
                  ? "text-[#bfb3a8] hover:bg-white/5 hover:text-white"
                  : "text-[#6e6156] hover:bg-black/[0.04] hover:text-[#241e19]"
              }`}
            >
              Close for now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
