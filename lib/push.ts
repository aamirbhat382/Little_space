import { sendNotification, setVapidDetails } from "web-push";
import {
  listRoomPushSubscriptions,
  removeRoomPushSubscription,
} from "./backend";

export interface StoredPushSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export function getVapidConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:notifications@little-space.app";

  const validKeys =
    /^[A-Za-z0-9_-]{80,96}$/.test(publicKey) &&
    /^[A-Za-z0-9_-]{40,48}$/.test(privateKey);

  return {
    configured: validKeys,
    publicKey: validKeys ? publicKey : null,
    privateKey: validKeys ? privateKey : null,
    subject,
  };
}

export function isValidPushSubscription(
  value: unknown
): value is StoredPushSubscription {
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

export async function notifyRoomRole(
  roomId: string,
  authToken: string,
  recipientRole: "A" | "B",
  eventType: "new-message" | "incoming-call" = "new-message"
): Promise<void> {
  const vapid = getVapidConfig();
  if (!vapid.configured || !vapid.publicKey || !vapid.privateKey) return;

  const subs = await listRoomPushSubscriptions(roomId, recipientRole);
  if (subs.length === 0) return;

  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  for (const row of subs) {
    try {
      await sendNotification(
        {
          endpoint: row.subscription.endpoint,
          expirationTime: row.subscription.expirationTime ?? null,
          keys: row.subscription.keys,
        },
        JSON.stringify({ type: eventType, ts: Date.now() }),
        { TTL: eventType === "incoming-call" ? 60 : 86400 }
      );
    } catch (error: unknown) {
      const statusCode =
        typeof error === "object" && error !== null && "statusCode" in error
          ? Number((error as { statusCode?: number }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        await removeRoomPushSubscription(
          roomId,
          authToken,
          recipientRole,
          row.endpoint
        ).catch(() => undefined);
      }
    }
  }
}
