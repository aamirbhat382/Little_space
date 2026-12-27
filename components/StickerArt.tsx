"use client";

import { memo } from "react";
import type { CoupleSticker } from "@/lib/emoji-stickers";

interface StickerArtProps {
  sticker: CoupleSticker;
  dark: boolean;
  size?: "sm" | "lg";
}

export const StickerArt = memo(function StickerArt({
  sticker,
  dark,
  size = "lg",
}: StickerArtProps) {
  const isLarge = size === "lg";
  return (
    <div
      className={`relative flex select-none flex-col items-center justify-center rounded-[26px] border bg-gradient-to-br shadow-sm transition-transform duration-200 ${
        dark ? sticker.bgDark : sticker.bgLight
      } ${
        isLarge
          ? "h-[132px] w-[132px] px-2 py-2.5 shadow-md"
          : "aspect-square w-full px-1.5 py-2 hover:scale-[1.04] active:scale-95"
      }`}
    >
      {sticker.accentEmoji && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute ${
            isLarge ? "right-2.5 top-2 text-lg" : "right-1.5 top-1 text-xs"
          } opacity-90 drop-shadow-sm`}
        >
          {sticker.accentEmoji}
        </span>
      )}
      <span
        aria-hidden="true"
        className={`leading-none drop-shadow-sm ${
          isLarge ? "text-[56px]" : "text-[32px]"
        }`}
      >
        {sticker.emoji}
      </span>
      <span
        className={`mt-1.5 max-w-full truncate font-display font-medium leading-tight tracking-tight ${
          dark ? sticker.textDark : sticker.textLight
        } ${isLarge ? "text-[13px]" : "text-[10px]"}`}
      >
        {sticker.label}
      </span>
    </div>
  );
});
