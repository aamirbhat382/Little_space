import { decryptMessage, encryptMessage, mailboxToken } from "./crypto";
import type { ChatMessage, Role } from "./types";

const API = "/api/messages";
const PUSH_API = "/api/push";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface ReceivedPacket {
  message: ChatMessage;
  url: string;
}

export interface MailboxBatch {
  messages: ReceivedPacket[];
  ackedMessageIds: string[];
  ackUrls: string[];
}

export interface PushConfigResponse {
  pushConfigured: boolean;
  publicKey: string | null;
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
      // Do not retry 4xx client errors or 503 missing-configuration responses
      if (response.ok || (response.status >= 400 && response.status < 500) || response.status === 503) {
        return response;
      }
      lastError = new Error(`Server returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < retries) {
      await sleep(500 * Math.pow(2, attempt));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Network request failed");
}

export async function sendPacket(
  code: string,
  sender: Role,
  text: string,
  messageId: string = crypto.randomUUID(),
  messageTime: number = Date.now()
): Promise<void> {
  const recipient: Role = sender === "A" ? "B" : "A";
  const token = await mailboxToken(code, recipient);
  const id = messageId;
  const createdAt = messageTime;
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({ v: 2, kind: "message", id, sender, createdAt, text })
  );

  const response = await fetchWithRetry(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token,
      notifyRecipient: true,
      packet: {
        id,
        sender,
        createdAt,
        expiresAt: Date.now() + SEVEN_DAYS_MS,
        ciphertext,
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Message could not be queued");
  }
}

export async function sendDeliveryReceipts(
  code: string,
  sender: Role,
  ackIds: string[]
): Promise<void> {
  if (ackIds.length === 0) return;
  const recipient: Role = sender === "A" ? "B" : "A";
  const token = await mailboxToken(code, recipient);
  const id = `ack-${crypto.randomUUID()}`;
  const createdAt = Date.now();
  const ciphertext = await encryptMessage(
    code,
    JSON.stringify({ v: 2, kind: "ack", id, sender, createdAt, ackIds })
  );

  const response = await fetchWithRetry(
    API,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        notifyRecipient: false,
        packet: {
          id,
          sender,
          createdAt,
          expiresAt: Date.now() + SEVEN_DAYS_MS,
          ciphertext,
        },
      }),
    },
    1
  );

  if (!response.ok) {
    throw new Error("Could not send delivery receipt");
  }
}

export async function receiveMailboxBatch(
  code: string,
  myRole: Role
): Promise<MailboxBatch> {
  const token = await mailboxToken(code, myRole);
  const response = await fetchWithRetry(
    API,
    {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    },
    1
  );

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Could not check the message queue");
  }

  const result = (await response.json()) as {
    messages: Array<{
      url: string;
      key?: string;
      packet: {
        id: string;
        sender: Role;
        createdAt: number;
        ciphertext: string;
      };
    }>;
  };

  const messages: ReceivedPacket[] = [];
  const ackedMessageIds: string[] = [];
  const ackUrls: string[] = [];

  for (const item of result.messages) {
    try {
      const plain = JSON.parse(
        await decryptMessage(code, item.packet.ciphertext)
      ) as {
        kind?: string;
        id?: string;
        text?: string;
        sender?: Role;
        createdAt?: number;
        ackIds?: string[];
      };

      if (plain.kind === "ack" && Array.isArray(plain.ackIds)) {
        for (const ackId of plain.ackIds) {
          if (typeof ackId === "string" && ackId.length > 0) {
            ackedMessageIds.push(ackId);
          }
        }
        ackUrls.push(item.url);
        continue;
      }

      if (
        !plain.id ||
        !["A", "B"].includes(String(plain.sender)) ||
        typeof plain.text !== "string"
      ) {
        continue;
      }

      messages.push({
        message: {
          id: plain.id,
          text: plain.text,
          sender: plain.sender as Role,
          createdAt: Number(plain.createdAt) || item.packet.createdAt,
          status: "delivered",
        },
        url: item.url,
      });
    } catch {
      // Keep unreadable packets until expiry for diagnosis
    }
  }

  return { messages, ackedMessageIds, ackUrls };
}

export async function receivePackets(
  code: string,
  myRole: Role
): Promise<ReceivedPacket[]> {
  const batch = await receiveMailboxBatch(code, myRole);
  return batch.messages;
}

export async function acknowledgePackets(
  code: string,
  myRole: Role,
  urls: string[]
): Promise<void> {
  if (urls.length === 0) return;
  const token = await mailboxToken(code, myRole);
  const response = await fetchWithRetry(
    `${API}/ack`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, urls }),
    },
    1
  );
  if (!response.ok) {
    throw new Error("Could not acknowledge queued messages");
  }
}

export async function acknowledgePacket(
  code: string,
  myRole: Role,
  url: string
): Promise<void> {
  await acknowledgePackets(code, myRole, [url]);
}

export async function fetchPushConfig(): Promise<PushConfigResponse> {
  const response = await fetch(`${PUSH_API}/config`, { cache: "no-store" });
  if (!response.ok) {
    return { pushConfigured: false, publicKey: null };
  }
  return (await response.json()) as PushConfigResponse;
}

export async function subscribeMailboxPush(
  code: string,
  myRole: Role,
  subscription: PushSubscriptionJSON
): Promise<void> {
  const token = await mailboxToken(code, myRole);
  const response = await fetch(`${PUSH_API}/subscribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, subscription }),
  });
  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    throw new Error(errBody?.error || "Could not register push notifications");
  }
}

export async function unsubscribeMailboxPush(
  code: string,
  myRole: Role,
  endpoint?: string
): Promise<void> {
  const token = await mailboxToken(code, myRole);
  await fetch(`${PUSH_API}/subscribe`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, endpoint }),
  });
}
