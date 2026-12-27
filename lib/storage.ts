import {
  decryptMessage,
  encryptMessage,
  fromBase64Url,
  toBase64Url,
} from "./crypto";
import type {
  ChatMessage,
  DecoyNote,
  DisguiseConfig,
  GestureVault,
  LocalProfile,
  MessageStatus,
  RomanticMeta,
  RoomPrefs,
  Vault,
} from "./types";

const DB_NAME = "little-space-local";
const VERSION = 4;

const writeQueues = new Map<string, Promise<void>>();
const activeWrites = new Map<string, Promise<void>>();
const latestWritePayload = new Map<
  string,
  { code: string; messages: ChatMessage[] }
>();
const pendingSaveTimers = new Map<string, number>();
const pendingSaveData = new Map<string, { code: string; messages: ChatMessage[] }>();
const enc = new TextEncoder();
const dec = new TextDecoder();

const DEFAULT_DECOY_NOTES: DecoyNote[] = [
  {
    id: "decoy-1",
    title: "Weekly groceries",
    body: "Milk, sourdough bread, avocados, green tea, almonds, tomatoes, olive oil.",
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    id: "decoy-2",
    title: "Book quotes",
    body: "\"How we spend our days is, of course, how we spend our lives.\" — Annie Dillard",
    updatedAt: Date.now() - 86400000,
  },
  {
    id: "decoy-3",
    title: "Weekend reminders",
    body: "Water plants on Sunday morning, clean desk, pick up dry cleaning.",
    updatedAt: Date.now() - 3600000 * 5,
  },
];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("vault")) db.createObjectStore("vault");
      if (!db.objectStoreNames.contains("messages")) db.createObjectStore("messages");
      if (!db.objectStoreNames.contains("keys")) db.createObjectStore("keys");
      if (!db.objectStoreNames.contains("media")) db.createObjectStore("media");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
    request.onblocked = () => {
      dbPromise = null;
    };
  });
  return dbPromise;
}

function normalizeStatus(status: unknown): MessageStatus {
  if (
    status === "sent" ||
    status === "delivered" ||
    status === "read" ||
    status === "failed"
  ) {
    return status;
  }
  return "failed";
}

export async function getVault(): Promise<Vault | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db
      .transaction("vault", "readonly")
      .objectStore("vault")
      .get("main");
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

export async function saveGestureVaultPayload(payload: string): Promise<void> {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(payload)
  );
  const gVault: GestureVault = {
    iv: toBase64Url(iv),
    data: toBase64Url(new Uint8Array(encrypted)),
  };

  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["keys", "vault"], "readwrite");
    tx.objectStore("keys").put(key, "gesture");
    tx.objectStore("vault").put(gVault, "gesture");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function unlockGestureVaultPayload(): Promise<string | null> {
  const db = await openDb();
  const [key, gVault] = await new Promise<[CryptoKey | null, GestureVault | null]>(
    (resolve, reject) => {
      const tx = db.transaction(["keys", "vault"], "readonly");
      const kReq = tx.objectStore("keys").get("gesture");
      const vReq = tx.objectStore("vault").get("gesture");
      let k: CryptoKey | null = null;
      let v: GestureVault | null = null;
      kReq.onsuccess = () => {
        k = (kReq.result as CryptoKey) ?? null;
      };
      vReq.onsuccess = () => {
        v = (vReq.result as GestureVault) ?? null;
      };
      tx.oncomplete = () => resolve([k, v]);
      tx.onerror = () => reject(tx.error);
    }
  );

  if (!key || !gVault) return null;
  try {
    const ivBytes = fromBase64Url(gVault.iv);
    const dataBytes = fromBase64Url(gVault.data);
    const ivBuf = new Uint8Array(ivBytes.byteLength);
    ivBuf.set(ivBytes);
    const dataBuf = new Uint8Array(dataBytes.byteLength);
    dataBuf.set(dataBytes);

    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: ivBuf.buffer },
      key,
      dataBuf.buffer
    );
    return dec.decode(plain);
  } catch {
    return null;
  }
}

export async function clearVault(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["vault", "messages", "keys", "media"], "readwrite");
    tx.objectStore("vault").clear();
    tx.objectStore("messages").clear();
    tx.objectStore("keys").clear();
    tx.objectStore("media").clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function saveMessages(
  room: string,
  code: string,
  messages: ChatMessage[]
): Promise<void> {
  const existingTimer = pendingSaveTimers.get(room);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    pendingSaveTimers.delete(room);
  }
  pendingSaveData.delete(room);
  latestWritePayload.set(room, { code, messages });

  const existing = activeWrites.get(room);
  if (existing) {
    return existing;
  }

  const loop = (async () => {
    while (true) {
      const item = latestWritePayload.get(room);
      if (!item) break;
      latestWritePayload.delete(room);
      const encrypted = await encryptMessage(
        item.code,
        JSON.stringify(item.messages)
      );
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("messages", "readwrite");
        tx.objectStore("messages").put(encrypted, room);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  })().finally(() => {
    if (activeWrites.get(room) === loop) {
      activeWrites.delete(room);
    }
  });

  activeWrites.set(room, loop);
  writeQueues.set(room, loop);
  return loop;
}

export function scheduleSaveMessages(
  room: string,
  code: string,
  messages: ChatMessage[],
  delayMs = 400
): void {
  pendingSaveData.set(room, { code, messages });
  const existingTimer = pendingSaveTimers.get(room);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }
  const timer = window.setTimeout(() => {
    pendingSaveTimers.delete(room);
    const data = pendingSaveData.get(room);
    if (data) {
      pendingSaveData.delete(room);
      void saveMessages(room, data.code, data.messages);
    }
  }, delayMs);
  pendingSaveTimers.set(room, timer);
}

export async function flushScheduledSaves(room: string): Promise<void> {
  const existingTimer = pendingSaveTimers.get(room);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    pendingSaveTimers.delete(room);
  }
  const data = pendingSaveData.get(room);
  if (data) {
    pendingSaveData.delete(room);
    await saveMessages(room, data.code, data.messages);
    return;
  }
  const running = activeWrites.get(room);
  if (running) {
    await running.catch(() => undefined);
  }
}

export async function loadMessages(
  room: string,
  code: string
): Promise<ChatMessage[]> {
  const pendingWrite = writeQueues.get(room);
  if (pendingWrite) {
    await pendingWrite.catch(() => undefined);
  }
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
      Partial<ChatMessage> & { status?: unknown }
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
        msgType:
          item.msgType === "image" ||
          item.msgType === "video" ||
          item.msgType === "audio" ||
          item.msgType === "call"
            ? item.msgType
            : "text",
        createdAt: Number(item.createdAt) || Date.now(),
        editedAt:
          typeof item.editedAt === "number" && Number.isFinite(item.editedAt)
            ? item.editedAt
            : undefined,
        viewedOnceAt:
          typeof item.viewedOnceAt === "number" &&
          Number.isFinite(item.viewedOnceAt)
            ? item.viewedOnceAt
            : undefined,
        expiresAt:
          typeof (item as Partial<ChatMessage>).expiresAt === "number" &&
          Number.isFinite((item as Partial<ChatMessage>).expiresAt)
            ? (item as Partial<ChatMessage>).expiresAt
            : undefined,
        starred: Boolean((item as Partial<ChatMessage>).starred),
        status: normalizeStatus(item.status),
        replyTo: item.replyTo,
        media: item.media,
        callMeta: item.callMeta,
        reactions: item.reactions,
      });
    }
    const now = Date.now();
    return normalized
      .filter((m) => !m.expiresAt || m.expiresAt > now)
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function saveEncryptedMediaLocal(
  mediaId: string,
  encryptedBytes: Uint8Array
): Promise<void> {
  const copy = new Uint8Array(encryptedBytes.byteLength);
  copy.set(encryptedBytes);
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("media", "readwrite");
    tx.objectStore("media").put(copy.buffer, mediaId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadEncryptedMediaLocal(
  mediaId: string
): Promise<Uint8Array | null> {
  const db = await openDb();
  const buf = await new Promise<ArrayBuffer | null>((resolve, reject) => {
    const req = db
      .transaction("media", "readonly")
      .objectStore("media")
      .get(mediaId);
    req.onsuccess = () => resolve((req.result as ArrayBuffer) ?? null);
    req.onerror = () => reject(req.error);
  });
  return buf ? new Uint8Array(buf) : null;
}

export async function removeEncryptedMediaLocal(mediaId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("media", "readwrite");
    tx.objectStore("media").delete(mediaId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function hashPinLocally(pin: string): Promise<string> {
  const bytes = enc.encode(`ls-pin-v1:${pin}`);
  const buf = new Uint8Array(bytes.byteLength);
  buf.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", buf.buffer);
  return toBase64Url(new Uint8Array(digest));
}

export function loadDisguiseConfig(): DisguiseConfig {
  try {
    const raw = localStorage.getItem("ls-disguise-config");
    if (!raw) {
      return {
        decoyPinHash: "",
        fakeAiPinHash: "",
        anyWrongPinOpensDecoy: true,
        gestureUnlockEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<DisguiseConfig>;
    return {
      decoyPinHash: typeof parsed.decoyPinHash === "string" ? parsed.decoyPinHash : "",
      fakeAiPinHash: typeof parsed.fakeAiPinHash === "string" ? parsed.fakeAiPinHash : "",
      anyWrongPinOpensDecoy:
        parsed.anyWrongPinOpensDecoy === undefined
          ? true
          : Boolean(parsed.anyWrongPinOpensDecoy),
      gestureUnlockEnabled:
        parsed.gestureUnlockEnabled === undefined
          ? true
          : Boolean(parsed.gestureUnlockEnabled),
    };
  } catch {
    return {
      decoyPinHash: "",
      fakeAiPinHash: "",
      anyWrongPinOpensDecoy: true,
      gestureUnlockEnabled: true,
    };
  }
}

export function saveDisguiseConfig(config: DisguiseConfig): void {
  try {
    localStorage.setItem("ls-disguise-config", JSON.stringify(config));
  } catch {
    // Ignore
  }
}

export function loadDecoyNotes(): DecoyNote[] {
  try {
    const raw = localStorage.getItem("ls-decoy-notes");
    if (!raw) return DEFAULT_DECOY_NOTES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_DECOY_NOTES;
    return parsed.filter(
      (n): n is DecoyNote =>
        Boolean(n && typeof n.id === "string" && typeof n.title === "string")
    );
  } catch {
    return DEFAULT_DECOY_NOTES;
  }
}

export function saveDecoyNotes(notes: DecoyNote[]): void {
  try {
    localStorage.setItem("ls-decoy-notes", JSON.stringify(notes));
  } catch {
    // Ignore
  }
}

export function loadThemeDark(): boolean {
  try {
    return localStorage.getItem("ls-theme") === "dark";
  } catch {
    return false;
  }
}

export function saveThemeDark(dark: boolean): void {
  try {
    localStorage.setItem("ls-theme", dark ? "dark" : "light");
  } catch {
    // Ignore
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

export const PUSH_DISGUISE_COPY: Record<
  "default" | "journal" | "notes" | "backup",
  { label: string; title: string; body: string }
> = {
  default: {
    label: "Default",
    title: "Little Space",
    body: "You have a new note waiting.",
  },
  journal: {
    label: "Journal",
    title: "Daily Journal",
    body: "Your evening reflection prompt is ready.",
  },
  notes: {
    label: "Study Notes",
    title: "Study Notes",
    body: "A checklist item was updated.",
  },
  backup: {
    label: "Local Backup",
    title: "Notes Sync",
    body: "Local notebook backup completed.",
  },
};

export function resolvePushCover(prefs: RoomPrefs): { title: string; body: string } {
  const preset = prefs.pushDisguisePreset || "default";
  if (preset === "custom") {
    const title = (prefs.pushCustomTitle || "").trim().slice(0, 48);
    const body = (prefs.pushCustomBody || "").trim().slice(0, 96);
    if (title || body) {
      return {
        title: title || PUSH_DISGUISE_COPY.journal.title,
        body: body || PUSH_DISGUISE_COPY.journal.body,
      };
    }
  }
  const key = preset === "custom" ? "journal" : preset;
  const entry = PUSH_DISGUISE_COPY[key] || PUSH_DISGUISE_COPY.default;
  return { title: entry.title, body: entry.body };
}

export async function savePushCoverLocal(
  title: string,
  body: string
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("keys", "readwrite");
      tx.objectStore("keys").put({ title, body }, "ls-push-cover");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB failures
  }
}

export function loadDraft(room: string): string {
  try {
    return localStorage.getItem(`ls-draft-${room}`) || "";
  } catch {
    return "";
  }
}

export function saveDraft(room: string, text: string): void {
  try {
    if (text) {
      localStorage.setItem(`ls-draft-${room}`, text.slice(0, 3000));
    } else {
      localStorage.removeItem(`ls-draft-${room}`);
    }
  } catch {
    // Ignore
  }
}

export function loadRoomPrefs(room: string): RoomPrefs {
  try {
    const raw = localStorage.getItem(`ls-prefs-${room}`);
    if (!raw) {
      return {
        notificationsEnabled: false,
        autoLockOnHide: true,
        chatTheme: "warm-paper",
        chatWallpaper: "as-doodle",
        disappearAfterSec: 0,
        pushDisguisePreset: "default",
        chatSoundEnabled: true,
        sendSoundEnabled: true,
        hapticsEnabled: true,
        notificationSound: "chime",
        fontSize: "normal",
        enterToSend: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<RoomPrefs>;
    const preset = parsed.pushDisguisePreset;
    const validPreset =
      preset === "journal" ||
      preset === "notes" ||
      preset === "backup" ||
      preset === "custom"
        ? preset
        : "default";
    const sound = parsed.notificationSound;
    const validSound =
      sound === "bell" || sound === "pop" || sound === "droplet" || sound === "none"
        ? sound
        : "chime";
    const wp = parsed.chatWallpaper;
    const validWallpaper =
      wp === "none" || wp === "dots" || wp === "glow" || wp === "custom"
        ? wp
        : "as-doodle";
    const wpOpacity =
      typeof parsed.customWallpaperOpacity === "number" &&
      Number.isFinite(parsed.customWallpaperOpacity)
        ? Math.min(0.95, Math.max(0.15, parsed.customWallpaperOpacity))
        : 0.45;
    const wpBlur =
      typeof parsed.customWallpaperBlur === "number" &&
      Number.isFinite(parsed.customWallpaperBlur)
        ? Math.min(12, Math.max(0, parsed.customWallpaperBlur))
        : 0;
    const fs = parsed.fontSize;
    const validFontSize =
      fs === "compact" || fs === "cozy" ? fs : "normal";
    return {
      notificationsEnabled: Boolean(parsed.notificationsEnabled),
      autoLockOnHide:
        parsed.autoLockOnHide === undefined ? true : Boolean(parsed.autoLockOnHide),
      chatTheme:
        typeof parsed.chatTheme === "string" ? parsed.chatTheme : "warm-paper",
      chatWallpaper: validWallpaper,
      customWallpaperOpacity: wpOpacity,
      customWallpaperBlur: wpBlur,
      disappearAfterSec:
        typeof parsed.disappearAfterSec === "number" &&
        Number.isFinite(parsed.disappearAfterSec) &&
        parsed.disappearAfterSec > 0
          ? parsed.disappearAfterSec
          : 0,
      pushDisguisePreset: validPreset,
      pushCustomTitle:
        typeof parsed.pushCustomTitle === "string" ? parsed.pushCustomTitle : "",
      pushCustomBody:
        typeof parsed.pushCustomBody === "string" ? parsed.pushCustomBody : "",
      partnerNickname:
        typeof parsed.partnerNickname === "string"
          ? parsed.partnerNickname.slice(0, 24)
          : "",
      chatSoundEnabled:
        parsed.chatSoundEnabled === undefined
          ? validSound !== "none"
          : Boolean(parsed.chatSoundEnabled),
      sendSoundEnabled:
        parsed.sendSoundEnabled === undefined
          ? true
          : Boolean(parsed.sendSoundEnabled),
      hapticsEnabled:
        parsed.hapticsEnabled === undefined
          ? true
          : Boolean(parsed.hapticsEnabled),
      notificationSound: validSound,
      fontSize: validFontSize,
      enterToSend: Boolean(parsed.enterToSend),
      myBio:
        typeof parsed.myBio === "string" ? parsed.myBio.slice(0, 120) : "",
    };
  } catch {
    return {
      notificationsEnabled: false,
      autoLockOnHide: true,
      chatTheme: "warm-paper",
      chatWallpaper: "as-doodle",
      disappearAfterSec: 0,
      pushDisguisePreset: "default",
      chatSoundEnabled: true,
      sendSoundEnabled: true,
      hapticsEnabled: true,
      notificationSound: "chime",
      fontSize: "normal",
      enterToSend: false,
    };
  }
}

export function saveRoomPrefs(room: string, prefs: RoomPrefs): void {
  try {
    localStorage.setItem(`ls-prefs-${room}`, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
  const cover = resolvePushCover(prefs);
  void savePushCoverLocal(cover.title, cover.body);
}

export function loadNotifiedIds(room: string): Set<string> {
  try {
    const raw = localStorage.getItem(`ls-notified-${room}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr)
      ? new Set(arr.filter((v) => typeof v === "string"))
      : new Set();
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

export function loadPartnerName(room: string): string | null {
  try {
    return localStorage.getItem(`ls-partner-${room}`);
  } catch {
    return null;
  }
}

export function savePartnerName(room: string, name: string): void {
  try {
    if (name.trim()) {
      localStorage.setItem(`ls-partner-${room}`, name.trim().slice(0, 24));
    }
  } catch {
    // Ignore
  }
}

export function loadPartnerLastSeen(room: string): number | null {
  try {
    const raw = localStorage.getItem(`ls-lastseen-${room}`);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function savePartnerLastSeen(room: string, ts: number): void {
  try {
    if (Number.isFinite(ts) && ts > 0) {
      localStorage.setItem(`ls-lastseen-${room}`, String(Math.round(ts)));
    }
  } catch {
    // Ignore
  }
}

export function loadCustomWallpaper(room: string): string | null {
  try {
    const val = localStorage.getItem(`ls-wallpaper-${room}`);
    return val && val.startsWith("data:image/") ? val : null;
  } catch {
    return null;
  }
}

export function saveCustomWallpaper(room: string, dataUrl: string): boolean {
  try {
    localStorage.setItem(`ls-wallpaper-${room}`, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function removeCustomWallpaper(room: string): void {
  try {
    localStorage.removeItem(`ls-wallpaper-${room}`);
  } catch {
    // Ignore
  }
}

export function normalizeRomanticMeta(
  raw: Partial<RomanticMeta> | null | undefined,
  fallbackUpdatedAt = 0
): RomanticMeta {
  if (!raw || typeof raw !== "object") return { updatedAt: fallbackUpdatedAt };

  const moods: RomanticMeta["moods"] = {};
  if (raw.moods && typeof raw.moods === "object") {
    for (const r of ["A", "B"] as const) {
      const m = raw.moods[r];
      if (m && typeof m.emoji === "string" && typeof m.label === "string") {
        moods[r] = {
          emoji: m.emoji.slice(0, 8),
          label: m.label.slice(0, 32),
          updatedAt: Number(m.updatedAt) || 0,
        };
      }
    }
  }

  const bucketList = Array.isArray(raw.bucketList)
    ? raw.bucketList
        .filter((item) => item && typeof item.id === "string" && typeof item.text === "string")
        .slice(0, 60)
        .map((item) => ({
          id: item.id,
          text: item.text.slice(0, 140),
          done: Boolean(item.done),
          addedBy: item.addedBy === "B" ? ("B" as const) : ("A" as const),
          createdAt: Number(item.createdAt) || 0,
        }))
    : undefined;

  const sharedNotes = Array.isArray(raw.sharedNotes)
    ? raw.sharedNotes
        .filter((n) => n && typeof n.id === "string" && typeof n.body === "string")
        .slice(0, 30)
        .map((n) => ({
          id: n.id,
          title: typeof n.title === "string" ? n.title.slice(0, 60) : "",
          body: n.body.slice(0, 500),
          author: n.author === "B" ? ("B" as const) : ("A" as const),
          updatedAt: Number(n.updatedAt) || 0,
        }))
    : undefined;

  let dailyAnswers: RomanticMeta["dailyAnswers"];
  if (
    raw.dailyAnswers &&
    typeof raw.dailyAnswers.dateKey === "string" &&
    typeof raw.dailyAnswers.questionIndex === "number"
  ) {
    const ans: Partial<Record<"A" | "B", string>> = {};
    if (typeof raw.dailyAnswers.answers?.A === "string") {
      ans.A = raw.dailyAnswers.answers.A.slice(0, 280);
    }
    if (typeof raw.dailyAnswers.answers?.B === "string") {
      ans.B = raw.dailyAnswers.answers.B.slice(0, 280);
    }
    dailyAnswers = {
      dateKey: raw.dailyAnswers.dateKey,
      questionIndex: raw.dailyAnswers.questionIndex,
      answers: ans,
    };
  }

  const capsuleNotes = Array.isArray(raw.capsuleNotes)
    ? raw.capsuleNotes
        .filter((c) => c && typeof c.id === "string" && typeof c.text === "string")
        .slice(0, 20)
        .map((c) => ({
          id: c.id,
          sender: c.sender === "B" ? ("B" as const) : ("A" as const),
          text: c.text.slice(0, 400),
          unlockAt: Number(c.unlockAt) || 0,
          createdAt: Number(c.createdAt) || 0,
        }))
    : undefined;

  const importantDates = Array.isArray(raw.importantDates)
    ? raw.importantDates
        .filter((d) => d && typeof d.id === "string" && typeof d.title === "string" && typeof d.date === "string")
        .slice(0, 15)
        .map((d) => ({
          id: d.id,
          title: d.title.slice(0, 48),
          date: d.date,
        }))
    : undefined;

  const milestones = Array.isArray(raw.milestones)
    ? raw.milestones
        .filter((m) => m && typeof m.id === "string" && typeof m.title === "string" && typeof m.date === "string")
        .slice(0, 30)
        .map((m) => ({
          id: m.id,
          title: m.title.slice(0, 60),
          date: m.date,
          note: typeof m.note === "string" ? m.note.slice(0, 240) : "",
          author: m.author === "B" ? ("B" as const) : ("A" as const),
          createdAt: Number(m.createdAt) || 0,
        }))
    : undefined;

  const avatars: RomanticMeta["avatars"] = {};
  if (raw.avatars && typeof raw.avatars === "object") {
    for (const r of ["A", "B"] as const) {
      const av = raw.avatars[r];
      if (typeof av === "string" && av.startsWith("data:image/") && av.length <= 95_000) {
        avatars[r] = av;
      }
    }
  }

  const bios: RomanticMeta["bios"] = {};
  if (raw.bios && typeof raw.bios === "object") {
    for (const r of ["A", "B"] as const) {
      const b = raw.bios[r];
      if (typeof b === "string" && b.trim()) {
        bios[r] = b.trim().slice(0, 100);
      }
    }
  }

  return {
    togetherSince:
      typeof raw.togetherSince === "string" ? raw.togetherSince : "",
    milestoneTitle:
      typeof raw.milestoneTitle === "string" ? raw.milestoneTitle : "",
    milestoneDate:
      typeof raw.milestoneDate === "string" ? raw.milestoneDate : "",
    pinnedNote: typeof raw.pinnedNote === "string" ? raw.pinnedNote : "",
    pinnedMessageId:
      typeof raw.pinnedMessageId === "string" ? raw.pinnedMessageId : undefined,
    pinnedMessagePreview:
      typeof raw.pinnedMessagePreview === "string"
        ? raw.pinnedMessagePreview.slice(0, 120)
        : undefined,
    moods: Object.keys(moods).length > 0 ? moods : undefined,
    avatars: Object.keys(avatars).length > 0 ? avatars : undefined,
    bios: Object.keys(bios).length > 0 ? bios : undefined,
    bucketList,
    sharedNotes,
    dailyAnswers,
    capsuleNotes,
    importantDates,
    milestones,
    updatedAt: Number(raw.updatedAt) || fallbackUpdatedAt,
  };
}

export function loadRomanticMeta(room: string): RomanticMeta {
  try {
    const raw = localStorage.getItem(`ls-romantic-${room}`);
    if (!raw) return { updatedAt: 0 };
    return normalizeRomanticMeta(JSON.parse(raw) as Partial<RomanticMeta>, 0);
  } catch {
    return { updatedAt: 0 };
  }
}

export function saveRomanticMeta(room: string, meta: RomanticMeta): void {
  try {
    localStorage.setItem(`ls-romantic-${room}`, JSON.stringify(meta));
  } catch {
    // Ignore
  }
}

export function clearRoomLocalMeta(room?: string): void {
  try {
    localStorage.removeItem("ls-profile");
    localStorage.removeItem("ls-disguise-config");
    localStorage.removeItem("ls-decoy-notes");
    if (room) {
      localStorage.removeItem(`ls-prefs-${room}`);
      localStorage.removeItem(`ls-notified-${room}`);
      localStorage.removeItem(`ls-partner-${room}`);
      localStorage.removeItem(`ls-draft-${room}`);
      localStorage.removeItem(`ls-romantic-${room}`);
    }
  } catch {
    // Ignore
  }
}
