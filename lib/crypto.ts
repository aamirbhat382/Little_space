
const enc = new TextEncoder();
const dec = new TextDecoder();

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

export async function deriveRoomKey(
  code: string
): Promise<CryptoKey> {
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
    {
      name: "AES-GCM",
      length: 256,
    },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptMessage(
  message: string,
  code: string
): Promise<string> {
  const key = await deriveRoomKey(code);

  const iv = crypto.getRandomValues(
    new Uint8Array(12)
  );

  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: asArrayBuffer(iv),
    },
    key,
    asArrayBuffer(enc.encode(message))
  );

  return JSON.stringify({
    v: 1,
    iv: toBase64Url(iv),
    data: toBase64Url(
      new Uint8Array(encrypted)
    ),
  });
}

export async function decryptMessage(
  payload: string,
  code: string
): Promise<string> {
  const parsed = JSON.parse(payload);

  if (parsed.v !== 1) {
    throw new Error("Unsupported message version");
  }

  const key = await deriveRoomKey(code);

  const iv = fromBase64Url(parsed.iv);
  const data = fromBase64Url(parsed.data);

  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: asArrayBuffer(iv),
    },
    key,
    asArrayBuffer(data)
  );

  return dec.decode(plain);
}
