import { decryptMessage, encryptMessage } from "./crypto";
import type { ChatMessage, LocalProfile, MessageStatus, RoomPrefs, Vault } from "./types";

const DB_NAME = "little-space-local";
const VERSION = 2;

const writeQueues = new Map<string, Promise<void>>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("vault")) db.createObjectStore("vault");
      if (!db.objectStoreNames.contains("messages")) db.createObjectStore("messages");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function normalizeStatus(status: unknown): MessageStatus {
  if (status === "sent" || status === "delivered" || status === "failed") {
    return status;
  }
  // Any message still marked "sending" or legacy "pending" after a reload did not finish uploading.
  return "failed";
}

export async function getVault(): Promise<Vault | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("vault", "readonly").objectStore("vault").get("main");
    request.onsuccess = () => resolve((request.result as Vault) ?? null);
    request.onerror = () => reject(request.error);
  });
}

export async function setVault(vault: Vault): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("vault", "readwrite");
    tx.objectStore("vault").put(vault, "main");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearVault(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vault", "messages"], "readwrite");
    tx.objectStore("vault").delete("main");
    tx.objectStore("messages").clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function saveMessages(
  room: string,
  code: string,
  messages: ChatMessage[]
): Promise<void> {
  const prev = writeQueues.get(room) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(async () => {
      const encrypted = await encryptMessage(code, JSON.stringify(messages));
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("messages", "readwrite");
        tx.objectStore("messages").put(encrypted, room);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    });

  writeQueues.set(room, next);
  return next;
}

export async function loadMessages(
  room: string,
  code: string
): Promise<ChatMessage[]> {
  const db = await openDb();
  const encrypted = await new Promise<string | null>((resolve, reject) => {
    const request = db
      .transaction("messages", "readonly")
      .objectStore("messages")
      .get(room);
    request.onsuccess = () => resolve((request.result as string) ?? null);
    request.onerror = () => reject(request.error);
  });
  if (!encrypted) return [];

  try {
    const parsed = JSON.parse(await decryptMessage(code, encrypted)) as Array<
      Omit<ChatMessage, "status"> & { status?: unknown }
    >;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const normalized: ChatMessage[] = [];
    for (const item of parsed) {
      if (!item || typeof item.id !== "string" || seen.has(item.id)) continue;
      seen.add(item.id);
      normalized.push({
        id: item.id,
        text: String(item.text ?? ""),
        sender: item.sender === "B" ? "B" : "A",
        createdAt: Number(item.createdAt) || Date.now(),
        status: normalizeStatus(item.status),
      });
    }
    return normalized.sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function saveProfile(profile: LocalProfile): Promise<void> {
  localStorage.setItem("ls-profile", JSON.stringify(profile));
}

export async function loadProfile(): Promise<LocalProfile | null> {
  try {
    return JSON.parse(
      localStorage.getItem("ls-profile") || "null"
    ) as LocalProfile | null;
  } catch {
    return null;
  }
}

export function loadRoomPrefs(room: string): RoomPrefs {
  try {
    const raw = localStorage.getItem(`ls-prefs-${room}`);
    if (!raw) {
      return { notificationsEnabled: false, autoLockOnHide: false };
    }
    const parsed = JSON.parse(raw) as Partial<RoomPrefs>;
    return {
      notificationsEnabled: Boolean(parsed.notificationsEnabled),
      autoLockOnHide: Boolean(parsed.autoLockOnHide),
    };
  } catch {
    return { notificationsEnabled: false, autoLockOnHide: false };
  }
}

export function saveRoomPrefs(room: string, prefs: RoomPrefs): void {
  try {
    localStorage.setItem(`ls-prefs-${room}`, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadNotifiedIds(room: string): Set<string> {
  try {
    const raw = localStorage.getItem(`ls-notified-${room}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v) => typeof v === "string")) : new Set();
  } catch {
    return new Set();
  }
}

export function saveNotifiedIds(room: string, ids: Set<string>): void {
  try {
    const trimmed = Array.from(ids).slice(-300);
    localStorage.setItem(`ls-notified-${room}`, JSON.stringify(trimmed));
  } catch {
    // Ignore
  }
}

export function loadPendingReceipts(room: string): string[] {
  try {
    const raw = localStorage.getItem(`ls-pending-acks-${room}`);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export function savePendingReceipts(room: string, ids: string[]): void {
  try {
    if (ids.length === 0) {
      localStorage.removeItem(`ls-pending-acks-${room}`);
    } else {
      localStorage.setItem(`ls-pending-acks-${room}`, JSON.stringify(Array.from(new Set(ids))));
    }
  } catch {
    // Ignore
  }
}

export function clearRoomLocalMeta(room?: string): void {
  try {
    localStorage.removeItem("ls-profile");
    if (room) {
      localStorage.removeItem(`ls-prefs-${room}`);
      localStorage.removeItem(`ls-notified-${room}`);
      localStorage.removeItem(`ls-pending-acks-${room}`);
    }
  } catch {
    // Ignore
  }
}
