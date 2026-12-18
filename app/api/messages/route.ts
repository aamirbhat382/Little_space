import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { notifyMailboxSubscriber } from "@/lib/push";
import {
  deleteQueueObjects,
  listQueueObjects,
  mailboxPrefix,
  putQueueObject,
  readQueueObject,
  StorageNotConfiguredError,
  TOKEN_RE,
} from "@/lib/server-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_PACKET_CIPHERTEXT_LENGTH = 24000;
const MAX_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000;

interface StoredPacket {
  id: string;
  sender: "A" | "B";
  createdAt: number;
  expiresAt: number;
  ciphertext: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body?.token || "");
    const packet = body?.packet;
    const notifyRecipient = Boolean(body?.notifyRecipient);

    if (
      !TOKEN_RE.test(token) ||
      !packet ||
      typeof packet.ciphertext !== "string" ||
      packet.ciphertext.length === 0 ||
      packet.ciphertext.length > MAX_PACKET_CIPHERTEXT_LENGTH ||
      !["A", "B"].includes(packet.sender) ||
      typeof packet.id !== "string" ||
      packet.id.length === 0 ||
      packet.id.length > 128 ||
      !Number.isFinite(packet.createdAt) ||
      !Number.isFinite(packet.expiresAt)
    ) {
      return NextResponse.json({ error: "Invalid message packet" }, { status: 400 });
    }

    const now = Date.now();
    const normalizedPacket: StoredPacket = {
      id: packet.id,
      sender: packet.sender,
      createdAt: Number(packet.createdAt),
      expiresAt: Math.min(Number(packet.expiresAt), now + MAX_EXPIRY_MS),
      ciphertext: packet.ciphertext,
    };

    // Deterministic packet ID hash prevents duplicate blobs when the client retries an upload.
    const idHash = createHash("sha256").update(normalizedPacket.id).digest("hex").slice(0, 24);
    const key = `${mailboxPrefix(token)}/${idHash}.json`;

    // Only ciphertext is written. Never log packet contents or blob URLs.
    await putQueueObject(key, normalizedPacket);

    if (notifyRecipient) {
      await notifyMailboxSubscriber(token).catch(() => undefined);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("queue write failed", error);
    return NextResponse.json({ error: "Could not queue message" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";

    if (!TOKEN_RE.test(token)) {
      return NextResponse.json({ error: "Invalid mailbox token" }, { status: 400 });
    }

    const prefix = `${mailboxPrefix(token)}/`;
    const objects = await listQueueObjects(prefix);
    const now = Date.now();
    const expiredUrls: string[] = [];

    const readResults = await Promise.all(
      objects.map(async (obj) => {
          const packet = await readQueueObject<StoredPacket>(obj);
          if (!packet) return null;
          if (Number(packet.expiresAt) > 0 && Number(packet.expiresAt) < now) {
            expiredUrls.push(obj.url);
            return null;
          }
          return { url: obj.url, key: obj.pathname, packet };
        })
    );

    if (expiredUrls.length > 0) {
      await deleteQueueObjects(expiredUrls).catch(() => undefined);
    }

    const validMessages = readResults
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.packet.createdAt - b.packet.createdAt);

    return NextResponse.json(
      { messages: validMessages },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("queue read failed", error);
    return NextResponse.json({ error: "Could not read message queue" }, { status: 500 });
  }
}
