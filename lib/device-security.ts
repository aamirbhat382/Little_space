export type ShakeSensitivity = "gentle" | "normal" | "firm";

const SHAKE_ENABLED_KEY = "ls_shake_to_lock_enabled";
const SHAKE_SENSITIVITY_KEY = "ls_shake_sensitivity";
const BIOMETRIC_CFG_KEY = "ls_biometric_lock_cfg";

export interface BiometricLockConfig {
  credentialId: string;
  enabled: true;
  registeredAt: number;
}

export const SHAKE_THRESHOLDS: Record<ShakeSensitivity, number> = {
  gentle: 13,
  normal: 18,
  firm: 25,
};

export function loadShakeToLockEnabled(): boolean {
  try {
    return localStorage.getItem(SHAKE_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveShakeToLockEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SHAKE_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

export function loadShakeSensitivity(): ShakeSensitivity {
  try {
    const val = localStorage.getItem(SHAKE_SENSITIVITY_KEY);
    if (val === "gentle" || val === "normal" || val === "firm") return val;
  } catch {
    // ignore storage errors
  }
  return "normal";
}

export function saveShakeSensitivity(value: ShakeSensitivity): void {
  try {
    localStorage.setItem(SHAKE_SENSITIVITY_KEY, value);
  } catch {
    // ignore storage errors
  }
}

export function isMotionSupported(): boolean {
  return typeof window !== "undefined" && "DeviceMotionEvent" in window;
}

/**
 * Requests iOS 13+ motion permission when required.
 * Must be invoked directly from a user tap handler.
 */
export async function requestMotionPermissionIfNeeded(): Promise<
  "granted" | "denied" | "unsupported"
> {
  if (!isMotionSupported()) return "unsupported";
  const MotionEvt = window.DeviceMotionEvent as typeof DeviceMotionEvent & {
    requestPermission?: () => Promise<"granted" | "denied">;
  };
  if (typeof MotionEvt.requestPermission === "function") {
    try {
      return await MotionEvt.requestPermission();
    } catch {
      return "denied";
    }
  }
  return "granted";
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function loadBiometricConfig(): BiometricLockConfig | null {
  try {
    const raw = localStorage.getItem(BIOMETRIC_CFG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BiometricLockConfig>;
    if (
      parsed &&
      parsed.enabled === true &&
      typeof parsed.credentialId === "string" &&
      parsed.credentialId.length > 0
    ) {
      return {
        credentialId: parsed.credentialId,
        enabled: true,
        registeredAt:
          typeof parsed.registeredAt === "number"
            ? parsed.registeredAt
            : Date.now(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function isBiometricLockEnabled(): boolean {
  return loadBiometricConfig() !== null;
}

export function disableBiometricLock(): void {
  try {
    localStorage.removeItem(BIOMETRIC_CFG_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function isBiometricSupported(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!window.isSecureContext) return false;
  if (
    typeof PublicKeyCredential === "undefined" ||
    typeof navigator.credentials?.create !== "function" ||
    typeof navigator.credentials?.get !== "function"
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * Enrolls a real platform biometric credential (Face ID / Touch ID / Fingerprint)
 * scoped strictly to this phone/browser.
 */
export async function registerBiometricLock(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return {
      ok: false,
      error: "Biometric lock isn't available on this device or browser.",
    };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const userId = crypto.getRandomValues(new Uint8Array(16));

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: "Little Space",
        },
        user: {
          id: userId,
          name: "local-owner",
          displayName: "Little Space Owner",
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 }, // ES256
          { type: "public-key", alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 60000,
        attestation: "none",
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return { ok: false, error: "Biometric setup was cancelled." };
    }

    const cfg: BiometricLockConfig = {
      credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
      enabled: true,
      registeredAt: Date.now(),
    };
    localStorage.setItem(BIOMETRIC_CFG_KEY, JSON.stringify(cfg));
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.name === "NotAllowedError") {
      return { ok: false, error: "Biometric setup was cancelled." };
    }
    return {
      ok: false,
      error: "Could not enable biometric lock on this browser.",
    };
  }
}

/**
 * Triggers the real OS Face ID / Touch ID / Fingerprint prompt.
 */
export async function verifyBiometricLock(): Promise<{
  ok: boolean;
  cancelled?: boolean;
  unavailable?: boolean;
}> {
  const cfg = loadBiometricConfig();
  if (!cfg) return { ok: true };

  const supported = await isBiometricSupported();
  if (!supported) {
    return { ok: false, unavailable: true };
  }

  try {
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const credId = base64UrlToBytes(cfg.credentialId);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: credId.buffer.slice(
              credId.byteOffset,
              credId.byteOffset + credId.byteLength
            ) as ArrayBuffer,
            type: "public-key",
            transports: ["internal"],
          },
        ],
        userVerification: "required",
        timeout: 60000,
      },
    });
    return { ok: Boolean(assertion) };
  } catch (err) {
    if (err instanceof Error && err.name === "NotAllowedError") {
      return { ok: false, cancelled: true };
    }
    return { ok: false, unavailable: true };
  }
}
