import { NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  RoomAuthError,
  updateMessageStatuses,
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

    const deliveredIds: string[] = Array.isArray(body?.deliveredIds)
      ? body.deliveredIds
          .map((v: unknown) => String(v || ""))
          .filter((id: string) => UUID_RE.test(id))
          .slice(0, 200)
      : [];

    const readIds: string[] = Array.isArray(body?.readIds)
      ? body.readIds
          .map((v: unknown) => String(v || ""))
          .filter((id: string) => UUID_RE.test(id))
          .slice(0, 200)
      : [];

    const result = await updateMessageStatuses(
      roomId,
      authToken,
      role,
      deliveredIds,
      readIds
    );

    return NextResponse.json({ ok: true, updatedIds: result.updatedIds });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("message status update failed", error);
    return NextResponse.json(
      { error: "Could not update message status" },
      { status: 500 }
    );
  }
}
