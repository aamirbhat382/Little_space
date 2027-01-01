import {
  decryptBytes,
  decryptMessage,
  encryptBytes,
  encryptMessage,
  roomAuthToken,
  roomServerId,
} from "./crypto";
import {
  loadEncryptedMediaLocal,
  normalizeRomanticMeta,
  saveEncryptedMediaLocal,
} from "./storage";
import type {
  CallLogMeta,
  ChatMessage,
  MediaAttachment,
  MessageKind,
  ReplyRef,
  Role,
  RomanticMeta,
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
  retries = 2,
  timeoutMs = 10000
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = !init.signal ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;
    try {
      const response = await fetch(input, {
        ...init,
        signal: init.signal ?? controller?.signal,
      });
      if (
        response.ok ||
        (response.status >= 400 && response.status < 500) ||
        response.status === 503
      ) {
        return response;
      }
      lastError = new Error(`Server returned ${response.status}`);
    } catch (error) {
      lastError =
        error instanceof Error && error.name === "AbortError"
          ? new Error("Request timed out")
          : error;
    } finally {
      if (timer !== null) clearTimeout(timer);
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
      expiresAt: message.expiresAt,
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

export interface DecryptedMessageItem {
  kind: "message";
  message: ChatMessage;
  partnerName?: string;
}

export interface DecryptedReactionItem {
  kind: "reaction";
  rowId: string;
  targetId: string;
  sender: Role;
  emoji: string;
}

export interface DecryptedEditItem {
  kind: "edit";
  rowId: string;
  targetId: string;
  sender: Role;
  text: string;
  editedAt: number;
}

export interface DecryptedDeleteItem {
  kind: "delete";
  rowId: string;
  targetId: string;
  sender: Role;
}

export interface DecryptedViewOnceItem {
  kind: "view-once";
  rowId: string;
  targetId: string;
  sender: Role;
  viewedAt: number;
}

export interface DecryptedHeartPulseItem {
  kind: "heart-pulse";
  rowId: string;
  sender: Role;
  sentAt: number;
  gesture?: string;
}

export interface DecryptedRomanticMetaItem {
  kind: "couple-meta";
  rowId: string;
  sender: Role;
  meta: RomanticMeta;
}

const reactionDecryptCache = new Map<
  string,
  {
    ciphertext: string;
    parsed:
      | DecryptedReactionItem
      | DecryptedEditItem
      | DecryptedDeleteItem
      | DecryptedViewOnceItem
      | DecryptedHeartPulseItem
      | DecryptedRomanticMetaItem;
  }
>();

async function deterministicRowUuid(seed: string): Promise<string> {
  const bytes = new TextEncoder().encode(seed);
  const buf = new Uint8Array(bytes.byteLength);
  buf.set(bytes);
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", buf.buffer)
  );
  const hex = Array.from(digest.slice(0, 16), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(
    13,
    16
  )}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function reactionRowId(
  targetMessageId: string,
  role: Role
): Promise<string> {
  return deterministicRowUuid(`little-space-react-v1:${targetMessageId}:${role}`);
}

export function editRowId(targetMessageId: string, role: Role): Promise<string> {
  return deterministicRowUuid(`little-space-edit-v1:${targetMessageId}:${role}`);
}

export function deleteRowId(
  targetMessageId: string,
  role: Role
): Promise<string> {
  return deterministicRowUuid(`little-space-delete-v1:${targetMessageId}:${role}`);
}

export function viewOnceRowId(
  targetMessageId: string,
  role: Role
): Promise<string> {
  return deterministicRowUuid(`little-space-viewonce-v1:${targetMessageId}:${role}`);
}

export function heartPulseRowId(role: Role): Promise<string> {
  return deterministicRowUuid(`little-space-heart-pulse-v1:${role}`);
}

export function romanticMetaRowId(): Promise<string> {
  return deterministicRowUuid("little-space-romantic-meta-v1");
}

export async function decryptEncryptedRow(
  code: string,
  row: EncryptedServerRow,
  myRole: Role
): Promise<DecryptedMessageItem | null> {
  const item = await decryptAnyServerRow(code, row, myRole);
  return item && item.kind === "message" ? item : null;
}

export async function decryptAnyServerRow(
  code: string,
  row: EncryptedServerRow,
  myRole: Role
): Promise<
  | DecryptedMessageItem
  | DecryptedReactionItem
  | DecryptedEditItem
  | DecryptedDeleteItem
  | DecryptedViewOnceItem
  | DecryptedHeartPulseItem
  | DecryptedRomanticMetaItem
  | null
> {
  const cachedControl = reactionDecryptCache.get(row.id);
  if (cachedControl && cachedControl.ciphertext === row.ciphertext) {
    return cachedControl.parsed;
  }

  try {
    const plain = JSON.parse(await decryptMessage(code, row.ciphertext)) as {
      kind?: string;
      targetId?: string;
      emoji?: string;
      editedAt?: number;
      viewedAt?: number;
      sentAt?: number;
      gesture?: string;
      meta?: RomanticMeta;
      id?: string;
      text?: string;
      sender?: Role;
      senderName?: string;
      msgType?: MessageKind;
      createdAt?: number;
      expiresAt?: number;
      replyTo?: ReplyRef;
      media?: MediaAttachment;
      callMeta?: CallLogMeta;
    };

    const sender: Role = plain.sender === "B" ? "B" : "A";

    if (plain.kind === "reaction" && typeof plain.targetId === "string") {
      const parsed: DecryptedReactionItem = {
        kind: "reaction",
        rowId: row.id,
        targetId: plain.targetId,
        sender,
        emoji: typeof plain.emoji === "string" ? plain.emoji : "",
      };
      reactionDecryptCache.set(row.id, {
        ciphertext: row.ciphertext,
        parsed,
      });
      return parsed;
    }

    if (plain.kind === "edit" && typeof plain.targetId === "string") {
      const parsed: DecryptedEditItem = {
        kind: "edit",
        rowId: row.id,
        targetId: plain.targetId,
        sender,
        text: typeof plain.text === "string" ? plain.text : "",
        editedAt: Number(plain.editedAt) || row.createdAt,
      };
      reactionDecryptCache.set(row.id, {
        ciphertext: row.ciphertext,
        parsed,
      });
      return parsed;
    }

    if (plain.kind === "delete" && typeof plain.targetId === "string") {
      const parsed: DecryptedDeleteItem = {
        kind: "delete",
        rowId: row.id,
        targetId: plain.targetId,
        sender,
      };
      reactionDecryptCache.set(row.id, {
        ciphertext: row.ciphertext,
        parsed,
      });
      return parsed;
    }

    if (plain.kind === "view-once" && typeof plain.targetId === "string") {
      const parsed: DecryptedViewOnceItem = {
        kind: "view-once",
        rowId: row.id,
        targetId: plain.targetId,
        sender,
        viewedAt: Number(plain.viewedAt) || row.createdAt,
      };
      reactionDecryptCache.set(row.id, {
        ciphertext: row.ciphertext,
        parsed,
      });
      return parsed;
    }

    if (plain.kind === "heart-pulse") {
      const parsed: DecryptedHeartPulseItem = {
        kind: "heart-pulse",
        rowId: row.id,
        sender,
        sentAt: Number(plain.sentAt) || row.createdAt,
        gesture: typeof plain.gesture === "string" ? plain.gesture : undefined,
      };
      reactionDecryptCache.set(row.id, {
        ciphertext: row.ciphertext,
        parsed,
      });
      return parsed;
    }

    if (plain.kind === "couple-meta" && plain.meta) {
      const parsed: DecryptedRomanticMetaItem = {
        kind: "couple-meta",
        rowId: row.id,
        sender,
        meta: normalizeRomanticMeta(plain.meta, row.createdAt),
      };
      reactionDecryptCache.set(row.id, {
        ciphertext: row.ciphertext,
        parsed,
      });
      return parsed;
    }

    const partnerName =
      sender !== myRole &&
      typeof plain.senderName === "string" &&
      plain.senderName.trim()
        ? plain.senderName.trim()
        : undefined;

    return {
      kind: "message",
      partnerName,
      message: {
        id: plain.id || row.id,
        text: typeof plain.text === "string" ? plain.text : "",
        sender,
        msgType: plain.msgType || row.msgType || "text",
        createdAt: Number(plain.createdAt) || row.createdAt,
        editedAt:
          typeof plain.editedAt === "number" && Number.isFinite(plain.editedAt)
            ? plain.editedAt
            : undefined,
        expiresAt:
          typeof plain.expiresAt === "number" && Number.isFinite(plain.expiresAt)
            ? plain.expiresAt
            : undefined,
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

export interface FetchRoomMessagesResult {
  messages: ChatMessage[];
  reactions: Array<{ targetId: string; sender: Role; emoji: string }>;
  edits: Array<{ targetId: string; sender: Role; text: string; editedAt: number }>;
  deletes: Array<{ targetId: string; sender: Role }>;
  viewOnces: Array<{ targetId: string; sender: Role; viewedAt: number }>;
  heartPulses: Array<{ sender: Role; sentAt: number; gesture?: string }>;
  romanticMeta?: RomanticMeta;
  ackedControlIds: string[];
  partnerName?: string;
}

export async function fetchRoomMessages(
  code: string,
  myRole: Role,
  afterMs = 0,
  knownMessages?: Map<string, ChatMessage>
): Promise<FetchRoomMessagesResult> {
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

  const messagesMap = new Map<string, ChatMessage>();
  const reactions: Array<{ targetId: string; sender: Role; emoji: string }> = [];
  const edits: Array<{ targetId: string; sender: Role; text: string; editedAt: number }> = [];
  const deletes: Array<{ targetId: string; sender: Role }> = [];
  const viewOnces: Array<{ targetId: string; sender: Role; viewedAt: number }> = [];
  const heartPulses: Array<{ sender: Role; sentAt: number; gesture?: string }> = [];
  let romanticMeta: RomanticMeta | undefined;
  const ackedControlIds: string[] = [];
  let partnerName: string | undefined;

  for (const row of data.messages) {
    const existing = knownMessages?.get(row.id);
    if (existing) {
      messagesMap.set(existing.id, {
        ...existing,
        status: row.status || existing.status,
      });
      continue;
    }

    const decrypted = await decryptAnyServerRow(code, row, myRole);
    if (!decrypted) continue;

    if (decrypted.kind === "reaction") {
      reactions.push({
        targetId: decrypted.targetId,
        sender: decrypted.sender,
        emoji: decrypted.emoji,
      });
      if (decrypted.sender !== myRole) {
        ackedControlIds.push(decrypted.rowId);
      }
      continue;
    }

    if (decrypted.kind === "edit") {
      edits.push({
        targetId: decrypted.targetId,
        sender: decrypted.sender,
        text: decrypted.text,
        editedAt: decrypted.editedAt,
      });
      if (decrypted.sender !== myRole) {
        ackedControlIds.push(decrypted.rowId);
      }
      continue;
    }

    if (decrypted.kind === "delete") {
      deletes.push({
        targetId: decrypted.targetId,
        sender: decrypted.sender,
      });
      if (decrypted.sender !== myRole) {
        ackedControlIds.push(decrypted.rowId);
      }
      continue;
    }

    if (decrypted.kind === "view-once") {
      viewOnces.push({
        targetId: decrypted.targetId,
        sender: decrypted.sender,
        viewedAt: decrypted.viewedAt,
      });
      if (decrypted.sender !== myRole) {
        ackedControlIds.push(decrypted.rowId);
      }
      continue;
    }

    if (decrypted.kind === "heart-pulse") {
      heartPulses.push({
        sender: decrypted.sender,
        sentAt: decrypted.sentAt,
        gesture: decrypted.gesture,
      });
      if (decrypted.sender !== myRole) {
        ackedControlIds.push(decrypted.rowId);
      }
      continue;
    }

    if (decrypted.kind === "couple-meta") {
      if (!romanticMeta || decrypted.meta.updatedAt >= romanticMeta.updatedAt) {
        romanticMeta = decrypted.meta;
      }
      continue;
    }

    if (decrypted.partnerName) partnerName = decrypted.partnerName;
    messagesMap.set(decrypted.message.id, decrypted.message);
  }

  return {
    messages: Array.from(messagesMap.values()).sort(
      (a, b) => a.createdAt - b.createdAt
    ),
    reactions,
    edits,
    deletes,
    viewOnces,
    heartPulses,
    romanticMeta,
    ackedControlIds,
    partnerName,
  };
}

export async function sendReaction(
  code: string,
  targetMessageId: string,
  sender: Role,
  emoji: string
): Promise<void> {
  const [{ roomId, authToken }, id] = await Promise.all([
    roomCredentials(code),
    reactionRowId(targetMessageId, sender),
  ]);
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({
      v: 3,
      kind: "reaction",
      targetId: targetMessageId,
      sender,
      emoji,
    })
  );

  const response = await fetchWithRetry("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      upsert: true,
      notifyRecipient: false,
      message: {
        id,
        sender,
        msgType: "text",
        ciphertext,
        createdAt: Date.now(),
      },
    }),
  });

  if (!response.ok) {
    throw new Error("Could not save reaction");
  }
}

export async function sendEditEvent(
  code: string,
  targetMessageId: string,
  sender: Role,
  text: string,
  editedAt: number
): Promise<void> {
  const [{ roomId, authToken }, id] = await Promise.all([
    roomCredentials(code),
    editRowId(targetMessageId, sender),
  ]);
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({
      v: 3,
      kind: "edit",
      targetId: targetMessageId,
      sender,
      text,
      editedAt,
    })
  );

  const response = await fetchWithRetry("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      upsert: true,
      notifyRecipient: false,
      message: {
        id,
        sender,
        msgType: "text",
        ciphertext,
        createdAt: editedAt,
      },
    }),
  });

  if (!response.ok) {
    throw new Error("Could not sync message edit");
  }
}

export async function sendDeleteEvent(
  code: string,
  targetMessageId: string,
  sender: Role
): Promise<void> {
  const [{ roomId, authToken }, id] = await Promise.all([
    roomCredentials(code),
    deleteRowId(targetMessageId, sender),
  ]);
  const now = Date.now();
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({
      v: 3,
      kind: "delete",
      targetId: targetMessageId,
      sender,
    })
  );

  const response = await fetchWithRetry("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      upsert: true,
      notifyRecipient: false,
      message: {
        id,
        sender,
        msgType: "text",
        ciphertext,
        createdAt: now,
      },
    }),
  });

  if (!response.ok) {
    throw new Error("Could not sync message deletion");
  }
}

export async function sendViewOnceOpenedEvent(
  code: string,
  targetMessageId: string,
  sender: Role,
  viewedAt: number
): Promise<void> {
  const [{ roomId, authToken }, id] = await Promise.all([
    roomCredentials(code),
    viewOnceRowId(targetMessageId, sender),
  ]);
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({
      v: 3,
      kind: "view-once",
      targetId: targetMessageId,
      sender,
      viewedAt,
    })
  );

  await fetchWithRetry("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      upsert: true,
      notifyRecipient: false,
      message: {
        id,
        sender,
        msgType: "text",
        ciphertext,
        createdAt: viewedAt,
      },
    }),
  });
}

export async function sendHeartPulse(
  code: string,
  sender: Role,
  sentAt: number,
  gesture?: string
): Promise<void> {
  const [{ roomId, authToken }, id] = await Promise.all([
    roomCredentials(code),
    heartPulseRowId(sender),
  ]);
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({
      v: 3,
      kind: "heart-pulse",
      sender,
      sentAt,
      gesture,
    })
  );

  await fetchWithRetry("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      upsert: true,
      notifyRecipient: true,
      message: {
        id,
        sender,
        msgType: "text",
        ciphertext,
        createdAt: sentAt,
      },
    }),
  });
}

export async function sendRomanticMeta(
  code: string,
  sender: Role,
  meta: RomanticMeta
): Promise<void> {
  const [{ roomId, authToken }, id] = await Promise.all([
    roomCredentials(code),
    romanticMetaRowId(),
  ]);
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({
      v: 3,
      kind: "couple-meta",
      sender,
      meta,
    })
  );

  const response = await fetchWithRetry("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      upsert: true,
      notifyRecipient: false,
      message: {
        id,
        sender,
        msgType: "text",
        ciphertext,
        createdAt: meta.updatedAt || Date.now(),
      },
    }),
  });
  if (!response.ok) {
    throw new Error("Could not sync shared dates");
  }
}

export async function pruneServerMessages(
  code: string,
  role: Role,
  readOwnIds: string[],
  ackedControlIds: string[]
): Promise<void> {
  if (readOwnIds.length === 0 && ackedControlIds.length === 0) return;
  const { roomId, authToken } = await roomCredentials(code);
  await fetch("/api/messages/prune", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      roomId,
      authToken,
      role,
      readOwnIds,
      ackedControlIds,
    }),
  }).catch(() => undefined);
}

export async function deleteMessageOnServer(
  code: string,
  messageId: string,
  mediaId?: string
): Promise<void> {
  const { roomId, authToken } = await roomCredentials(code);
  const response = await fetchWithRetry("/api/messages/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roomId, authToken, messageId, mediaId }),
  });
  if (!response.ok) {
    throw new Error("Could not delete message");
  }
}

export async function markMessagesStatus(
  code: string,
  role: Role,
  deliveredIds: string[],
  readIds: string[],
  retryIfMissing = false
): Promise<string[]> {
  if (deliveredIds.length === 0 && readIds.length === 0) return [];
  const { roomId, authToken } = await roomCredentials(code);
  const sendReq = async () => {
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
    const json = (await response.json()) as { updatedIds?: string[] };
    return Array.isArray(json.updatedIds) ? json.updatedIds : [];
  };

  const updated = await sendReq();
  if (
    retryIfMissing &&
    updated.length < deliveredIds.length + readIds.length
  ) {
    await sleep(750);
    return sendReq();
  }
  return updated;
}

export async function uploadEncryptedImage(
  code: string,
  plainBytes: Uint8Array,
  mime: string,
  width?: number,
  height?: number,
  viewOnce = false,
  presetMediaId?: string
): Promise<MediaAttachment> {
  const { roomId, authToken } = await roomCredentials(code);
  const mediaId = presetMediaId || crypto.randomUUID();
  const { iv, encrypted } = await encryptBytes(code, plainBytes);
  if (encrypted.byteLength === 0 || encrypted.byteLength > 4 * 1024 * 1024) {
    throw new Error("Photo is too large to send — try a smaller photo.");
  }
  const body = new Uint8Array(encrypted.byteLength);
  body.set(encrypted);

  const response = await fetchWithRetry(
    "/api/media",
    {
      method: "POST",
      headers: {
        "x-room-id": roomId,
        Authorization: `Bearer ${authToken}`,
        "x-media-id": mediaId,
        "Content-Type": "application/octet-stream",
      },
      body: body.buffer,
    },
    2,
    30000
  );

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Could not upload image");
  }

  // Only cache locally after upload succeeds so retries stay clean
  if (!viewOnce) {
    await saveEncryptedMediaLocal(mediaId, encrypted).catch(() => undefined);
  }

  return {
    mediaId,
    iv,
    mime,
    width,
    height,
    viewOnce: viewOnce || undefined,
  };
}

export async function uploadEncryptedAudio(
  code: string,
  plainBytes: Uint8Array,
  mime: string,
  durationSec: number,
  viewOnce?: boolean
): Promise<MediaAttachment> {
  const { roomId, authToken } = await roomCredentials(code);
  const mediaId = crypto.randomUUID();
  const { iv, encrypted } = await encryptBytes(code, plainBytes);
  await saveEncryptedMediaLocal(mediaId, encrypted).catch(() => undefined);
  const body = new Uint8Array(encrypted.byteLength);
  body.set(encrypted);

  const response = await fetchWithRetry(
    "/api/media",
    {
      method: "POST",
      headers: {
        "x-room-id": roomId,
        Authorization: `Bearer ${authToken}`,
        "x-media-id": mediaId,
        "Content-Type": "application/octet-stream",
      },
      body: body.buffer,
    },
    2,
    25000
  );

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Could not upload voice note");
  }

  return {
    mediaId,
    iv,
    mime,
    durationSec,
    viewOnce: viewOnce || undefined,
  };
}

export const VIDEO_CHUNK_BYTES = 2_800_000;
export const MAX_ENCRYPTED_VIDEO_BYTES = 34 * 1024 * 1024; // ~34 MB (12 chunks × 2.8 MB)

export async function uploadEncryptedVideo(
  code: string,
  plainBytes: Uint8Array,
  mime: string,
  durationSec: number,
  width?: number,
  height?: number,
  onProgress?: (percent: number) => void,
  presetMediaId?: string,
  opts?: { isRound?: boolean; viewOnce?: boolean }
): Promise<MediaAttachment> {
  if (plainBytes.byteLength === 0 || plainBytes.byteLength > MAX_ENCRYPTED_VIDEO_BYTES) {
    throw new Error("Video must be smaller than 34 MB");
  }
  const { roomId, authToken } = await roomCredentials(code);
  const mediaId = presetMediaId || crypto.randomUUID();
  const totalChunks = Math.ceil(plainBytes.byteLength / VIDEO_CHUNK_BYTES);
  const chunkIds: string[] = [];
  const chunkIvs: string[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const start = i * VIDEO_CHUNK_BYTES;
    const end = Math.min(plainBytes.byteLength, start + VIDEO_CHUNK_BYTES);
    const slice = plainBytes.slice(start, end);
    const chunkId = totalChunks === 1 ? mediaId : crypto.randomUUID();
    const { iv, encrypted } = await encryptBytes(code, slice);

    await saveEncryptedMediaLocal(chunkId, encrypted).catch(() => undefined);

    const body = new Uint8Array(encrypted.byteLength);
    body.set(encrypted);
    const response = await fetchWithRetry(
      "/api/media",
      {
        method: "POST",
        headers: {
          "x-room-id": roomId,
          Authorization: `Bearer ${authToken}`,
          "x-media-id": chunkId,
          "Content-Type": "application/octet-stream",
        },
        body: body.buffer,
      },
      2,
      30000
    );

    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      throw new Error(errBody?.error || "Could not upload video chunk");
    }

    chunkIds.push(chunkId);
    chunkIvs.push(iv);
    onProgress?.(Math.round(((i + 1) / totalChunks) * 100));
  }

  return {
    mediaId,
    iv: chunkIvs[0],
    mime: mime || "video/mp4",
    width,
    height,
    durationSec,
    sizeBytes: plainBytes.byteLength,
    chunkIds: totalChunks > 1 ? chunkIds : undefined,
    chunkIvs: totalChunks > 1 ? chunkIvs : undefined,
    isRound: opts?.isRound || undefined,
    viewOnce: opts?.viewOnce || undefined,
  };
}

export const MAX_ENCRYPTED_FILE_BYTES = 34 * 1024 * 1024; // ~34 MB (12 chunks × 2.8 MB)

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\r\n\t\0]/g, "")
    .replace(/[\\/:*?"<>|]/g, "_")
    .trim();
  return (cleaned || "shared-file").slice(0, 120);
}

export async function uploadEncryptedFile(
  code: string,
  plainBytes: Uint8Array,
  mime: string,
  fileName: string,
  onProgress?: (percent: number) => void,
  presetMediaId?: string
): Promise<MediaAttachment> {
  if (
    plainBytes.byteLength === 0 ||
    plainBytes.byteLength > MAX_ENCRYPTED_FILE_BYTES
  ) {
    throw new Error("File must be between 1 byte and 34 MB");
  }
  const { roomId, authToken } = await roomCredentials(code);
  const mediaId = presetMediaId || crypto.randomUUID();
  const totalChunks = Math.ceil(plainBytes.byteLength / VIDEO_CHUNK_BYTES);
  const chunkIds: string[] = [];
  const chunkIvs: string[] = [];

  for (let i = 0; i < totalChunks; i++) {
    const start = i * VIDEO_CHUNK_BYTES;
    const end = Math.min(plainBytes.byteLength, start + VIDEO_CHUNK_BYTES);
    const slice = plainBytes.slice(start, end);
    const chunkId = totalChunks === 1 ? mediaId : crypto.randomUUID();
    const { iv, encrypted } = await encryptBytes(code, slice);

    await saveEncryptedMediaLocal(chunkId, encrypted).catch(() => undefined);

    const body = new Uint8Array(encrypted.byteLength);
    body.set(encrypted);
    const response = await fetchWithRetry(
      "/api/media",
      {
        method: "POST",
        headers: {
          "x-room-id": roomId,
          Authorization: `Bearer ${authToken}`,
          "x-media-id": chunkId,
          "Content-Type": "application/octet-stream",
        },
        body: body.buffer,
      },
      2,
      30000
    );

    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      throw new Error(errBody?.error || "Could not upload file chunk");
    }

    chunkIds.push(chunkId);
    chunkIvs.push(iv);
    onProgress?.(Math.round(((i + 1) / totalChunks) * 100));
  }

  return {
    mediaId,
    iv: chunkIvs[0],
    mime: mime || "application/octet-stream",
    fileName: sanitizeFileName(fileName),
    sizeBytes: plainBytes.byteLength,
    chunkIds: totalChunks > 1 ? chunkIds : undefined,
    chunkIvs: totalChunks > 1 ? chunkIvs : undefined,
  };
}

export async function deleteMediaOnServer(
  code: string,
  mediaId: string
): Promise<void> {
  const { roomId, authToken } = await roomCredentials(code);
  await fetch(`/api/media?mediaId=${encodeURIComponent(mediaId)}`, {
    method: "DELETE",
    headers: {
      "x-room-id": roomId,
      Authorization: `Bearer ${authToken}`,
    },
  }).catch(() => undefined);
}

export async function deleteAttachmentMediaOnServer(
  code: string,
  attachment?: MediaAttachment
): Promise<void> {
  if (!attachment) return;
  const ids = attachment.chunkIds?.length
    ? attachment.chunkIds
    : [attachment.mediaId];
  await Promise.all(ids.map((id) => deleteMediaOnServer(code, id)));
}

async function fetchMediaBytesWithRetry(
  roomId: string,
  authToken: string,
  mediaId: string,
  retries = 3
): Promise<Uint8Array> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(
        `/api/media?mediaId=${encodeURIComponent(mediaId)}`,
        {
          headers: {
            "x-room-id": roomId,
            Authorization: `Bearer ${authToken}`,
          },
          cache: attempt > 0 ? "no-store" : "default",
          signal: controller.signal,
        }
      );
      if (response.ok) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength > 0) return bytes;
        lastError = new Error("Empty media response");
      } else if (
        response.status === 404 ||
        response.status >= 500 ||
        response.status === 429
      ) {
        // 404 can briefly happen if Realtime beat the storage commit; retry with backoff
        lastError = new Error(`Could not load media (${response.status})`);
      } else {
        throw new Error(`Could not load media (${response.status})`);
      }
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < retries) {
      await sleep(550 * Math.pow(2, attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not load media");
}

export async function downloadEncryptedMediaUrl(
  code: string,
  attachment: MediaAttachment,
  _deleteAfterLocalSave = false,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (!attachment.iv) {
    throw new Error("Media is still uploading");
  }

  const chunkIds = attachment.chunkIds?.length
    ? attachment.chunkIds
    : [attachment.mediaId];
  const chunkIvs = attachment.chunkIvs?.length
    ? attachment.chunkIvs
    : [attachment.iv];

  const { roomId, authToken } = await roomCredentials(code);
  const plainParts: BlobPart[] = [];

  for (let i = 0; i < chunkIds.length; i++) {
    const cid = chunkIds[i];
    const civ = chunkIvs[i] || attachment.iv;
    const localEncrypted = await loadEncryptedMediaLocal(cid).catch(() => null);

    let plain: Uint8Array | null = null;
    if (localEncrypted && localEncrypted.byteLength > 0) {
      try {
        plain = await decryptBytes(code, civ, localEncrypted);
      } catch {
        // Cached local bytes are stale/corrupt; re-download fresh from server below
        plain = null;
      }
    }

    if (!plain) {
      const encrypted = await fetchMediaBytesWithRetry(roomId, authToken, cid);
      plain = await decryptBytes(code, civ, encrypted);
      if (plain.byteLength === 0) {
        throw new Error("Media file is empty");
      }
      // Cache locally ONLY after decryption succeeded — never delete regular shared media on server
      // so both phones, Gallery, Lightbox, and cache clears never trigger permanent 404s.
      await saveEncryptedMediaLocal(cid, encrypted).catch(() => undefined);
    }

    const copy = new Uint8Array(plain.byteLength);
    copy.set(plain);
    plainParts.push(copy.buffer);
    onProgress?.(Math.round(((i + 1) / chunkIds.length) * 100));
  }

  const totalBytes = plainParts.reduce(
    (sum, part) => sum + (part instanceof ArrayBuffer ? part.byteLength : 0),
    0
  );
  if (totalBytes === 0) {
    throw new Error("Media file is empty");
  }
  const blob = new Blob(plainParts, {
    type: attachment.mime || "application/octet-stream",
  });
  return URL.createObjectURL(blob);
}

export const downloadEncryptedImage = downloadEncryptedMediaUrl;

export async function downloadViewOnceImageUrl(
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
      cache: "no-store",
    }
  );
  if (!response.ok) {
    throw new Error("This view-once photo is no longer available");
  }
  const encrypted = new Uint8Array(await response.arrayBuffer());
  const plain = await decryptBytes(code, attachment.iv, encrypted);
  // Delete temporary encrypted blob immediately after decrypting into memory
  void deleteMediaOnServer(code, attachment.mediaId);
  const copy = new Uint8Array(plain.byteLength);
  copy.set(plain);
  const blob = new Blob([copy.buffer], {
    type: attachment.mime || "application/octet-stream",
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
