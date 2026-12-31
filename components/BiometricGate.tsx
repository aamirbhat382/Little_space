"use client";

import { useCallback, useEffect, useState } from "react";
import { Fingerprint, LockKeyhole } from "lucide-react";
import {
  disableBiometricLock,
  verifyBiometricLock,
} from "@/lib/device-security";

interface BiometricGateProps {
  dark: boolean;
  accentBg: string;
  onUnlocked: () => void;
  onLockBack: () => void;
  onUsePin?: () => void;
}

export function BiometricGate({
  dark,
  accentBg,
  onUnlocked,
  onLockBack,
  onUsePin,
}: BiometricGateProps) {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const [unavailable, setUnavailable] = useState(false);

  const attemptVerify = useCallback(async () => {
    setChecking(true);
    setMessage("");
    try {
      const result = await verifyBiometricLock();
      if (result.ok) {
        onUnlocked();
        return;
      }
      if (result.unavailable) {
        setUnavailable(true);
        setMessage(
          "Biometric sensor isn't available right now on this browser."
        );
      } else {
        setMessage("Verification cancelled. Tap below to try again.");
      }
    } finally {
      setChecking(false);
    }
  }, [onUnlocked]);

  useEffect(() => {
    void attemptVerify();
  }, [attemptVerify]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biometric lock"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center px-6 text-center ${
        dark ? "bg-[#171816] text-[#f0ebe2]" : "bg-[#f3efe8] text-[#24211b]"
      }`}
    >
      <div
        className={`ls-fade-up flex w-full max-w-[340px] flex-col items-center rounded-[30px] border p-7 shadow-xl ${
          dark
            ? "border-white/10 bg-[#20211d]"
            : "border-[#e3dbce] bg-[#fffdf9]"
        }`}
      >
        <div
          className={`flex h-16 w-16 items-center justify-center rounded-full text-white shadow-md ${accentBg}`}
        >
          <Fingerprint size={32} className={checking ? "animate-pulse" : ""} />
        </div>

        <h2 className="mt-4 font-display text-2xl font-medium tracking-tight">
          Verify it&apos;s you
        </h2>
        <p
          className={`mt-1.5 text-xs leading-relaxed ${
            dark ? "text-[#b6aea0]" : "text-[#6e665a]"
          }`}
        >
          Confirm with Face ID, Touch ID, or Fingerprint to open your chat.
        </p>

        {message && (
          <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-[11.5px] font-medium text-amber-600 dark:text-amber-300">
            {message}
          </p>
        )}

        <div className="mt-5 flex w-full flex-col gap-2">
          <button
            type="button"
            disabled={checking}
            onClick={() => void attemptVerify()}
            className={`ls-press flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-semibold text-white shadow-sm transition hover:brightness-105 disabled:opacity-50 ${accentBg}`}
          >
            <Fingerprint size={15} />
            <span>{checking ? "Checking…" : "Unlock with biometrics"}</span>
          </button>

          {unavailable && (
            <button
              type="button"
              onClick={() => {
                disableBiometricLock();
                onUnlocked();
              }}
              className={`ls-press w-full rounded-2xl border px-4 py-2.5 text-xs font-medium ${
                dark
                  ? "border-white/12 bg-white/5 text-[#e6dfd3]"
                  : "border-[#ded6c8] bg-[#f7f2ea] text-[#3c362e]"
              }`}
            >
              Turn off biometric lock &amp; continue
            </button>
          )}

          {onUsePin && (
            <button
              type="button"
              onClick={onUsePin}
              className={`ls-press w-full rounded-xl py-2 text-xs font-medium ${
                dark
                  ? "text-[#b6aea0] hover:bg-white/5 hover:text-white"
                  : "text-[#6e665a] hover:bg-black/[0.04] hover:text-[#24211b]"
              }`}
            >
              Use PIN instead
            </button>
          )}

          <button
            type="button"
            onClick={onLockBack}
            className={`ls-press inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium ${
              dark
                ? "text-[#9f9789] hover:text-white"
                : "text-[#7a7164] hover:text-[#24211b]"
            }`}
          >
            <LockKeyhole size={12} />
            <span>Back to journal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
