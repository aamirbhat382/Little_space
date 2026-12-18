import { createHash } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import {
  deleteQueueObjects,
  listQueueObjects,
  mailboxPrefix,
  putQueueObject,
  readQueueObject,
} from "./server-queue";

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  updatedAt: number;
}

export function getVapidConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:notifications@little-space.app";

  return {
    configured: Boolean(publicKey && privateKey),
    publicKey: publicKey || null,
    privateKey: privateKey || null,
    subject,
  };
}

export function isValidPushSubscription(
  value: unknown
): value is Omit<StoredPushSubscription, "updatedAt"> {
  if (!value || typeof value !== "object") return false;
  const sub = value as Record<string, unknown>;
  if (typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://")) {
    return false;
  }
  if (!sub.keys || typeof sub.keys !== "object") return false;
  const keys = sub.keys as Record<string, unknown>;
  return (
    typeof keys.p256dh === "string" &&
    keys.p256dh.length > 10 &&
    typeof keys.auth === "string" &&
    keys.auth.length > 6
  );
}

export async function savePushSubscription(
  token: string,
  subscription: Omit<StoredPushSubscription, "updatedAt">
): Promise<void> {
  const prefix = `push/${mailboxPrefix(token)}/`;
  const endpointHash = createHash("sha256")
    .update(subscription.endpoint)
    .digest("hex")
    .slice(0, 16);

  const existing = await listQueueObjects(prefix);
  const matchingOld = existing.filter((obj) =>
    obj.pathname.includes(`-${endpointHash}.json`)
  );

  const payload: StoredPushSubscription = {
    endpoint: subscription.endpoint,
    expirationTime: subscription.expirationTime ?? null,
    keys: {
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
    },
    updatedAt: Date.now(),
  };

  await putQueueObject(`${prefix}sub-${Date.now()}-${endpointHash}.json`, payload);

  if (matchingOld.length > 0) {
    await deleteQueueObjects(matchingOld.map((item) => item.url));
  }
}

export async function removePushSubscription(
  token: string,
  endpoint?: string
): Promise<void> {
  const prefix = `push/${mailboxPrefix(token)}/`;
  const existing = await listQueueObjects(prefix);
  if (existing.length === 0) return;

  if (!endpoint) {
    await deleteQueueObjects(existing.map((item) => item.url));
    return;
  }

  const endpointHash = createHash("sha256")
    .update(endpoint)
    .digest("hex")
    .slice(0, 16);

  const toDelete = existing.filter((item) =>
    item.pathname.includes(`-${endpointHash}.json`)
  );
  if (toDelete.length > 0) {
    await deleteQueueObjects(toDelete.map((item) => item.url));
  }
}

export async function notifyMailboxSubscriber(token: string): Promise<void> {
  const vapid = getVapidConfig();
  if (!vapid.configured || !vapid.publicKey || !vapid.privateKey) return;

  const prefix = `push/${mailboxPrefix(token)}/`;
  const items = await listQueueObjects(prefix);
  if (items.length === 0) return;

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  // Deduplicate by endpoint keeping newest
  const sorted = [...items].sort((a, b) => b.uploadedAt - a.uploadedAt);
  const seenEndpoints = new Set<string>();
  const staleTargets: string[] = [];

  for (const item of sorted) {
    const sub = await readQueueObject<StoredPushSubscription>(item);
    if (!sub || !isValidPushSubscription(sub)) {
      staleTargets.push(item.url);
      continue;
    }
    if (seenEndpoints.has(sub.endpoint)) {
      staleTargets.push(item.url);
      continue;
    }
    seenEndpoints.add(sub.endpoint);

    try {
      await sendNotification(
        {
          endpoint: sub.endpoint,
          expirationTime: sub.expirationTime ?? null,
          keys: sub.keys,
        },
        JSON.stringify({
          type: "new-message",
          ts: Date.now(),
        }),
        { TTL: 60 * 60 * 24 }
      );
    } catch (error: unknown) {
      const statusCode =
        typeof error === "object" && error !== null && "statusCode" in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        staleTargets.push(item.url);
      }
    }
  }

  if (staleTargets.length > 0) {
    await deleteQueueObjects(staleTargets).catch(() => undefined);
  }
}
