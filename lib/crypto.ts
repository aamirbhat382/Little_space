
const enc = new TextEncoder();
const dec = new TextDecoder();

// Fix TypeScript Uint8Array / BufferSource compatibility
function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return toBase64Url(bytes);
}

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));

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

async function deriveRoomKey(code: string): Promise<CryptoKey> {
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

async function deriveWrappingKey(
  passphrase: string,
  salt: Uint8Array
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
      iterations: 310000,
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
): Promise<{ salt: string; iv: string; data: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const key = await deriveWrappingKey(passphrase, salt);

  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: asArrayBuffer(iv) },
    key,
    asArrayBuffer(enc.encode(payload))
  );

  return {
    salt: toBase64Url(salt),
    iv: toBase64Url(iv),
    data: toBase64Url(new Uint8Array(data)),
  };
}

export async function unwrapVault(
  passphrase: string,
  vault: { salt: string; iv: string; data: string }
): Promise<string> {
  const key = await deriveWrappingKey(
    passphrase,
    fromBase64Url(vault.salt)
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
    asArrayBuffer(
      enc.encode(`little-space-mailbox-${recipient}-v1`)
    )
  );

  return toBase64Url(new Uint8Array(signature));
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
