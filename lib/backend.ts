import { createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  getSupabaseAdmin,
  getSupabaseKeyError,
  isSupabaseConfigured,
} from "./supabase-admin";

export const ROOM_ID_RE = /^[a-f0-9]{64}$/;
export const AUTH_TOKEN_RE = /^[A-Za-z0-9_-]{40,60}$/;
export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BackendMode = "supabase" | "local-dev" | "unconfigured";

export class BackendNotConfiguredError extends Error {
  constructor(message?: string) {
    super(
      message ||
        "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY."
    );
    this.name = "BackendNotConfiguredError";
  }
}

export class RoomAuthError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.name = "RoomAuthError";
    this.status = status;
  }
}

export interface RoomRecord {
  room_id: string;
  auth_hash: string;
  slot_a_claimed: boolean;
  slot_b_claimed: boolean;
  sealed: boolean;
  created_at: string;
}

export interface StoredMessageRow {
  id: string;
  room_id: string;
  sender: "A" | "B";
  msg_type: "text" | "image" | "video" | "audio" | "file" | "call";
  ciphertext: string;
  status: "sent" | "delivered" | "read";
  created_at: number;
  delivered_at: number | null;
  read_at: number | null;
}

export interface StoredSignalRow {
  id: string;
  room_id: string;
  sender: "A" | "B";
  signal_type: "offer" | "answer" | "ice" | "hangup" | "reject" | "busy";
  ciphertext: string;
  created_at: number;
}

export interface StoredPushRow {
  room_id: string;
  role: "A" | "B";
  endpoint: string;
  subscription: {
    endpoint: string;
    expirationTime?: number | null;
    keys: { p256dh: string; auth: string };
  };
  updated_at: string;
}

interface LocalDbState {
  rooms: Record<string, RoomRecord>;
  messages: Record<string, StoredMessageRow[]>;
  signals: Record<string, StoredSignalRow[]>;
  push: Record<string, StoredPushRow[]>;
}

const LOCAL_DIR = path.join(process.cwd(), ".local-queue");
const LOCAL_DB_FILE = path.join(LOCAL_DIR, "db.json");
const LOCAL_MEDIA_DIR = path.join(LOCAL_DIR, "media");
const roomAuthCache = new Map<string, { record: RoomRecord; expiresAt: number }>();

let localWriteLock: Promise<void> = Promise.resolve();

export function getBackendMode(): BackendMode {
  if (isSupabaseConfigured()) return "supabase";
  if (!process.env.VERCEL) return "local-dev";
  return "unconfigured";
}

function ensureBackend(): Exclude<BackendMode, "unconfigured"> {
  const keyErr = getSupabaseKeyError();
  if (keyErr) {
    throw new BackendNotConfiguredError(keyErr);
  }
  const mode = getBackendMode();
  if (mode === "unconfigured") {
    throw new BackendNotConfiguredError();
  }
  return mode;
}

export function hashAuthToken(authToken: string): string {
  return createHash("sha256").update(authToken).digest("hex");
}

function safeHashEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

async function withLocalDb<T>(
  mutator: (db: LocalDbState) => Promise<T> | T,
  persist = false
): Promise<T> {
  let result!: T;
  const run = localWriteLock.then(async () => {
    let db: LocalDbState = { rooms: {}, messages: {}, signals: {}, push: {} };
    try {
      const raw = await readFile(LOCAL_DB_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalDbState>;
      db = {
        rooms: parsed.rooms || {},
        messages: parsed.messages || {},
        signals: parsed.signals || {},
        push: parsed.push || {},
      };
    } catch {
      // Initial empty local db
    }
    result = await mutator(db);
    if (persist) {
      await mkdir(LOCAL_DIR, { recursive: true });
      await writeFile(LOCAL_DB_FILE, JSON.stringify(db), "utf8");
    }
  });
  localWriteLock = run.catch(() => undefined);
  await run;
  return result;
}

export async function verifyRoomAuth(
  roomId: string,
  authToken: string,
  bypassCache = false
): Promise<RoomRecord> {
  if (!ROOM_ID_RE.test(roomId) || !AUTH_TOKEN_RE.test(authToken)) {
    throw new RoomAuthError("Invalid room credentials", 400);
  }
  const mode = ensureBackend();
  const expectedHash = hashAuthToken(authToken);
  const cacheKey = `${roomId}:${expectedHash}`;

  if (!bypassCache) {
    const cached = roomAuthCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.record;
    }
  }

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("ls_rooms")
      .select("*")
      .eq("room_id", roomId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) throw new RoomAuthError("Space not found", 404);
    if (!safeHashEqual(data.auth_hash, expectedHash)) {
      throw new RoomAuthError("Unauthorized room access", 403);
    }
    const record = data as RoomRecord;
    roomAuthCache.set(cacheKey, { record, expiresAt: Date.now() + 120_000 });
    return record;
  }

  return withLocalDb((db) => {
    const room = db.rooms[roomId];
    if (!room) throw new RoomAuthError("Space not found", 404);
    if (!safeHashEqual(room.auth_hash, expectedHash)) {
      throw new RoomAuthError("Unauthorized room access", 403);
    }
    return room;
  });
}

export async function createRoom(
  roomId: string,
  authToken: string
): Promise<RoomRecord> {
  if (!ROOM_ID_RE.test(roomId) || !AUTH_TOKEN_RE.test(authToken)) {
    throw new RoomAuthError("Invalid room credentials", 400);
  }
  const mode = ensureBackend();
  const authHash = hashAuthToken(authToken);

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { data: existing, error: fetchErr } = await sb
      .from("ls_rooms")
      .select("*")
      .eq("room_id", roomId)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);

    if (existing) {
      if (!safeHashEqual(existing.auth_hash, authHash)) {
        throw new RoomAuthError("Room already exists", 409);
      }
      return existing as RoomRecord;
    }

    const { data, error } = await sb
      .from("ls_rooms")
      .insert({
        room_id: roomId,
        auth_hash: authHash,
        slot_a_claimed: true,
        slot_b_claimed: false,
        sealed: false,
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);
    return data as RoomRecord;
  }

  return withLocalDb((db) => {
    const existing = db.rooms[roomId];
    if (existing) {
      if (!safeHashEqual(existing.auth_hash, authHash)) {
        throw new RoomAuthError("Room already exists", 409);
      }
      return existing;
    }
    const created: RoomRecord = {
      room_id: roomId,
      auth_hash: authHash,
      slot_a_claimed: true,
      slot_b_claimed: false,
      sealed: false,
      created_at: new Date().toISOString(),
    };
    db.rooms[roomId] = created;
    return created;
  }, true);
}

export async function joinRoom(
  roomId: string,
  authToken: string
): Promise<RoomRecord> {
  const room = await verifyRoomAuth(roomId, authToken, true);
  if (room.sealed || room.slot_b_claimed) {
    throw new RoomAuthError(
      "This private space already has 2 members and is locked.",
      403
    );
  }

  const mode = ensureBackend();
  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("ls_rooms")
      .update({ slot_b_claimed: true, sealed: true })
      .eq("room_id", roomId)
      .eq("slot_b_claimed", false)
      .eq("sealed", false)
      .select("*")
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) {
      throw new RoomAuthError(
        "This private space already has 2 members and is locked.",
        403
      );
    }
    return data as RoomRecord;
  }

  return withLocalDb((db) => {
    const current = db.rooms[roomId];
    if (!current || current.sealed || current.slot_b_claimed) {
      throw new RoomAuthError(
        "This private space already has 2 members and is locked.",
        403
      );
    }
    current.slot_b_claimed = true;
    current.sealed = true;
    return current;
  }, true);
}

export async function setRoomSealed(
  roomId: string,
  authToken: string,
  sealed: boolean
): Promise<RoomRecord> {
  await verifyRoomAuth(roomId, authToken, true);
  roomAuthCache.delete(`${roomId}:${hashAuthToken(authToken)}`);
  const mode = ensureBackend();

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const updatePayload = sealed
      ? { sealed: true }
      : { sealed: false, slot_b_claimed: false };
    const { data, error } = await sb
      .from("ls_rooms")
      .update(updatePayload)
      .eq("room_id", roomId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as RoomRecord;
  }

  return withLocalDb((db) => {
    const room = db.rooms[roomId];
    room.sealed = sealed;
    if (!sealed) room.slot_b_claimed = false;
    return room;
  }, true);
}

export async function listRoomMessages(
  roomId: string,
  authToken: string,
  afterMs = 0
): Promise<StoredMessageRow[]> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    let query = sb
      .from("ls_messages")
      .select("*")
      .eq("room_id", roomId)
      .order("created_at", { ascending: true })
      .limit(500);

    if (afterMs > 0) {
      query = query.gt("created_at", afterMs);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data || []) as StoredMessageRow[];
  }

  return withLocalDb((db) => {
    const list = db.messages[roomId] || [];
    const filtered = afterMs > 0 ? list.filter((m) => m.created_at > afterMs) : list;
    return [...filtered].sort((a, b) => a.created_at - b.created_at);
  });
}

export async function saveRoomMessage(
  roomId: string,
  authToken: string,
  message: {
    id: string;
    sender: "A" | "B";
    msgType: "text" | "image" | "video" | "audio" | "file" | "call";
    ciphertext: string;
    createdAt: number;
  },
  allowUpsert = false
): Promise<StoredMessageRow> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();

  const row: StoredMessageRow = {
    id: message.id,
    room_id: roomId,
    sender: message.sender,
    msg_type: message.msgType,
    ciphertext: message.ciphertext,
    status: "sent",
    created_at: message.createdAt,
    delivered_at: null,
    read_at: null,
  };

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    if (allowUpsert) {
      const { data, error } = await sb
        .from("ls_messages")
        .upsert(row, { onConflict: "id" })
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as StoredMessageRow;
    }

    let { data, error } = await sb
      .from("ls_messages")
      .insert(row)
      .select("*")
      .single();

    // Compatibility fallback if existing DB check constraint hasn't added 'audio', 'video', or 'file' yet
    if (
      error &&
      (row.msg_type === "audio" ||
        row.msg_type === "video" ||
        row.msg_type === "file") &&
      /check/i.test(error.message)
    ) {
      const fallback = await sb
        .from("ls_messages")
        .insert({ ...row, msg_type: "image" })
        .select("*")
        .single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error && error.code === "23505") {
      const { data: existing } = await sb
        .from("ls_messages")
        .select("*")
        .eq("id", message.id)
        .eq("room_id", roomId)
        .maybeSingle();
      if (existing) return existing as StoredMessageRow;
    }

    if (error) throw new Error(error.message);
    return data as StoredMessageRow;
  }

  return withLocalDb((db) => {
    const list = db.messages[roomId] || (db.messages[roomId] = []);
    const idx = list.findIndex((m) => m.id === message.id);
    if (idx !== -1) {
      if (allowUpsert) {
        list[idx] = row;
      }
      return list[idx];
    }
    list.push(row);
    return row;
  }, true);
}

export async function deleteRoomMessage(
  roomId: string,
  authToken: string,
  messageId: string,
  mediaId?: string
): Promise<void> {
  await verifyRoomAuth(roomId, authToken);
  if (!UUID_RE.test(messageId)) {
    throw new RoomAuthError("Invalid message identifier", 400);
  }
  const mode = ensureBackend();

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    await sb
      .from("ls_messages")
      .delete()
      .eq("id", messageId)
      .eq("room_id", roomId);

    if (mediaId && UUID_RE.test(mediaId)) {
      await sb.storage
        .from("little-space-media")
        .remove([`${roomId}/${mediaId}.bin`])
        .catch(() => undefined);
    }
    return;
  }

  await withLocalDb((db) => {
    const list = db.messages[roomId];
    if (list) {
      db.messages[roomId] = list.filter((m) => m.id !== messageId);
    }
  }, true);

  if (mediaId && UUID_RE.test(mediaId)) {
    const dest = path.join(LOCAL_MEDIA_DIR, roomId, `${mediaId}.bin`);
    await rm(dest, { force: true }).catch(() => undefined);
  }
}

export async function pruneRoomMessages(
  roomId: string,
  authToken: string,
  viewerRole: "A" | "B",
  readOwnIds: string[],
  ackedControlIds: string[]
): Promise<number> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();
  const partnerRole: "A" | "B" = viewerRole === "A" ? "B" : "A";
  let deleted = 0;

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    if (readOwnIds.length > 0) {
      const { data } = await sb
        .from("ls_messages")
        .delete()
        .eq("room_id", roomId)
        .eq("sender", viewerRole)
        .eq("status", "read")
        .in("id", readOwnIds)
        .select("id");
      deleted += data?.length || 0;
    }
    if (ackedControlIds.length > 0) {
      const { data } = await sb
        .from("ls_messages")
        .delete()
        .eq("room_id", roomId)
        .eq("sender", partnerRole)
        .in("id", ackedControlIds)
        .select("id");
      deleted += data?.length || 0;
    }
    return deleted;
  }

  return withLocalDb((db) => {
    const list = db.messages[roomId];
    if (!list || list.length === 0) return 0;
    const readSet = new Set(readOwnIds);
    const ctrlSet = new Set(ackedControlIds);
    const before = list.length;
    db.messages[roomId] = list.filter((m) => {
      if (readSet.has(m.id) && m.sender === viewerRole && m.status === "read") {
        return false;
      }
      if (ctrlSet.has(m.id) && m.sender === partnerRole) {
        return false;
      }
      return true;
    });
    return before - db.messages[roomId].length;
  }, true);
}

export async function updateMessageStatuses(
  roomId: string,
  authToken: string,
  viewerRole: "A" | "B",
  deliveredIds: string[],
  readIds: string[]
): Promise<{ updatedIds: string[] }> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();
  const partnerRole: "A" | "B" = viewerRole === "A" ? "B" : "A";
  const now = Date.now();
  const updatedIds = new Set<string>();

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();

    if (deliveredIds.length > 0) {
      const { data } = await sb
        .from("ls_messages")
        .update({ status: "delivered", delivered_at: now })
        .eq("room_id", roomId)
        .eq("sender", partnerRole)
        .eq("status", "sent")
        .in("id", deliveredIds)
        .select("id");
      for (const r of data || []) updatedIds.add(String(r.id));
    }

    if (readIds.length > 0) {
      const { data } = await sb
        .from("ls_messages")
        .update({ status: "read", delivered_at: now, read_at: now })
        .eq("room_id", roomId)
        .eq("sender", partnerRole)
        .in("status", ["sent", "delivered"])
        .in("id", readIds)
        .select("id");
      for (const r of data || []) updatedIds.add(String(r.id));
    }

    return { updatedIds: Array.from(updatedIds) };
  }

  return withLocalDb((db) => {
    const list = db.messages[roomId] || [];
    const deliveredSet = new Set(deliveredIds);
    const readSet = new Set(readIds);

    for (const msg of list) {
      if (msg.sender !== partnerRole) continue;
      if (readSet.has(msg.id) && msg.status !== "read") {
        msg.status = "read";
        msg.delivered_at = msg.delivered_at ?? now;
        msg.read_at = now;
        updatedIds.add(msg.id);
      } else if (deliveredSet.has(msg.id) && msg.status === "sent") {
        msg.status = "delivered";
        msg.delivered_at = now;
        updatedIds.add(msg.id);
      }
    }
    return { updatedIds: Array.from(updatedIds) };
  }, true);
}

export async function putEncryptedMedia(
  roomId: string,
  authToken: string,
  mediaId: string,
  bytes: Uint8Array
): Promise<void> {
  await verifyRoomAuth(roomId, authToken);
  if (!UUID_RE.test(mediaId)) {
    throw new RoomAuthError("Invalid media identifier", 400);
  }
  const mode = ensureBackend();
  const objectPath = `${roomId}/${mediaId}.bin`;

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    let { error } = await sb.storage
      .from("little-space-media")
      .upload(objectPath, bytes, {
        contentType: "application/octet-stream",
        upsert: true,
      });
    if (error && /bucket/i.test(error.message)) {
      await sb.storage
        .createBucket("little-space-media", { public: false })
        .catch(() => undefined);
      const retry = await sb.storage
        .from("little-space-media")
        .upload(objectPath, bytes, {
          contentType: "application/octet-stream",
          upsert: true,
        });
      error = retry.error;
    }
    if (error) throw new Error(error.message);
    return;
  }

  const dest = path.join(LOCAL_MEDIA_DIR, roomId, `${mediaId}.bin`);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
}

export async function getEncryptedMedia(
  roomId: string,
  authToken: string,
  mediaId: string
): Promise<Uint8Array | null> {
  await verifyRoomAuth(roomId, authToken);
  if (!UUID_RE.test(mediaId)) {
    throw new RoomAuthError("Invalid media identifier", 400);
  }
  const mode = ensureBackend();
  const objectPath = `${roomId}/${mediaId}.bin`;

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.storage
      .from("little-space-media")
      .download(objectPath);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  }

  try {
    const file = path.join(LOCAL_MEDIA_DIR, roomId, `${mediaId}.bin`);
    return new Uint8Array(await readFile(file));
  } catch {
    return null;
  }
}

export async function deleteEncryptedMedia(
  roomId: string,
  authToken: string,
  mediaId: string
): Promise<void> {
  await verifyRoomAuth(roomId, authToken);
  if (!UUID_RE.test(mediaId)) {
    throw new RoomAuthError("Invalid media identifier", 400);
  }
  const mode = ensureBackend();
  const objectPath = `${roomId}/${mediaId}.bin`;

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    await sb.storage
      .from("little-space-media")
      .remove([objectPath])
      .catch(() => undefined);
    return;
  }

  const dest = path.join(LOCAL_MEDIA_DIR, roomId, `${mediaId}.bin`);
  await rm(dest, { force: true }).catch(() => undefined);
}

export async function pushCallSignal(
  roomId: string,
  authToken: string,
  signal: {
    sender: "A" | "B";
    signalType: "offer" | "answer" | "ice" | "hangup" | "reject" | "busy";
    ciphertext: string;
    createdAt: number;
  }
): Promise<StoredSignalRow> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();
  const cutoff = Date.now() - 2 * 60 * 1000;

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    await sb
      .from("ls_call_signals")
      .delete()
      .eq("room_id", roomId)
      .lt("created_at", cutoff);

    const { data, error } = await sb
      .from("ls_call_signals")
      .insert({
        room_id: roomId,
        sender: signal.sender,
        signal_type: signal.signalType,
        ciphertext: signal.ciphertext,
        created_at: signal.createdAt,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as StoredSignalRow;
  }

  return withLocalDb((db) => {
    const list = (db.signals[roomId] || []).filter((s) => s.created_at >= cutoff);
    const created: StoredSignalRow = {
      id: crypto.randomUUID(),
      room_id: roomId,
      sender: signal.sender,
      signal_type: signal.signalType,
      ciphertext: signal.ciphertext,
      created_at: signal.createdAt,
    };
    list.push(created);
    db.signals[roomId] = list;
    return created;
  }, true);
}

export async function listCallSignals(
  roomId: string,
  authToken: string,
  receiverRole: "A" | "B",
  afterMs: number
): Promise<StoredSignalRow[]> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();
  const partnerRole: "A" | "B" = receiverRole === "A" ? "B" : "A";
  const minTime = Math.max(afterMs, Date.now() - 45 * 1000);

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("ls_call_signals")
      .select("*")
      .eq("room_id", roomId)
      .eq("sender", partnerRole)
      .gt("created_at", minTime)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []) as StoredSignalRow[];
  }

  return withLocalDb((db) => {
    const list = db.signals[roomId] || [];
    return list
      .filter((s) => s.sender === partnerRole && s.created_at > minTime)
      .sort((a, b) => a.created_at - b.created_at);
  });
}

export async function saveRoomPushSubscription(
  roomId: string,
  authToken: string,
  role: "A" | "B",
  subscription: StoredPushRow["subscription"]
): Promise<void> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { error } = await sb.from("ls_push_subscriptions").upsert(
      {
        room_id: roomId,
        role,
        endpoint: subscription.endpoint,
        subscription,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "room_id,role,endpoint" }
    );
    if (error) throw new Error(error.message);
    return;
  }

  await withLocalDb((db) => {
    const key = `${roomId}:${role}`;
    const list = (db.push[key] || []).filter(
      (item) => item.endpoint !== subscription.endpoint
    );
    list.push({
      room_id: roomId,
      role,
      endpoint: subscription.endpoint,
      subscription,
      updated_at: new Date().toISOString(),
    });
    db.push[key] = list;
  }, true);
}

export async function removeRoomPushSubscription(
  roomId: string,
  authToken: string,
  role: "A" | "B",
  endpoint?: string
): Promise<void> {
  await verifyRoomAuth(roomId, authToken);
  const mode = ensureBackend();

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    let query = sb
      .from("ls_push_subscriptions")
      .delete()
      .eq("room_id", roomId)
      .eq("role", role);
    if (endpoint) query = query.eq("endpoint", endpoint);
    await query;
    return;
  }

  await withLocalDb((db) => {
    const key = `${roomId}:${role}`;
    if (!endpoint) {
      delete db.push[key];
    } else {
      db.push[key] = (db.push[key] || []).filter(
        (item) => item.endpoint !== endpoint
      );
    }
  }, true);
}

export async function listRoomPushSubscriptions(
  roomId: string,
  role: "A" | "B"
): Promise<StoredPushRow[]> {
  const mode = ensureBackend();

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from("ls_push_subscriptions")
      .select("*")
      .eq("room_id", roomId)
      .eq("role", role);
    if (error) return [];
    return (data || []) as StoredPushRow[];
  }

  return withLocalDb((db) => db.push[`${roomId}:${role}`] || []);
}

export async function cleanupOldSignals(): Promise<number> {
  const mode = ensureBackend();
  const cutoff = Date.now() - 5 * 60 * 1000;

  if (mode === "supabase") {
    const sb = getSupabaseAdmin();
    const { data } = await sb
      .from("ls_call_signals")
      .delete()
      .lt("created_at", cutoff)
      .select("id");
    return data?.length || 0;
  }

  return withLocalDb((db) => {
    let deleted = 0;
    for (const roomId of Object.keys(db.signals)) {
      const before = db.signals[roomId].length;
      db.signals[roomId] = db.signals[roomId].filter((s) => s.created_at >= cutoff);
      deleted += before - db.signals[roomId].length;
    }
    return deleted;
  }, true);
}

export async function clearLocalMedia(): Promise<void> {
  await rm(LOCAL_MEDIA_DIR, { recursive: true, force: true }).catch(() => undefined);
}
