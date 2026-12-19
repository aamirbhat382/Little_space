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
    ? "bg-[#353631] hover:bg-[#41423c] active:bg-[#4d4e47] text-[#eee9df]"
    : "bg-[#f3efe7] hover:bg-[#eae3d6] active:bg-[#dfd6c5] text-[#292821]";

  return (
    <div
      className={`mx-auto w-full max-w-[340px] rounded-3xl border p-6 shadow-xl ${
        dark
          ? "border-[#41413c] bg-[#2b2c29] text-[#eee9df]"
          : "border-[#e5ddd0] bg-[#fffdf8] text-[#292821]"
      }`}
    >
      <div className="mb-4 flex items-center justify-between">
        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl ${
            dark ? "bg-[#3a3b35]" : "bg-[#f1ebe0]"
          }`}
        >
          <Lock size={16} />
        </span>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close PIN pad"
            className={`rounded-full p-2 ${
              dark ? "text-[#aaa79e] hover:bg-[#373832]" : "text-[#898477] hover:bg-[#f2ece1]"
            }`}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="text-center">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {subtitle && (
          <p
            className={`mt-1 text-xs ${
              dark ? "text-[#aaa79e]" : "text-[#898477]"
            }`}
          >
            {subtitle}
          </p>
        )}
      </div>

      <div className="my-6 flex items-center justify-center gap-4" aria-label="PIN progress">
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < pin.length;
          return (
            <span
              key={idx}
              className={`h-3.5 w-3.5 rounded-full border transition-all ${
                filled
                  ? "scale-110 border-[#625b4d] bg-[#625b4d]"
                  : dark
                  ? "border-[#5c5c54] bg-transparent"
                  : "border-[#cfc6b7] bg-transparent"
              }`}
            />
          );
        })}
      </div>

      {error && (
        <p className="mb-3 text-center text-xs text-red-500">{error}</p>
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
              className={`flex h-14 items-center justify-center rounded-2xl text-lg font-medium transition-colors disabled:opacity-50 ${keyBg}`}
            >
              {isDel ? <Delete size={20} /> : key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
