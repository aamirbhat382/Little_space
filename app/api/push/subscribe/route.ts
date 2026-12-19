import { NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  removeRoomPushSubscription,
  RoomAuthError,
  saveRoomPushSubscription,
} from "@/lib/backend";
import { getVapidConfig, isValidPushSubscription } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { configured } = getVapidConfig();
    if (!configured) {
      return NextResponse.json(
        { error: "Web Push VAPID keys are not configured on the server." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const roomId = String(body?.roomId || "");
    const authToken = String(body?.authToken || "");
    const role = body?.role;
    const subscription = body?.subscription;

    if (!["A", "B"].includes(String(role || "")) || !isValidPushSubscription(subscription)) {
      return NextResponse.json(
        { error: "Invalid push subscription request" },
        { status: 400 }
      );
    }

    await saveRoomPushSubscription(roomId, authToken, role, subscription);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("push subscribe failed", error);
    return NextResponse.json(
      { error: "Could not save push subscription" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const roomId = String(body?.roomId || "");
    const authToken = String(body?.authToken || "");
    const role = body?.role;
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : undefined;

    if (!["A", "B"].includes(String(role || ""))) {
      return NextResponse.json({ error: "Invalid device role" }, { status: 400 });
    }

    await removeRoomPushSubscription(roomId, authToken, role, endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("push unsubscribe failed", error);
    return NextResponse.json(
      { error: "Could not remove push subscription" },
      { status: 500 }
    );
  }
}
