import { NextRequest, NextResponse } from "next/server";
import {
  deleteQueueObjects,
  listQueueObjects,
  readQueueObject,
  StorageNotConfiguredError,
} from "@/lib/server-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = Date.now();
    const objects = await listQueueObjects("");
    const expiredTargets: string[] = [];

    for (const obj of objects) {
      if (obj.pathname.startsWith("push/")) continue;
      const packet = await readQueueObject<{ expiresAt?: number }>(obj);
      if (packet && Number(packet.expiresAt) > 0 && Number(packet.expiresAt) < now) {
        expiredTargets.push(obj.url);
      }
    }

    if (expiredTargets.length > 0) {
      await deleteQueueObjects(expiredTargets);
    }

    return NextResponse.json({ ok: true, deleted: expiredTargets.length });
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("queue cleanup failed", error);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}
