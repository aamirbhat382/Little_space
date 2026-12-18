import { createHash } from "node:crypto";
import { del, list, put } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const TOKEN_RE = /^[A-Za-z0-9_-]{40,60}$/;
const mailboxPrefix = (token: string) => createHash("sha256").update(token).digest("hex");
export async function POST(request: NextRequest) {
  try {
    const body = await request.json(); const token = String(body.token || ""); const packet = body.packet;
    if (!TOKEN_RE.test(token) || !packet || typeof packet.ciphertext !== "string" || packet.ciphertext.length > 10000 || !["A", "B"].includes(packet.sender) || typeof packet.id !== "string" || !Number.isFinite(packet.createdAt) || !Number.isFinite(packet.expiresAt)) return NextResponse.json({ error: "Invalid message packet" }, { status: 400 });
    if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "Message storage is not configured. Add BLOB_READ_WRITE_TOKEN in Vercel." }, { status: 503 });
    const key = `${mailboxPrefix(token)}/${Date.now()}-${crypto.randomUUID()}.json`;
    // Only ciphertext is written. The Blob URL is a bearer-style link, so never log or share it.
    await put(key, JSON.stringify(packet), { access: "public", addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 0 });
    return NextResponse.json({ ok: true });
  } catch (error) { console.error("queue write failed", error); return NextResponse.json({ error: "Could not queue message" }, { status: 500 }); }
}
export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!TOKEN_RE.test(token)) return NextResponse.json({ error: "Invalid mailbox token" }, { status: 400 });
    if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: "Message storage is not configured" }, { status: 503 });
    const { blobs } = await list({ prefix: `${mailboxPrefix(token)}/`, limit: 100 });
    const now = Date.now();
    const messages = await Promise.all(blobs.map(async (blob) => {
      try {
        const response = await fetch(blob.url, { cache: "no-store" }); if (!response.ok) return null;
        const packet = await response.json();
        if (Number(packet.expiresAt) < now) { await del(blob.url); return null; }
        return { url: blob.url, packet };
      } catch { return null; }
    }));
    return NextResponse.json({ messages: messages.filter(Boolean) }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) { console.error("queue read failed", error); return NextResponse.json({ error: "Could not read message queue" }, { status: 500 }); }
}
