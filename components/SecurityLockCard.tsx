"use client";

import { useEffect, useState } from "react";
import { Fingerprint, LockKeyhole, Smartphone } from "lucide-react";
import {
  disableBiometricLock,
  isBiometricSupported,
  isMotionSupported,
  registerBiometricLock,
  requestMotionPermissionIfNeeded,
  verifyBiometricLock,
  type ShakeSensitivity,
} from "@/lib/device-security";

interface SecurityLockCardProps {
  dark: boolean;
  panelClass: string;
  mutedClass: string;
  accentBg: string;
  shakeEnabled: boolean;
  shakeSensitivity: ShakeSensitivity;
  biometricEnabled: boolean;
  onShakeChange: (enabled: boolean) => void;
  onShakeSensitivityChange: (value: ShakeSensitivity) => void;
  onBiometricChange: (enabled: boolean) => void;
  onStatusNotice: (msg: string) => void;
}

const SENSITIVITY_OPTIONS: { id: ShakeSensitivity; label: string }[] = [
  { id: "gentle", label: "Gentle" },
  { id: "normal", label: "Normal" },
  { id: "firm", label: "Firm" },
];

export function SecurityLockCard({
  dark,
  panelClass,
  mutedClass,
  accentBg,
  shakeEnabled,
  shakeSensitivity,
  biometricEnabled,
  onShakeChange,
  onShakeSensitivityChange,
  onBiometricChange,
  onStatusNotice,
}: SecurityLockCardProps) {
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [motionBusy, setMotionBusy] = useState(false);
  const [motionAvailable, setMotionAvailable] = useState(true);

  useEffect(() => {
    setMotionAvailable(isMotionSupported());
    void isBiometricSupported().then(setBioSupported);
  }, []);

  async function handleToggleShake() {
    if (shakeEnabled) {
      onShakeChange(false);
      onStatusNotice("Shake to lock turned off");
      return;
    }
    setMotionBusy(true);
    try {
      const perm = await requestMotionPermissionIfNeeded();
      if (perm === "unsupported") {
        onStatusNotice("Motion sensor isn't available on this device.");
        return;
      }
      if (perm !== "granted") {
        onStatusNotice("Motion permission denied — enable it in phone settings.");
        return;
      }
      onShakeChange(true);
      onStatusNotice("Shake to lock enabled — quick shake returns to journal");
    } finally {
      setMotionBusy(false);
    }
  }

  async function handleToggleBiometric() {
    if (bioBusy) return;
    setBioBusy(true);
    try {
      if (biometricEnabled) {
        const check = await verifyBiometricLock();
        if (!check.ok && !check.unavailable) {
          onStatusNotice("Verification cancelled — biometric lock stays on.");
          return;
        }
        disableBiometricLock();
        onBiometricChange(false);
        onStatusNotice("Biometric lock turned off");
        return;
      }

      const result = await registerBiometricLock();
      if (!result.ok) {
        onStatusNotice(result.error || "Could not enable biometric lock.");
        return;
      }
      onBiometricChange(true);
      onStatusNotice("Biometric lock enabled for this phone");
    } finally {
      setBioBusy(false);
    }
  }

  const renderSwitch = (
    checked: boolean,
    onClick: () => void,
    label: string,
    disabled?: boolean
  ) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`ls-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
        checked ? accentBg : dark ? "bg-[#383934]" : "bg-[#d6cec1]"
      }`}
    >
      <span
        className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-[22px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );

  return (
    <div className={`rounded-3xl border p-4 space-y-4 ${panelClass}`}>
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <LockKeyhole size={15} /> Quick lock &amp; biometrics
      </p>

      {/* Shake to Lock */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] font-medium">
              <Smartphone size={14} className={mutedClass} />
              <span>Shake to lock</span>
            </p>
            <p className={`mt-0.5 text-[11px] leading-snug ${mutedClass}`}>
              {motionAvailable
                ? "Give your phone a quick shake to snap straight back to the journal cover."
                : "Not supported on this browser/device."}
            </p>
          </div>
          {renderSwitch(
            shakeEnabled,
            () => void handleToggleShake(),
            "Toggle shake to lock",
            motionBusy || !motionAvailable
          )}
        </div>

        {shakeEnabled && (
          <div
            className={`grid grid-cols-3 gap-1 rounded-xl p-1 ${
              dark ? "bg-[#171816]" : "bg-[#f1ece3]"
            }`}
          >
            {SENSITIVITY_OPTIONS.map((opt) => {
              const active = shakeSensitivity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onShakeSensitivityChange(opt.id)}
                  aria-pressed={active}
                  className={`ls-press rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
                    active
                      ? dark
                        ? "bg-[#31322d] text-white shadow-sm"
                        : "bg-white text-[#24211b] shadow-sm"
                      : mutedClass
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className={`border-t ${dark ? "border-white/10" : "border-black/10"}`} />

      {/* Biometric Lock */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] font-medium">
            <Fingerprint size={14} className={mutedClass} />
            <span>Biometric lock</span>
          </p>
          <p className={`mt-0.5 text-[11px] leading-snug ${mutedClass}`}>
            {bioSupported === false
              ? "Face ID / Fingerprint isn't available in this browser."
              : "Require Face ID, Touch ID, or Fingerprint on this phone when opening chat."}
          </p>
        </div>
        {renderSwitch(
          biometricEnabled,
          () => void handleToggleBiometric(),
          "Toggle biometric lock",
          bioBusy || bioSupported === false
        )}
      </div>

      <p className={`text-[10.5px] leading-snug ${mutedClass}`}>
        Both settings stay strictly on this phone and won&apos;t affect your partner&apos;s device.
      </p>
    </div>
  );
}
