"use client";

import { useEffect, useRef } from "react";
import { Delete, Lock, X } from "lucide-react";

interface PinPadProps {
  title: string;
  subtitle?: string;
  pin: string;
  error?: string;
  busy?: boolean;
  dark: boolean;
  onChange: (nextPin: string) => void;
  onCancel?: () => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export function PinPad({
  title,
  subtitle,
  pin,
  error,
  busy = false,
  dark,
  onChange,
  onCancel,
}: PinPadProps) {
  const pinRef = useRef(pin);
  pinRef.current = pin;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (busy) return;
      const cur = pinRef.current;
      if (/^[0-9]$/.test(event.key) && cur.length < 4) {
        const next = cur + event.key;
        pinRef.current = next;
        onChange(next);
      } else if (event.key === "Backspace") {
        const next = cur.slice(0, -1);
        pinRef.current = next;
        onChange(next);
      } else if (event.key === "Escape" && onCancel) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onCancel, onChange]);

  function handleKey(key: string) {
    if (busy || !key) return;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(6);
    }
    const cur = pinRef.current;
    if (key === "del") {
      const next = cur.slice(0, -1);
      pinRef.current = next;
      onChange(next);
      return;
    }
    if (cur.length < 4) {
      const next = cur + key;
      pinRef.current = next;
      onChange(next);
    }
  }

  const keyBg = dark
    ? "bg-[#2c2d29] hover:bg-[#373832] active:bg-[#42433d] text-[#f2ede4] border border-[#3a3b35]"
    : "bg-[#f4efe7] hover:bg-[#ebe4d8] active:bg-[#e1d7c7] text-[#24211b] border border-[#e7dfd2]";

  return (
    <div
      className={`ls-fade-up mx-auto w-full max-w-[356px] rounded-[32px] border p-6 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.28)] backdrop-blur-xl sm:p-7 ${
        dark
          ? "border-[#363732] bg-[#222320]/95 text-[#f0ebe2]"
          : "border-[#e3dbce] bg-[#fffdf9]/95 text-[#24211b]"
      }`}
    >
      <div className="mb-5 flex items-center justify-between">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
            dark ? "bg-[#31322d] text-[#d5cab6]" : "bg-[#efe9de] text-[#5a5345]"
          }`}
        >
          <Lock size={17} />
        </span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close PIN pad"
            className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full transition-colors ${
              dark
                ? "text-[#aaa79e] hover:bg-[#32332e] hover:text-white"
                : "text-[#847c6e] hover:bg-[#efe9de] hover:text-[#24211b]"
            }`}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="text-center">
        <h2 className="font-display text-[26px] font-medium tracking-tight">
          {title}
        </h2>
        {subtitle && (
          <p
            className={`mt-1 text-xs ${
              dark ? "text-[#a49f94]" : "text-[#7d7567]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>

      <div
        key={error ? `err-${error}` : "ok"}
        className={`my-7 flex items-center justify-center gap-4 ${
          error ? "ls-shake" : ""
        }`}
        aria-label="PIN progress"
      >
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < pin.length;
          return (
            <span
              key={idx}
              className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                error
                  ? "border border-red-500 bg-red-500/80"
                  : filled
                  ? dark
                    ? "scale-125 bg-[#e6dccb] shadow-[0_0_0_4px_rgba(230,220,203,0.16)]"
                    : "scale-125 bg-[#5a5345] shadow-[0_0_0_4px_rgba(90,83,69,0.14)]"
                  : dark
                  ? "border border-[#5c5a52] bg-transparent"
                  : "border border-[#c7beae] bg-transparent"
              }`}
            />
          );
        })}
      </div>

      {error && (
        <p className="mb-4 text-center text-xs font-medium text-red-500" role="alert">
          {error}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        {KEYS.map((key, idx) => {
          if (!key) return <div key={`empty-${idx}`} />;
          const isDel = key === "del";
          return (
            <button
              key={key}
              type="button"
              disabled={busy}
              onClick={() => handleKey(key)}
              aria-label={isDel ? "Backspace" : `Digit ${key}`}
              className={`flex h-14 min-h-[56px] items-center justify-center rounded-2xl text-lg font-medium tabular-nums transition-all duration-150 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5a5345]/40 disabled:opacity-50 ${
                isDel
                  ? dark
                    ? "text-[#b6b0a4] hover:bg-[#2f302b]"
                    : "text-[#6d6659] hover:bg-[#efe9de]"
                  : keyBg
              }`}
            >
              {isDel ? <Delete size={20} /> : key}
            </button>
          );
        })}
      </div>

      <p
        className={`mt-5 hidden text-center text-[11px] sm:block ${
          dark ? "text-[#837f76]" : "text-[#92897a]"
        }`}
      >
        Type 0–9 · Backspace · Esc
      </p>
    </div>
  );
}
