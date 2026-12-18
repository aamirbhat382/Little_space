import { NextRequest, NextResponse } from "next/server";
import {
  getVapidConfig,
  isValidPushSubscription,
  removePushSubscription,
  savePushSubscription,
} from "@/lib/push";
import { StorageNotConfiguredError, TOKEN_RE } from "@/lib/server-queue";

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
    const token = String(body?.token || "");
    const subscription = body?.subscription;

    if (!TOKEN_RE.test(token) || !isValidPushSubscription(subscription)) {
      return NextResponse.json(
        { error: "Invalid push subscription request" },
        { status: 400 }
      );
    }

    await savePushSubscription(token, subscription);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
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
    const token = String(body?.token || "");
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : undefined;

    if (!TOKEN_RE.test(token)) {
      return NextResponse.json({ error: "Invalid mailbox token" }, { status: 400 });
    }

    await removePushSubscription(token, endpoint);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("push unsubscribe failed", error);
    return NextResponse.json(
      { error: "Could not remove push subscription" },
      { status: 500 }
    );
  }
}
