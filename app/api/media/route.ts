import { NextRequest, NextResponse } from "next/server";
import {
  BackendNotConfiguredError,
  deleteEncryptedMedia,
  getEncryptedMedia,
  putEncryptedMedia,
  RoomAuthError,
} from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MEDIA_BYTES = 4 * 1024 * 1024; // 4 MB encrypted payload cap

export async function POST(request: NextRequest) {
  try {
    const roomId = request.headers.get("x-room-id") || "";
    const auth = request.headers.get("authorization") || "";
    const authToken = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const mediaId = request.headers.get("x-media-id") || "";

    const buffer = await request.arrayBuffer();
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        { error: "Encrypted image size must be between 1 byte and 4 MB" },
        { status: 400 }
      );
    }

    await putEncryptedMedia(roomId, authToken, mediaId, new Uint8Array(buffer));
    return NextResponse.json({ ok: true, mediaId });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("media upload failed", error);
    return NextResponse.json(
      { error: "Could not upload encrypted image" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const roomId = request.headers.get("x-room-id") || "";
    const auth = request.headers.get("authorization") || "";
    const authToken = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const mediaId = request.nextUrl.searchParams.get("mediaId") || "";

    const bytes = await getEncryptedMedia(roomId, authToken, mediaId);
    if (!bytes) {
      return NextResponse.json({ error: "Media not found" }, { status: 404 });
    }

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("media download failed", error);
    return NextResponse.json(
      { error: "Could not load encrypted image" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const roomId = request.headers.get("x-room-id") || "";
    const auth = request.headers.get("authorization") || "";
    const authToken = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const mediaId = request.nextUrl.searchParams.get("mediaId") || "";

    await deleteEncryptedMedia(roomId, authToken, mediaId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BackendNotConfiguredError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    if (error instanceof RoomAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("media delete failed", error);
    return NextResponse.json(
      { error: "Could not delete temporary media" },
      { status: 500 }
    );
  }
}
