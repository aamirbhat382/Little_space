import { createHash } from "node:crypto";
import { del, list } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
const TOKEN_RE = /^[A-Za-z0-9_-]{40,60}$/;
const mailboxPrefix = (token: string) => createHash("sha256").update(token).digest("hex");
export async function POST(request: NextRequest) {
  try {
    const body = await request.json(); const token = String(body.token || ""); const url = String(body.url || "");
    if (!TOKEN_RE.test(token) || !url.startsWith("https://")) return NextResponse.json({ error: "Invalid acknowledgement" }, { status: 400 });
    const { blobs } = await list({ prefix: `${mailboxPrefix(token)}/`, limit: 100 });
    const ownedBlob = blobs.find((blob) => blob.url === url);
    if (!ownedBlob) return NextResponse.json({ error: "Message not found in this mailbox" }, { status: 404 });
    await del(ownedBlob.url); return NextResponse.json({ ok: true });
  } catch (error) { console.error("queue acknowledgement failed", error); return NextResponse.json({ error: "Could not acknowledge message" }, { status: 500 }); }
}
