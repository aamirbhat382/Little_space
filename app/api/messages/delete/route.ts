import { NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  deleteRoomMessage,
  RoomAuthError,
} from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const roomId = String(body?.roomId || "");
    const authToken = String(body?.authToken || "");
    const messageId = String(body?.messageId || "");
    const mediaId =
      typeof body?.mediaId === "string" ? body.mediaId : undefined;

    await deleteRoomMessage(roomId, authToken, messageId, mediaId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("message delete failed", error);
    return NextResponse.json(
      { error: "Could not delete message" },
      { status: 500 }
    );
  }
}
