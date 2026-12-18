import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, list, put } from "@vercel/blob";

export const TOKEN_RE = /^[A-Za-z0-9_-]{40,60}$/;

export type StorageMode = "vercel-blob" | "local-dev" | "unconfigured";

export class StorageNotConfiguredError extends Error {
  constructor() {
    super("Message storage is not configured. Add BLOB_READ_WRITE_TOKEN in Vercel.");
    this.name = "StorageNotConfiguredError";
  }
}

export interface StoredObject {
  pathname: string;
  url: string;
  size: number;
  uploadedAt: number;
}

const LOCAL_QUEUE_DIR = path.join(process.cwd(), ".local-queue");

export function getStorageMode(): StorageMode {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return "vercel-blob";
  }
  if (!process.env.VERCEL) {
    return "local-dev";
  }
  return "unconfigured";
}

export function mailboxPrefix(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function assertLocalPath(pathname: string): string {
  const normalized = pathname.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(LOCAL_QUEUE_DIR, normalized);
  const root = path.resolve(LOCAL_QUEUE_DIR);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error("Invalid queue path");
  }
  return resolved;
}

function ensureConfigured(): Exclude<StorageMode, "unconfigured"> {
  const mode = getStorageMode();
  if (mode === "unconfigured") {
    throw new StorageNotConfiguredError();
  }
  return mode;
}

export async function putQueueObject(
  pathname: string,
  payload: unknown
): Promise<StoredObject> {
  const mode = ensureConfigured();
  const body = JSON.stringify(payload);

  if (mode === "vercel-blob") {
    const result = await put(pathname, body, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    });
    return {
      pathname: result.pathname,
      url: result.url,
      size: body.length,
      uploadedAt: Date.now(),
    };
  }

  const filePath = assertLocalPath(pathname);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, body, "utf8");
  return {
    pathname,
    url: `local:///${pathname}`,
    size: Buffer.byteLength(body, "utf8"),
    uploadedAt: Date.now(),
  };
}

async function walkLocalDir(dir: string, root: string, results: StoredObject[]): Promise<void> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walkLocalDir(full, root, results);
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      const info = await stat(full);
      const pathname = path.relative(root, full).replace(/\\/g, "/");
      results.push({
        pathname,
        url: `local:///${pathname}`,
        size: info.size,
        uploadedAt: info.mtimeMs,
      });
    }
  }
}

export async function listQueueObjects(prefix: string): Promise<StoredObject[]> {
  const mode = ensureConfigured();

  if (mode === "vercel-blob") {
    const all: StoredObject[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, limit: 1000, cursor });
      for (const blob of page.blobs) {
        all.push({
          pathname: blob.pathname,
          url: blob.url,
          size: blob.size,
          uploadedAt: new Date(blob.uploadedAt).getTime(),
        });
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return all;
  }

  const cleanPrefix = prefix.replace(/\\/g, "/").replace(/^\/+/, "");
  const root = path.resolve(LOCAL_QUEUE_DIR);
  const targetDir = assertLocalPath(cleanPrefix.replace(/\/$/, ""));
  const all: StoredObject[] = [];
  await walkLocalDir(targetDir, root, all);
  return all.filter((item) => item.pathname.startsWith(cleanPrefix));
}

export async function readQueueObject<T = unknown>(obj: StoredObject): Promise<T | null> {
  const mode = ensureConfigured();

  if (mode === "vercel-blob") {
    try {
      const response = await fetch(obj.url, { cache: "no-store" });
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      return null;
    }
  }

  try {
    const filePath = assertLocalPath(obj.pathname);
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function deleteQueueObjects(targets: string[]): Promise<void> {
  if (targets.length === 0) return;
  const mode = ensureConfigured();

  if (mode === "vercel-blob") {
    await del(targets);
    return;
  }

  for (const target of targets) {
    const pathname = target.startsWith("local:///")
      ? target.slice("local:///".length)
      : target;
    try {
      const filePath = assertLocalPath(pathname);
      await rm(filePath, { force: true });
    } catch {
      // Ignore already-deleted or invalid local path
    }
  }
}
