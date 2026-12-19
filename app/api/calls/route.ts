import { after, NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  listCallSignals,
  pushCallSignal,
  RoomAuthError,
} from "@/lib/backend";
import { notifyRoomRole } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_SIGNALS = new Set([
  "offer",
  "answer",
  "ice",
  "hangup",
  "reject",
  "busy",
]);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const roomId = String(body?.roomId || "");
    const authToken = String(body?.authToken || "");
    const sender = body?.sender;
    const signalType = String(body?.signalType || "");
    const ciphertext = body?.ciphertext;
    const createdAt = Number(body?.createdAt) || Date.now();

    if (
      !["A", "B"].includes(String(sender || "")) ||
      !ALLOWED_SIGNALS.has(signalType) ||
      typeof ciphertext !== "string" ||
      ciphertext.length === 0 ||
      ciphertext.length > 32000
    ) {
      return NextResponse.json(
        { error: "Invalid call signal" },
        { status: 400 }
      );
    }

    const saved = await pushCallSignal(roomId, authToken, {
      sender,
      signalType: signalType as
        | "offer"
        | "answer"
        | "ice"
        | "hangup"
        | "reject"
        | "busy",
      ciphertext,
      createdAt,
    });

    if (signalType === "offer") {
      const recipient: "A" | "B" = sender === "A" ? "B" : "A";
      after(async () => {
        await notifyRoomRole(roomId, authToken, recipient, "incoming-call").catch(
          () => undefined
        );
      });
    }

    return NextResponse.json({ ok: true, id: saved.id, createdAt: saved.created_at });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("call signal write failed", error);
    return NextResponse.json(
      { error: "Could not send call signal" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const roomId = request.headers.get("x-room-id") || "";
    const auth = request.headers.get("authorization") || "";
    const authToken = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const role = request.nextUrl.searchParams.get("role") || "";
    const after = Number(request.nextUrl.searchParams.get("after") || "0");

    if (!["A", "B"].includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    const signals = await listCallSignals(
      roomId,
      authToken,
      role as "A" | "B",
      Number.isFinite(after) ? after : 0
    );

    return NextResponse.json(
      {
        signals: signals.map((s) => ({
          id: s.id,
          sender: s.sender,
          signalType: s.signal_type,
          ciphertext: s.ciphertext,
          createdAt: s.created_at,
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
    console.error("call signal read failed", error);
    return NextResponse.json(
      { error: "Could not read call signals" },
      { status: 500 }
    );
  }
}
