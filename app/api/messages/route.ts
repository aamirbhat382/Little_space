import { after, NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  listRoomMessages,
  RoomAuthError,
  saveRoomMessage,
  UUID_RE,
} from "@/lib/backend";
import { notifyRoomRole } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CIPHERTEXT_LEN = 32000;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const roomId = String(body?.roomId || "");
    const authToken = String(body?.authToken || "");
    const msg = body?.message;
    const notifyRecipient = Boolean(body?.notifyRecipient);
    const allowUpsert = Boolean(body?.upsert);

    if (
      !msg ||
      !UUID_RE.test(String(msg.id || "")) ||
      !["A", "B"].includes(String(msg.sender || "")) ||
      !["text", "image", "video", "audio", "file", "call"].includes(String(msg.msgType || "text")) ||
      typeof msg.ciphertext !== "string" ||
      msg.ciphertext.length === 0 ||
      msg.ciphertext.length > MAX_CIPHERTEXT_LEN ||
      !Number.isFinite(msg.createdAt)
    ) {
      return NextResponse.json(
        { error: "Invalid encrypted message payload" },
        { status: 400 }
      );
    }

    const saved = await saveRoomMessage(
      roomId,
      authToken,
      {
        id: String(msg.id),
        sender: msg.sender,
        msgType: (msg.msgType || "text") as "text" | "image" | "video" | "audio" | "file" | "call",
        ciphertext: msg.ciphertext,
        createdAt: Number(msg.createdAt),
      },
      allowUpsert
    );

    if (notifyRecipient) {
      const recipient: "A" | "B" = msg.sender === "A" ? "B" : "A";
      after(async () => {
        await notifyRoomRole(roomId, authToken, recipient, "new-message").catch(
          () => undefined
        );
      });
    }

    return NextResponse.json({
      ok: true,
      message: {
        id: saved.id,
        sender: saved.sender,
        msgType: saved.msg_type,
        status: saved.status,
        createdAt: saved.created_at,
      },
    });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("message write failed", error);
    return NextResponse.json(
      { error: "Could not save message" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const roomId = request.headers.get("x-room-id") || "";
    const auth = request.headers.get("authorization") || "";
    const authToken = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const afterParam = Number(request.nextUrl.searchParams.get("after") || "0");
    const afterMs = Number.isFinite(afterParam) && afterParam > 0 ? afterParam : 0;

    const rows = await listRoomMessages(roomId, authToken, afterMs);

    return NextResponse.json(
      {
        messages: rows.map((row) => ({
          id: row.id,
          sender: row.sender,
          msgType: row.msg_type,
          ciphertext: row.ciphertext,
          status: row.status,
          createdAt: row.created_at,
          deliveredAt: row.delivered_at,
          readAt: row.read_at,
        })),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("message read failed", error);
    return NextResponse.json(
      { error: "Could not fetch messages" },
      { status: 500 }
    );
  }
}
