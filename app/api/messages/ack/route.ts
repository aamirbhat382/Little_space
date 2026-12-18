import { NextRequest, NextResponse } from "next/server";
import {
  deleteQueueObjects,
  listQueueObjects,
  mailboxPrefix,
  StorageNotConfiguredError,
  TOKEN_RE,
} from "@/lib/server-queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const token = String(body?.token || "");
    const rawTargets: string[] = Array.isArray(body?.urls)
      ? body.urls.map((v: unknown) => String(v || ""))
      : body?.url
      ? [String(body.url)]
      : [];

    const targets = rawTargets.filter(
      (target) =>
        target.startsWith("https://") ||
        target.startsWith("local:///") ||
        target.length > 0
    );

    if (!TOKEN_RE.test(token) || targets.length === 0) {
      return NextResponse.json({ error: "Invalid acknowledgement" }, { status: 400 });
    }

    const prefix = `${mailboxPrefix(token)}/`;
    const objects = await listQueueObjects(prefix);
    const owned = objects.filter(
      (obj) => targets.includes(obj.url) || targets.includes(obj.pathname)
    );

    if (owned.length > 0) {
      await deleteQueueObjects(owned.map((obj) => obj.url));
    }

    // Returning ok even if already deleted keeps client acknowledgements idempotent across retries.
    return NextResponse.json({ ok: true, deleted: owned.length });
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("queue acknowledgement failed", error);
    return NextResponse.json({ error: "Could not acknowledge message" }, { status: 500 });
  }
}
