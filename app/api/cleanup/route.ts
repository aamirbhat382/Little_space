import { del, list } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "Blob storage is not configured" }, { status: 503 });
  let cursor: string | undefined;
  let deleted = 0;
  try {
    do {
      const page = await list({ limit: 100, cursor });
      for (const blob of page.blobs) {
        try {
          const response = await fetch(blob.url, { cache: "no-store" });
          if (!response.ok) continue;
          const packet = await response.json();
          if (Number(packet.expiresAt) && Number(packet.expiresAt) < Date.now()) { await del(blob.url); deleted++; }
        } catch { /* Leave unreadable objects for a later cleanup pass. */ }
      }
      cursor = page.cursor;
    } while (cursor);
    return NextResponse.json({ ok: true, deleted });
  } catch (error) {
    console.error("queue cleanup failed", error);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}
