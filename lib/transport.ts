import { encryptMessage, decryptMessage, mailboxToken } from "./crypto";
import type { ChatMessage, Role } from "./types";
const API = "/api/messages";
export interface ReceivedPacket { message: ChatMessage; url: string; }
export async function sendPacket(code: string, sender: Role, text: string, messageId: string = crypto.randomUUID(), messageTime: number = Date.now()): Promise<void> {
  const recipient: Role = sender === "A" ? "B" : "A";
  const token = await mailboxToken(code, recipient);
  const id = messageId;
  const createdAt = messageTime;
  const ciphertext = await encryptMessage(code, JSON.stringify({ id, sender, createdAt, text }));
  const response = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, packet: { id, sender, createdAt, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, ciphertext } }) });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || "Message could not be queued");
}
export async function receivePackets(code: string, myRole: Role): Promise<ReceivedPacket[]> {
  const token = await mailboxToken(code, myRole);
  const response = await fetch(API, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (!response.ok) throw new Error("Could not check the message queue");
  const result = await response.json() as { messages: Array<{url:string;packet:{id:string;sender:Role;createdAt:number;ciphertext:string}}> };
  const messages: ReceivedPacket[] = [];
  for (const item of result.messages) {
    try {
      const plain = JSON.parse(await decryptMessage(code, item.packet.ciphertext)) as { id: string; text: string; sender: Role; createdAt: number };
      if (!plain.id || !["A", "B"].includes(plain.sender) || typeof plain.text !== "string") continue;
      messages.push({ message: { id: plain.id, text: plain.text, sender: plain.sender, createdAt: plain.createdAt, status: "delivered" }, url: item.url });
    } catch { /* Keep unreadable packets until their expiry for diagnosis. */ }
  }
  return messages;
}
export async function acknowledgePacket(code: string, myRole: Role, url: string): Promise<void> {
  const token = await mailboxToken(code, myRole);
  await fetch(`${API}/ack`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, url }) });
}
