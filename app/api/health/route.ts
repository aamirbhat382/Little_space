import { NextResponse } from "next/server";
import { getBackendMode } from "@/lib/backend";
import { getVapidConfig } from "@/lib/push";
import { getSupabaseKeyError } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const keyError = getSupabaseKeyError();
  const backendMode = keyError ? "invalid-key" : getBackendMode();
  return NextResponse.json(
    {
      ok: !keyError,
      storageConfigured: backendMode !== "unconfigured" && !keyError,
      storageMode: backendMode,
      realtimeConfigured: backendMode === "supabase",
      pushConfigured: getVapidConfig().configured,
      ...(keyError ? { error: keyError } : {}),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
