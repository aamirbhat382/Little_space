const enc = new TextEncoder();
const dec = new TextDecoder();

const roomKeyCache = new Map<string, Promise<CryptoKey>>();
const hmacCache = new Map<string, Promise<string>>();

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function clearCryptoCache(): void {
  roomKeyCache.clear();
  hmacCache.clear();
}

export function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return toBase64Url(bytes);
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function fromBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(
    normalized + "=".repeat((4 - (normalized.length % 4)) % 4)
  );

  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function deriveRoomKey(code: string): Promise<CryptoKey> {
  const cached = roomKeyCache.get(code);
  if (cached) return cached;

  const promise = (async () => {
    const material = await crypto.subtle.importKey(
      "raw",
      asArrayBuffer(enc.encode(code)),
      "PBKDF2",
      false,
      ["deriveKey"]
    );

    return crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: asArrayBuffer(enc.encode("little-space-room-v1")),
        iterations: 310000,
        hash: "SHA-256",
      },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  })().catch((err) => {
    roomKeyCache.delete(code);
    throw err;
  });

  roomKeyCache.set(code, promise);
  return promise;
}

async function hmacLabel(code: string, label: string): Promise<string> {
  const cacheKey = `${label}:${code}`;
  const cached = hmacCache.get(cacheKey);
  if (cached) return cached;

  const promise = (async () => {
    const key = await crypto.subtle.importKey(
      "raw",
      asArrayBuffer(enc.encode(code)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );

    const signature = await crypto.subtle.sign(
      "HMAC",
      key,
      asArrayBuffer(enc.encode(label))
    );

    return toBase64Url(new Uint8Array(signature));
  })().catch((err) => {
    hmacCache.delete(cacheKey);
    throw err;
  });

  hmacCache.set(cacheKey, promise);
  return promise;
}

export async function encryptMessage(
  code: string,
  text: string
): Promise<string> {
  const key = await deriveRoomKey(code);
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asArrayBuffer(iv) },
    key,
    asArrayBuffer(enc.encode(text))
  );

  return JSON.stringify({
    v: 1,
    iv: toBase64Url(iv),
    data: toBase64Url(new Uint8Array(cipher)),
  });
}

export async function decryptMessage(
  code: string,
  packet: string
): Promise<string> {
  const parsed = JSON.parse(packet) as {
    v: number;
    iv: string;
    data: string;
  };

  if (parsed.v !== 1) {
    throw new Error("Unsupported message version");
  }

  const key = await deriveRoomKey(code);

  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: asArrayBuffer(fromBase64Url(parsed.iv)),
    },
    key,
    asArrayBuffer(fromBase64Url(parsed.data))
  );

  return dec.decode(plain);
}

export async function encryptBytes(
  code: string,
  plainBytes: Uint8Array
): Promise<{ iv: string; encrypted: Uint8Array }> {
  const key = await deriveRoomKey(code);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asArrayBuffer(iv) },
    key,
    asArrayBuffer(plainBytes)
  );
  return {
    iv: toBase64Url(iv),
    encrypted: new Uint8Array(cipher),
  };
}

export async function decryptBytes(
  code: string,
  iv: string,
  encrypted: Uint8Array
): Promise<Uint8Array> {
  const key = await deriveRoomKey(code);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: asArrayBuffer(fromBase64Url(iv)) },
    key,
    asArrayBuffer(encrypted)
  );
  return new Uint8Array(plain);
}

async function deriveWrappingKey(
  passphrase: string,
  salt: Uint8Array,
  iterations = 120000
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    asArrayBuffer(enc.encode(passphrase)),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: asArrayBuffer(salt),
      iterations,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function wrapVault(
  passphrase: string,
  payload: string
): Promise<{ salt: string; iv: string; data: string; iter: number }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iter = 120000;

  const key = await deriveWrappingKey(passphrase, salt, iter);

  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asArrayBuffer(iv) },
    key,
    asArrayBuffer(enc.encode(payload))
  );

  return {
    salt: toBase64Url(salt),
    iv: toBase64Url(iv),
    data: toBase64Url(new Uint8Array(data)),
    iter,
  };
}

export async function unwrapVault(
  passphrase: string,
  vault: { salt: string; iv: string; data: string; iter?: number }
): Promise<string> {
  const key = await deriveWrappingKey(
    passphrase,
    fromBase64Url(vault.salt),
    vault.iter ?? 310000
  );

  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: asArrayBuffer(fromBase64Url(vault.iv)),
    },
    key,
    asArrayBuffer(fromBase64Url(vault.data))
  );

  return dec.decode(plain);
}

export async function mailboxToken(
  code: string,
  recipient: "A" | "B"
): Promise<string> {
  return hmacLabel(code, `little-space-mailbox-${recipient}-v1`);
}

export async function roomServerId(code: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    asArrayBuffer(enc.encode(`little-space-room-id-v2:${code}`))
  );
  return toHex(new Uint8Array(digest));
}

export async function roomAuthToken(code: string): Promise<string> {
  return hmacLabel(code, "little-space-auth-v2");
}

export async function roomRealtimeChannel(code: string): Promise<string> {
  const tag = await hmacLabel(code, "little-space-rt-v2");
  return `ls-${tag}`;
}

export async function roomFingerprint(code: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    asArrayBuffer(enc.encode(code))
  );

  return toBase64Url(new Uint8Array(digest))
    .slice(0, 12)
    .toUpperCase();
}

export function warmRoomCrypto(code: string): void {
  void Promise.all([
    deriveRoomKey(code),
    roomServerId(code),
    roomAuthToken(code),
    roomRealtimeChannel(code),
  ]).catch(() => undefined);
}
