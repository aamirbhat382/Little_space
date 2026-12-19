import { NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  RoomAuthError,
  setRoomSealed,
} from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const roomId = String(body?.roomId || "");
    const authToken = String(body?.authToken || "");
    const sealed = Boolean(body?.sealed);

    const room = await setRoomSealed(roomId, authToken, sealed);
    return NextResponse.json({
      ok: true,
      slotAClaimed: room.slot_a_claimed,
      slotBClaimed: room.slot_b_claimed,
      sealed: room.sealed,
    });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("room seal failed", error);
    return NextResponse.json(
      { error: "Could not update room lock state" },
      { status: 500 }
    );
  }
}
