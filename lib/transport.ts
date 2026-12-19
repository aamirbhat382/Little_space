import {
  decryptBytes,
  decryptMessage,
  encryptBytes,
  encryptMessage,
  roomAuthToken,
  roomServerId,
} from "./crypto";
import type {
  CallLogMeta,
  ChatMessage,
  MediaAttachment,
  MessageKind,
  ReplyRef,
  Role,
} from "./types";

export interface RoomStatusResponse {
  ok: boolean;
  slotAClaimed: boolean;
  slotBClaimed: boolean;
  sealed: boolean;
}

export interface PushConfigResponse {
  pushConfigured: boolean;
  publicKey: string | null;
}

export interface CallSignalPayload {
  id: string;
  sender: Role;
  signalType: "offer" | "answer" | "ice" | "hangup" | "reject" | "busy";
  createdAt: number;
  data: Record<string, unknown>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  input: string,
  init: RequestInit,
  retries = 2
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(input, init);
      if (
        response.ok ||
        (response.status >= 400 && response.status < 500) ||
        response.status === 503
      ) {
        return response;
      }
      lastError = new Error(`Server returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < retries) {
      await sleep(450 * Math.pow(2, attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Network request failed");
}

async function roomCredentials(code: string) {
  const [roomId, authToken] = await Promise.all([
    roomServerId(code),
    roomAuthToken(code),
  ]);
  return { roomId, authToken };
}

export async function createSpaceOnServer(
  code: string
): Promise<RoomStatusResponse> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetchWithRetry("/api/room/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, authToken }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || "Could not create private space");
  }
  return data as RoomStatusResponse;
}

export async function joinSpaceOnServer(
  code: string
): Promise<RoomStatusResponse> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetchWithRetry("/api/room/join", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, authToken }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || "Could not join private space");
  }
  return data as RoomStatusResponse;
}

export async function fetchRoomStatus(
  code: string
): Promise<RoomStatusResponse> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetch("/api/room/status", {
    headers: {
      "x-room-id": roomId,
      Authorization: `Bearer ${authToken}`,
    },
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || "Could not check room status");
  }
  return data as RoomStatusResponse;
}

export async function setRoomSealOnServer(
  code: string,
  sealed: boolean
): Promise<RoomStatusResponse> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetch("/api/room/seal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, authToken, sealed }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || "Could not update room lock");
  }
  return data as RoomStatusResponse;
}

export interface EncryptedServerRow {
  id: string;
  sender: Role;
  msgType: MessageKind;
  ciphertext: string;
  status: "sent" | "delivered" | "read";
  createdAt: number;
}

export async function buildEncryptedMessageRow(
  code: string,
  message: ChatMessage,
  senderName?: string
): Promise<EncryptedServerRow> {
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({
      v: 3,
      id: message.id,
      sender: message.sender,
      senderName: senderName || undefined,
      msgType: message.msgType,
      createdAt: message.createdAt,
      text: message.text,
      replyTo: message.replyTo,
      media: message.media,
      callMeta: message.callMeta,
    })
  );
  return {
    id: message.id,
    sender: message.sender,
    msgType: message.msgType,
    ciphertext,
    status: "sent",
    createdAt: message.createdAt,
  };
}

export async function decryptEncryptedRow(
  code: string,
  row: EncryptedServerRow,
  myRole: Role
): Promise<{ message: ChatMessage; partnerName?: string } | null> {
  try {
    const plain = JSON.parse(await decryptMessage(code, row.ciphertext)) as {
      id?: string;
      text?: string;
      sender?: Role;
      senderName?: string;
      msgType?: MessageKind;
      createdAt?: number;
      replyTo?: ReplyRef;
      media?: MediaAttachment;
      callMeta?: CallLogMeta;
    };

    const sender = plain.sender === "B" ? "B" : "A";
    const partnerName =
      sender !== myRole &&
      typeof plain.senderName === "string" &&
      plain.senderName.trim()
        ? plain.senderName.trim()
        : undefined;

    return {
      partnerName,
      message: {
        id: plain.id || row.id,
        text: typeof plain.text === "string" ? plain.text : "",
        sender,
        msgType: plain.msgType || row.msgType || "text",
        createdAt: Number(plain.createdAt) || row.createdAt,
        status: row.status || "sent",
        replyTo: plain.replyTo,
        media: plain.media,
        callMeta: plain.callMeta,
      },
    };
  } catch {
    return null;
  }
}

export async function sendEncryptedMessage(
  code: string,
  message: ChatMessage,
  senderName?: string,
  precomputedRow?: EncryptedServerRow
): Promise<void> {
  const { roomId, authToken } = await roomCredentials(code);
  const row =
    precomputedRow ||
    (await buildEncryptedMessageRow(code, message, senderName));

  const response = await fetchWithRetry("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      notifyRecipient:
        message.msgType !== "call" || message.callMeta?.outcome === "missed",
      message: {
        id: row.id,
        sender: row.sender,
        msgType: row.msgType,
        ciphertext: row.ciphertext,
        createdAt: row.createdAt,
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Message could not be sent");
  }
}

export async function fetchRoomMessages(
  code: string,
  myRole: Role,
  afterMs = 0,
  knownMessages?: Map<string, ChatMessage>
): Promise<{ messages: ChatMessage[]; partnerName?: string }> {
  const { roomId, authToken } = await roomCredentials(code);
  const url = afterMs > 0 ? `/api/messages?after=${afterMs}` : "/api/messages";
  const response = await fetchWithRetry(
    url,
    {
      headers: {
        "x-room-id": roomId,
        Authorization: `Bearer ${authToken}`,
      },
      cache: "no-store",
    },
    1
  );

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Could not load messages");
  }

  const data = (await response.json()) as {
    messages: EncryptedServerRow[];
  };

  const messages: ChatMessage[] = [];
  let partnerName: string | undefined;

  for (const row of data.messages) {
    const existing = knownMessages?.get(row.id);
    if (existing) {
      // Skip expensive WebCrypto decryption for already-decrypted messages; only sync status!
      messages.push({
        ...existing,
        status: row.status || existing.status,
      });
      continue;
    }

    const decrypted = await decryptEncryptedRow(code, row, myRole);
    if (!decrypted) continue;
    if (decrypted.partnerName) partnerName = decrypted.partnerName;
    messages.push(decrypted.message);
  }

  return { messages, partnerName };
}

export async function markMessagesStatus(
  code: string,
  role: Role,
  deliveredIds: string[],
  readIds: string[]
): Promise<void> {
  if (deliveredIds.length === 0 && readIds.length === 0) return;
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetch("/api/messages/status", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      role,
      deliveredIds,
      readIds,
    }),
  });
  if (!response.ok) {
    throw new Error("Could not update message status");
  }
}

export async function uploadEncryptedImage(
  code: string,
  plainBytes: Uint8Array,
  mime: string,
  width?: number,
  height?: number
): Promise<MediaAttachment> {
  const { roomId, authToken } = await roomCredentials(code);
  const mediaId = crypto.randomUUID();
  const { iv, encrypted } = await encryptBytes(code, plainBytes);
  const body = new Uint8Array(encrypted.byteLength);
  body.set(encrypted);

  const response = await fetchWithRetry("/api/media", {
    method: "POST",
    headers: {
      "x-room-id": roomId,
      Authorization: `Bearer ${authToken}`,
      "x-media-id": mediaId,
      "Content-Type": "application/octet-stream",
    },
    body: body.buffer,
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Could not upload image");
  }

  return { mediaId, iv, mime, width, height };
}

export async function downloadEncryptedImage(
  code: string,
  attachment: MediaAttachment
): Promise<string> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetch(
    `/api/media?mediaId=${encodeURIComponent(attachment.mediaId)}`,
    {
      headers: {
        "x-room-id": roomId,
        Authorization: `Bearer ${authToken}`,
      },
    }
  );
  if (!response.ok) {
    throw new Error("Could not load image");
  }
  const encrypted = new Uint8Array(await response.arrayBuffer());
  const plain = await decryptBytes(code, attachment.iv, encrypted);
  const copy = new Uint8Array(plain.byteLength);
  copy.set(plain);
  const blob = new Blob([copy.buffer], {
    type: attachment.mime || "image/jpeg",
  });
  return URL.createObjectURL(blob);
}

export async function sendCallSignal(
  code: string,
  sender: Role,
  signalType: "offer" | "answer" | "ice" | "hangup" | "reject" | "busy",
  data: Record<string, unknown>
): Promise<void> {
  const { roomId, authToken } = await roomCredentials(code);
  const createdAt = Date.now();
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({ sender, signalType, createdAt, data })
  );

  const response = await fetch("/api/calls", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      sender,
      signalType,
      ciphertext,
      createdAt,
    }),
  });
  if (!response.ok) {
    throw new Error("Could not send call signal");
  }
}

export async function fetchCallSignals(
  code: string,
  role: Role,
  afterMs: number
): Promise<CallSignalPayload[]> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetch(
    `/api/calls?role=${role}&after=${afterMs}`,
    {
      headers: {
        "x-room-id": roomId,
        Authorization: `Bearer ${authToken}`,
      },
      cache: "no-store",
    }
  );
  if (!response.ok) return [];
  const resData = (await response.json()) as {
    signals: Array<{
      id: string;
      sender: Role;
      signalType: CallSignalPayload["signalType"];
      ciphertext: string;
      createdAt: number;
    }>;
  };

  const results: CallSignalPayload[] = [];
  for (const s of resData.signals) {
    try {
      const plain = JSON.parse(await decryptMessage(code, s.ciphertext)) as {
        data?: Record<string, unknown>;
      };
      results.push({
        id: s.id,
        sender: s.sender,
        signalType: s.signalType,
        createdAt: s.createdAt,
        data: plain.data || {},
      });
    } catch {
      // Ignore unreadable signal
    }
  }
  return results;
}

export async function fetchPushConfig(): Promise<PushConfigResponse> {
  const response = await fetch("/api/push/config", { cache: "no-store" });
  if (!response.ok) {
    return { pushConfigured: false, publicKey: null };
  }
  return (await response.json()) as PushConfigResponse;
}

export async function subscribeMailboxPush(
  code: string,
  role: Role,
  subscription: PushSubscriptionJSON
): Promise<void> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, authToken, role, subscription }),
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Could not register push notifications");
  }
}

export async function unsubscribeMailboxPush(
  code: string,
  role: Role,
  endpoint?: string
): Promise<void> {
  const { roomId, authToken } = await roomCredentials(code);
  await fetch("/api/push/subscribe", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, authToken, role, endpoint }),
  });
}
