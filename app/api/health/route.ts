import { NextResponse } from "next/server";
import { getStorageMode } from "@/lib/server-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const storageMode = getStorageMode();
  return NextResponse.json(
    {
      ok: true,
      storageConfigured: storageMode !== "unconfigured",
      storageMode,
      pushConfigured: Boolean(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
      ),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
