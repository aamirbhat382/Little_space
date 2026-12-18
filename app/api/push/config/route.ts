import { NextResponse } from "next/server";
import { getVapidConfig } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { configured, publicKey } = getVapidConfig();
  return NextResponse.json(
    {
      pushConfigured: configured,
      publicKey: configured ? publicKey : null,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
