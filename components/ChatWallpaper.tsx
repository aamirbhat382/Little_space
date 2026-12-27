"use client";

import { memo } from "react";
import type { ChatWallpaperPreset } from "@/lib/types";

// Delicate WhatsApp-style repeating doodle tile blending A, S, tiny hearts, and sparkles
const AS_DOODLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="168" height="168" viewBox="0 0 168 168">
  <g fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5">
    <path d="M22 36l6-17 6 17M24 31h8" transform="rotate(-12 28 28)"/>
    <path d="M74 22c-3-2-8-2-9 2-1 3 3 5 6 6 4 1 6 4 4 7-2 3-7 3-10 0" transform="rotate(10 74 29)"/>
    <path d="M126 30c0-3 2.5-5 5-5s4 2 4 4c0-2 1.5-4 4-4s5 2 5 5c0 5-9 10-9 10s-9-5-9-10z" transform="rotate(-8 135 32)"/>
    <path d="M48 74l5-14 5 14M49.5 70h7" transform="rotate(14 53 67)"/>
    <path d="M62 68c1-2 3-3 4-1 1-2 3-1 4 1 0 2.5-4 5-4 5s-4-2.5-4-5z"/>
    <path d="M77 62c-3-2-7-1-7 2 0 2.5 3 4 5.5 5 3 1 5 3 3.5 6-1.8 2.5-6 2.5-8.5 0" transform="rotate(-9 76 68)"/>
    <path d="M126 78c-3.5-2-8-1.5-8.5 2.5-.5 3 3.5 4.5 6.5 6 3.5 1.5 5 4 3 7-2 3-7.5 3-10.5 0" transform="rotate(12 124 85)"/>
    <path d="M20 120c-3.5-2-8-1.5-8.5 2.5-.5 3 3.5 4.5 6.5 6 3.5 1.5 5 4 3 7-2 3-7.5 3-10.5 0" transform="rotate(-14 19 127)"/>
    <path d="M84 128l6-17 6 17M86 123h8" transform="rotate(8 90 120)"/>
    <path d="M142 138l5.5-15 5.5 15M144 133.5h7" transform="rotate(-10 147.5 130)"/>
    <path d="M112 132c0-2.5 2-4 4-4s3.2 1.5 3.2 3.2c0-1.7 1.2-3.2 3.2-3.2s4 1.5 4 4c0 4-7.2 8-7.2 8s-7.2-4-7.2-8z" transform="rotate(12 119 134)"/>
    <path d="M150 56l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"/>
    <path d="M36 96l1.2 3.2 3.2 1.2-3.2 1.2-1.2 3.2-1.2-3.2-3.2-1.2 3.2-1.2z"/>
    <path d="M104 42c6-4 12-3 15 2"/>
    <path d="M52 146c7 3 13 1 17-4"/>
  </g>
</svg>`;

const MASK_URL = `url("data:image/svg+xml,${encodeURIComponent(AS_DOODLE_SVG)}")`;

interface ChatWallpaperProps {
  dark: boolean;
  variant?: ChatWallpaperPreset;
  customUrl?: string | null;
  customOpacity?: number;
  customBlur?: number;
  className?: string;
}

export const ChatWallpaper = memo(function ChatWallpaper({
  dark,
  variant = "as-doodle",
  customUrl = null,
  customOpacity = 0.45,
  customBlur = 0,
  className = "",
}: ChatWallpaperProps) {
  if (variant === "none") return null;

  if (variant === "custom" && customUrl) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      >
        <div
          className="absolute -inset-4 bg-cover bg-center bg-no-repeat transition-[opacity,filter] duration-200"
          style={{
            backgroundImage: `url("${customUrl}")`,
            opacity: Math.min(0.95, Math.max(0.15, customOpacity)),
            filter: customBlur > 0 ? `blur(${customBlur}px)` : undefined,
          }}
        />
        <div
          className={`absolute inset-0 ${
            dark ? "bg-black/35" : "bg-[#f8f4ee]/25"
          }`}
        />
      </div>
    );
  }

  if (variant === "dots") {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          dark ? "opacity-[0.14]" : "opacity-[0.18]"
        } ${className}`}
        style={{
          backgroundImage:
            "radial-gradient(currentColor 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      />
    );
  }

  if (variant === "glow") {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${className}`}
        style={{
          background: dark
            ? "radial-gradient(circle at 18% 14%, rgba(255,214,170,0.08), transparent 45%), radial-gradient(circle at 82% 84%, rgba(235,160,185,0.07), transparent 48%)"
            : "radial-gradient(circle at 18% 14%, rgba(230,175,130,0.16), transparent 48%), radial-gradient(circle at 82% 84%, rgba(215,155,175,0.14), transparent 50%)",
        }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${
        dark ? "opacity-[0.07]" : "opacity-[0.085]"
      } ${className}`}
      style={{
        backgroundColor: "currentColor",
        WebkitMaskImage: MASK_URL,
        maskImage: MASK_URL,
        WebkitMaskRepeat: "repeat",
        maskRepeat: "repeat",
        WebkitMaskSize: "168px 168px",
        maskSize: "168px 168px",
      }}
    />
  );
});
