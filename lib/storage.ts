import { encryptMessage, decryptMessage } from "./crypto";
import type { Vault, ChatMessage, LocalProfile } from "./types";
const DB_NAME = "little-space-local";
const VERSION = 2;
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
    const tx = db.transaction("vault", "readwrite"); tx.objectStore("vault").put(vault, "main");
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
}
export async function clearVault(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vault", "messages"], "readwrite");
    tx.objectStore("vault").delete("main"); tx.objectStore("messages").clear();
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
}
export async function saveMessages(room: string, code: string, messages: ChatMessage[]): Promise<void> {
  const encrypted = await encryptMessage(code, JSON.stringify(messages));
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("messages", "readwrite"); tx.objectStore("messages").put(encrypted, room);
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
}
export async function loadMessages(room: string, code: string): Promise<ChatMessage[]> {
  const db = await openDb();
  const encrypted = await new Promise<string | null>((resolve, reject) => {
    const request = db.transaction("messages", "readonly").objectStore("messages").get(room);
    request.onsuccess = () => resolve((request.result as string) ?? null); request.onerror = () => reject(request.error);
  });
  if (!encrypted) return [];
  try { return JSON.parse(await decryptMessage(code, encrypted)) as ChatMessage[]; } catch { return []; }
}
export async function saveProfile(profile: LocalProfile): Promise<void> { localStorage.setItem("ls-profile", JSON.stringify(profile)); }
export async function loadProfile(): Promise<LocalProfile | null> {
  try { return JSON.parse(localStorage.getItem("ls-profile") || "null") as LocalProfile | null; } catch { return null; }
}
