import { NextResponse } from "next/server";
export async function GET() { return NextResponse.json({ ok: true, storageConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN) }); }
