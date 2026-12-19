import { NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  pruneRoomMessages,
  RoomAuthError,
  UUID_RE,
} from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const roomId = String(body?.roomId || "");
    const authToken = String(body?.authToken || "");
    const role = body?.role;

    if (!["A", "B"].includes(String(role || ""))) {
      return NextResponse.json({ error: "Invalid device role" }, { status: 400 });
    }

    const readOwnIds: string[] = Array.isArray(body?.readOwnIds)
      ? body.readOwnIds
          .map((v: unknown) => String(v || ""))
          .filter((id: string) => UUID_RE.test(id))
          .slice(0, 200)
      : [];

    const ackedControlIds: string[] = Array.isArray(body?.ackedControlIds)
      ? body.ackedControlIds
          .map((v: unknown) => String(v || ""))
          .filter((id: string) => UUID_RE.test(id))
          .slice(0, 200)
      : [];

    if (readOwnIds.length === 0 && ackedControlIds.length === 0) {
      return NextResponse.json({ ok: true, deleted: 0 });
    }

    const deleted = await pruneRoomMessages(
      roomId,
      authToken,
      role,
      readOwnIds,
      ackedControlIds
    );

    return NextResponse.json({ ok: true, deleted });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("message prune failed", error);
    return NextResponse.json(
      { error: "Could not prune synced messages" },
      { status: 500 }
    );
  }
}
