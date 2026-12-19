import { NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  RoomAuthError,
  verifyRoomAuth,
} from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const roomId = request.headers.get("x-room-id") || "";
    const auth = request.headers.get("authorization") || "";
    const authToken = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";

    const room = await verifyRoomAuth(roomId, authToken);
    return NextResponse.json(
      {
        ok: true,
        slotAClaimed: room.slot_a_claimed,
        slotBClaimed: room.slot_b_claimed,
        sealed: room.sealed,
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
    console.error("room status failed", error);
    return NextResponse.json(
      { error: "Could not check room status" },
      { status: 500 }
    );
  }
}
