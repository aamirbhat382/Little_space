"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  Copy,
  Heart,
  KeyRound,
  Lock,
  LockKeyhole,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Send,
  Smile,
  Sparkles,
  Sun,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { EmojiPicker } from "@/components/EmojiPicker";
import {
  clearCryptoCache,
  randomCode,
  roomFingerprint,
  unwrapVault,
  wrapVault,
} from "@/lib/crypto";
import {
  clearRoomLocalMeta,
  clearVault,
  getVault,
  loadMessages,
  loadNotifiedIds,
  loadPendingReceipts,
  loadRoomPrefs,
  saveMessages,
  saveNotifiedIds,
  savePendingReceipts,
  saveProfile,
  saveRoomPrefs,
  setVault,
} from "@/lib/storage";
import {
  acknowledgePackets,
  fetchPushConfig,
  receiveMailboxBatch,
  sendDeliveryReceipts,
  sendPacket,
  subscribeMailboxPush,
  unsubscribeMailboxPush,
  type PushConfigResponse,
} from "@/lib/transport";
import type {
  ChatMessage,
  LocalProfile,
  RoomPrefs,
  SecretData,
  Vault,
} from "@/lib/types";

type Screen = "home" | "setup" | "invite" | "chat" | "settings";

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output.buffer;
}

function isJumboEmoji(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  if (/[\p{L}\p{N}]/u.test(trimmed)) return false;
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    const segments = Array.from(segmenter.segment(trimmed));
    return (
      segments.length >= 1 &&
      segments.length <= 3 &&
      segments.every((seg) => /\p{Extended_Pictographic}/u.test(seg.segment))
    );
  }
  return false;
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [vault, setVaultState] = useState<Vault | null>(null);
  const [secret, setSecret] = useState<SecretData | null>(null);
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [phrase, setPhrase] = useState("");
  const [setupPhrase, setSetupPhrase] = useState("");
  const [nickname, setNickname] = useState("Me");
  const [joinCode, setJoinCode] = useState("");
  const [mode, setMode] = useState<"create" | "join">("create");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState(
    "A little space for thoughts, moments and things worth remembering."
  );
  const [dark, setDark] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [prefs, setPrefs] = useState<RoomPrefs>({
    notificationsEnabled: false,
    autoLockOnHide: false,
  });
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">("default");
  const [pushConfig, setPushConfig] = useState<PushConfigResponse>({
    pushConfigured: false,
    publicKey: null,
  });
  const [pushActive, setPushActive] = useState(false);
  const [notifBusy, setNotifBusy] = useState(false);
  const [platformInfo, setPlatformInfo] = useState({
    isIos: false,
    isStandalone: false,
    supportsPush: false,
  });

  const secretRef = useRef<SecretData | null>(null);
  const profileRef = useRef<LocalProfile | null>(null);
  const screenRef = useRef<Screen>("home");
  const messagesRef = useRef<ChatMessage[]>([]);
  const prefsRef = useRef<RoomPrefs>(prefs);
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const pendingAcksRef = useRef<Set<string>>(new Set());
  const retryingIdsRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);
  const errorStreakRef = useRef(0);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isAtBottomRef = useRef(true);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    secretRef.current = secret;
  }, [secret]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const showTempNotice = useCallback((text: string, durationMs = 2200) => {
    setNotice(text);
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice("");
      noticeTimerRef.current = null;
    }, durationMs);
  }, []);

  const commitMessages = useCallback(
    async (
      updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[]),
      persist = true
    ): Promise<ChatMessage[]> => {
      const next =
        typeof updater === "function" ? updater(messagesRef.current) : updater;
      messagesRef.current = next;
      setMessages(next);
      if (persist && profileRef.current && secretRef.current) {
        await saveMessages(
          profileRef.current.roomFingerprint,
          secretRef.current.code,
          next
        );
      }
      return next;
    },
    []
  );

  const scrollToBottom = useCallback((smooth = true) => {
    const el = chatScrollRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    isAtBottomRef.current = true;
    setUnreadCount(0);
  }, []);

  useEffect(() => {
    getVault()
      .then(setVaultState)
      .catch(() => setError("This browser could not open local storage."));

    const savedNotes = localStorage.getItem("ls-journal-note");
    if (savedNotes) setNotes(savedNotes);

    const ua = navigator.userAgent || "";
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

    setNotifPermission(
      typeof window !== "undefined" && "Notification" in window
        ? Notification.permission
        : "unsupported"
    );
    setPlatformInfo({
      isIos,
      isStandalone,
      supportsPush:
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window,
    });

    fetchPushConfig()
      .then(setPushConfig)
      .catch(() => undefined);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then(async (reg) => {
          swRegistrationRef.current = reg;
          if ("pushManager" in reg) {
            const sub = await reg.pushManager.getSubscription().catch(() => null);
            setPushActive(Boolean(sub));
          }
        })
        .catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    document.title =
      unreadCount > 0 ? `(${unreadCount}) Little Space` : "Little Space";

    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unreadCount > 0) {
      nav.setAppBadge?.(unreadCount).catch(() => undefined);
    } else {
      nav.clearAppBadge?.().catch(() => undefined);
    }
  }, [unreadCount]);

  const fingerprint = useMemo(() => profile?.roomFingerprint || "", [profile]);

  const triggerPrivacyNotification = useCallback(async () => {
    if (!prefsRef.current.notificationsEnabled) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const title = "Little Space";
    const options: NotificationOptions = {
      body: "You have a new note waiting.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "little-space-new-note",
      silent: false,
    };

    try {
      if (swRegistrationRef.current) {
        await swRegistrationRef.current.showNotification(title, options);
        return;
      }
      new Notification(title, options);
    } catch {
      try {
        new Notification(title, options);
      } catch {
        // Ignore notification display failures
      }
    }
  }, []);

  const retryFailedMessages = useCallback(async () => {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;

    const failed = messagesRef.current.filter(
      (m) =>
        m.sender === activeProfile.role &&
        m.status === "failed" &&
        !retryingIdsRef.current.has(m.id)
    );

    for (const msg of failed) {
      if (!secretRef.current || !profileRef.current) return;
      retryingIdsRef.current.add(msg.id);
      await commitMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, status: "sending" } : m))
      );

      try {
        await sendPacket(
          activeSecret.code,
          activeProfile.role,
          msg.text,
          msg.id,
          msg.createdAt
        );
        await commitMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, status: m.status === "delivered" ? "delivered" : "sent" }
              : m
          )
        );
      } catch {
        await commitMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, status: "failed" } : m))
        );
      } finally {
        retryingIdsRef.current.delete(msg.id);
      }
    }
  }, [commitMessages]);

  const refreshMessages = useCallback(async () => {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile) return;

    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return;
    }

    refreshInFlightRef.current = true;
    setSyncing(true);

    try {
      const batch = await receiveMailboxBatch(
        activeSecret.code,
        activeProfile.role
      );
      setOnline(true);
      errorStreakRef.current = 0;

      const current = messagesRef.current;
      const existingIds = new Set(current.map((m) => m.id));
      const batchSeenIds = new Set<string>();
      const freshMessages: ChatMessage[] = [];
      const ackedSet = new Set(batch.ackedMessageIds);
      const allIncomingPartnerIds: string[] = [];

      for (const item of batch.messages) {
        const msg = item.message;
        if (msg.sender !== activeProfile.role) {
          allIncomingPartnerIds.push(msg.id);
        }
        if (existingIds.has(msg.id) || batchSeenIds.has(msg.id)) {
          continue;
        }
        batchSeenIds.add(msg.id);
        freshMessages.push(msg);
      }

      let hasDeliveryUpdate = false;
      const updatedExisting = current.map((msg) => {
        if (
          msg.sender === activeProfile.role &&
          msg.status !== "delivered" &&
          ackedSet.has(msg.id)
        ) {
          hasDeliveryUpdate = true;
          return { ...msg, status: "delivered" as const };
        }
        return msg;
      });

      if (freshMessages.length > 0 || hasDeliveryUpdate) {
        const merged = [...updatedExisting, ...freshMessages].sort(
          (a, b) => a.createdAt - b.createdAt
        );
        // Save durably to IndexedDB BEFORE acknowledging/deleting blobs on the server.
        await commitMessages(merged, true);
      }

      const urlsToAck = new Set<string>([
        ...pendingAcksRef.current,
        ...batch.messages.map((item) => item.url),
        ...batch.ackUrls,
      ]);

      if (urlsToAck.size > 0) {
        try {
          await acknowledgePackets(
            activeSecret.code,
            activeProfile.role,
            Array.from(urlsToAck)
          );
          pendingAcksRef.current.clear();
        } catch {
          urlsToAck.forEach((u) => pendingAcksRef.current.add(u));
        }
      }

      // Send encrypted delivery receipts for newly received partner messages + any pending receipts
      const pendingReceipts = loadPendingReceipts(activeProfile.roomFingerprint);
      const receiptIds = Array.from(
        new Set([...pendingReceipts, ...allIncomingPartnerIds])
      );

      if (receiptIds.length > 0) {
        try {
          await sendDeliveryReceipts(
            activeSecret.code,
            activeProfile.role,
            receiptIds
          );
          savePendingReceipts(activeProfile.roomFingerprint, []);
        } catch {
          savePendingReceipts(activeProfile.roomFingerprint, receiptIds);
        }
      }

      // Handle unread counts and privacy-preserving notifications for newly arrived partner messages
      const newlyArrivedFromPartner = freshMessages.filter(
        (m) =>
          m.sender !== activeProfile.role &&
          !notifiedIdsRef.current.has(m.id)
      );

      if (newlyArrivedFromPartner.length > 0) {
        newlyArrivedFromPartner.forEach((m) => notifiedIdsRef.current.add(m.id));
        saveNotifiedIds(activeProfile.roomFingerprint, notifiedIdsRef.current);

        const activelyViewingChat =
          screenRef.current === "chat" &&
          document.visibilityState === "visible" &&
          document.hasFocus();

        if (!activelyViewingChat) {
          setUnreadCount((count) => count + newlyArrivedFromPartner.length);
          void triggerPrivacyNotification();
        } else if (!isAtBottomRef.current) {
          setUnreadCount((count) => count + newlyArrivedFromPartner.length);
        } else {
          window.requestAnimationFrame(() => scrollToBottom(true));
        }
      }

      await retryFailedMessages();
    } catch {
      setOnline(false);
      errorStreakRef.current = Math.min(errorStreakRef.current + 1, 4);
    } finally {
      refreshInFlightRef.current = false;
      setSyncing(false);
      if (refreshQueuedRef.current) {
        refreshQueuedRef.current = false;
        void refreshMessages();
      }
    }
  }, [commitMessages, retryFailedMessages, scrollToBottom, triggerPrivacyNotification]);

  // Adaptive polling + online/focus/SW push wakeup
  useEffect(() => {
    if (!secret || !profile) return;

    let cancelled = false;
    let timerId: number | null = null;

    const scheduleNext = () => {
      if (cancelled) return;
      if (timerId !== null) window.clearTimeout(timerId);

      const isVisible = document.visibilityState === "visible";
      const baseInterval = isVisible ? 4000 : 15000;
      const delay =
        errorStreakRef.current > 0
          ? Math.min(30000, baseInterval * Math.pow(2, errorStreakRef.current))
          : baseInterval;

      timerId = window.setTimeout(async () => {
        if (cancelled) return;
        if (typeof navigator === "undefined" || navigator.onLine !== false) {
          await refreshMessages();
        } else {
          setOnline(false);
        }
        scheduleNext();
      }, delay);
    };

    const triggerImmediateSync = () => {
      if (cancelled) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setOnline(false);
        return;
      }
      void refreshMessages().then(() => {
        if (!cancelled) scheduleNext();
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (screenRef.current === "chat" && isAtBottomRef.current) {
          setUnreadCount(0);
        }
        triggerImmediateSync();
      } else {
        scheduleNext();
      }
    };

    const onFocus = () => {
      if (screenRef.current === "chat" && isAtBottomRef.current) {
        setUnreadCount(0);
      }
      triggerImmediateSync();
    };

    const onOffline = () => setOnline(false);

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "ls-push-received") {
        triggerImmediateSync();
      }
    };

    triggerImmediateSync();
    window.addEventListener("online", triggerImmediateSync);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener("online", triggerImmediateSync);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [secret, profile, refreshMessages]);

  const lockSpace = useCallback(async () => {
    clearCryptoCache();
    secretRef.current = null;
    profileRef.current = null;
    messagesRef.current = [];
    notifiedIdsRef.current = new Set();
    pendingAcksRef.current = new Set();
    retryingIdsRef.current = new Set();
    setSecret(null);
    setProfile(null);
    setMessages([]);
    setUnreadCount(0);
    setEmojiOpen(false);
    setShowCode(false);
    setScreen("home");
    setPhrase("");
    setError("");
  }, []);

  // Optional auto-lock when hidden (disabled by default so open tabs/background notifications work).
  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === "hidden" &&
        prefsRef.current.autoLockOnHide &&
        secretRef.current
      ) {
        void lockSpace();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [lockSpace]);

  useEffect(() => {
    if (screen === "chat") {
      window.requestAnimationFrame(() => scrollToBottom(false));
    }
  }, [screen, scrollToBottom]);

  async function unlock(value: string) {
    if (!vault || busy) return;
    setBusy(true);
    setError("");
    try {
      const raw = await unwrapVault(value, vault);
      const data = JSON.parse(raw) as SecretData;
      const fp = await roomFingerprint(data.code);
      const nextProfile: LocalProfile = {
        role: data.role,
        nickname: data.nickname,
        roomFingerprint: fp,
      };
      secretRef.current = data;
      profileRef.current = nextProfile;
      notifiedIdsRef.current = loadNotifiedIds(fp);
      setPrefs(loadRoomPrefs(fp));
      setSecret(data);
      setProfile(nextProfile);
      setPhrase("");
      await saveProfile(nextProfile);
      const history = await loadMessages(fp, data.code);
      // Seed notifiedIds with already-stored partner messages so we never notify for old history
      let addedOld = false;
      for (const m of history) {
        if (m.sender !== nextProfile.role && !notifiedIdsRef.current.has(m.id)) {
          notifiedIdsRef.current.add(m.id);
          addedOld = true;
        }
      }
      if (addedOld) saveNotifiedIds(fp, notifiedIdsRef.current);

      messagesRef.current = history;
      setMessages(history);
      setUnreadCount(0);
      setScreen("chat");
    } catch {
      setError("No matching note found.");
    } finally {
      setBusy(false);
    }
  }

  async function createSpace() {
    if (setupPhrase.trim().length < 14) {
      setError("Use at least 14 characters or several random words.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const code = randomCode();
      const data: SecretData = {
        code,
        role: "A",
        nickname: nickname.trim() || "Me",
      };
      const encrypted = await wrapVault(setupPhrase, JSON.stringify(data));
      await setVault(encrypted);
      setVaultState(encrypted);
      const fp = await roomFingerprint(code);
      const p: LocalProfile = {
        role: "A",
        nickname: data.nickname,
        roomFingerprint: fp,
      };
      secretRef.current = data;
      profileRef.current = p;
      notifiedIdsRef.current = new Set();
      messagesRef.current = [];
      setPrefs(loadRoomPrefs(fp));
      setSecret(data);
      setProfile(p);
      await saveProfile(p);
      setMessages([]);
      setSetupPhrase("");
      setScreen("invite");
    } catch {
      setError("Could not create your private space.");
    } finally {
      setBusy(false);
    }
  }

  async function joinSpace() {
    const code = joinCode.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9_-]{30,40}$/.test(code)) {
      setError("Check the invitation code and try again.");
      return;
    }
    if (setupPhrase.trim().length < 14) {
      setError("Use at least 14 characters or several random words.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data: SecretData = {
        code,
        role: "B",
        nickname: nickname.trim() || "Me",
      };
      const encrypted = await wrapVault(setupPhrase, JSON.stringify(data));
      await setVault(encrypted);
      setVaultState(encrypted);
      const fp = await roomFingerprint(code);
      const p: LocalProfile = {
        role: "B",
        nickname: data.nickname,
        roomFingerprint: fp,
      };
      secretRef.current = data;
      profileRef.current = p;
      notifiedIdsRef.current = loadNotifiedIds(fp);
      setPrefs(loadRoomPrefs(fp));
      setSecret(data);
      setProfile(p);
      await saveProfile(p);
      const existing = await loadMessages(fp, code);
      messagesRef.current = existing;
      setMessages(existing);
      setSetupPhrase("");
      setScreen("chat");
    } catch {
      setError("Could not join this private space.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile || !draft.trim() || busy) return;

    const text = draft.trim();
    const id = crypto.randomUUID();
    const createdAt = Date.now();
    const message: ChatMessage = {
      id,
      text,
      sender: activeProfile.role,
      createdAt,
      status: "sending",
    };

    setDraft("");
    setEmojiOpen(false);
    await commitMessages((prev) => [...prev, message], true);
    window.requestAnimationFrame(() => scrollToBottom(true));

    try {
      await sendPacket(
        activeSecret.code,
        activeProfile.role,
        text,
        id,
        createdAt
      );
      setOnline(true);
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === id
              ? { ...m, status: m.status === "delivered" ? "delivered" : "sent" }
              : m
          ),
        true
      );
    } catch (err) {
      setOnline(false);
      await commitMessages(
        (prev) =>
          prev.map((m) => (m.id === id ? { ...m, status: "failed" } : m)),
        true
      );
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Not sent yet — check your connection and retry.";
      showTempNotice(msg, 3500);
    }
  }

  async function retryMessage(message: ChatMessage) {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile) return;
    if (retryingIdsRef.current.has(message.id) || message.status === "sending") {
      return;
    }

    retryingIdsRef.current.add(message.id);
    await commitMessages(
      (prev) =>
        prev.map((m) =>
          m.id === message.id ? { ...m, status: "sending" } : m
        ),
      true
    );

    try {
      await sendPacket(
        activeSecret.code,
        activeProfile.role,
        message.text,
        message.id,
        message.createdAt
      );
      setOnline(true);
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === message.id
              ? { ...m, status: m.status === "delivered" ? "delivered" : "sent" }
              : m
          ),
        true
      );
      showTempNotice("Message sent");
    } catch {
      setOnline(false);
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === message.id ? { ...m, status: "failed" } : m
          ),
        true
      );
      showTempNotice("Still waiting for a connection.", 2600);
    } finally {
      retryingIdsRef.current.delete(message.id);
    }
  }

  function insertEmoji(emoji: string) {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const nextValue = draft.slice(0, start) + emoji + draft.slice(end);
    setDraft(nextValue);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursor = start + emoji.length;
      el.setSelectionRange(cursor, cursor);
    });
  }

  async function toggleNotifications() {
    if (!secret || !profile || notifBusy) return;
    setNotifBusy(true);

    try {
      if (prefs.notificationsEnabled) {
        if (swRegistrationRef.current?.pushManager) {
          const existingSub = await swRegistrationRef.current.pushManager
            .getSubscription()
            .catch(() => null);
          if (existingSub) {
            await unsubscribeMailboxPush(
              secret.code,
              profile.role,
              existingSub.endpoint
            ).catch(() => undefined);
            await existingSub.unsubscribe().catch(() => undefined);
          }
        }
        setPushActive(false);
        const nextPrefs = { ...prefs, notificationsEnabled: false };
        setPrefs(nextPrefs);
        saveRoomPrefs(profile.roomFingerprint, nextPrefs);
        showTempNotice("Notifications turned off");
        return;
      }

      if (typeof window === "undefined" || !("Notification" in window)) {
        showTempNotice("Notifications are not supported in this browser.", 3200);
        return;
      }

      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setNotifPermission(permission);

      if (permission !== "granted") {
        showTempNotice(
          permission === "denied"
            ? "Permission blocked in browser settings."
            : "Notification permission was not granted.",
          3200
        );
        return;
      }

      let pushRegistered = false;
      if (
        pushConfig.pushConfigured &&
        pushConfig.publicKey &&
        swRegistrationRef.current?.pushManager
      ) {
        try {
          let sub = await swRegistrationRef.current.pushManager.getSubscription();
          if (!sub) {
            sub = await swRegistrationRef.current.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(pushConfig.publicKey),
            });
          }
          await subscribeMailboxPush(secret.code, profile.role, sub.toJSON());
          pushRegistered = true;
        } catch {
          pushRegistered = false;
        }
      }

      setPushActive(pushRegistered);
      const nextPrefs = { ...prefs, notificationsEnabled: true };
      setPrefs(nextPrefs);
      saveRoomPrefs(profile.roomFingerprint, nextPrefs);
      showTempNotice(
        pushRegistered
          ? "Background push & open-tab notifications enabled"
          : "Open-tab notifications enabled",
        2600
      );
    } finally {
      setNotifBusy(false);
    }
  }

  function toggleAutoLockOnHide() {
    if (!profile) return;
    const nextPrefs = { ...prefs, autoLockOnHide: !prefs.autoLockOnHide };
    setPrefs(nextPrefs);
    saveRoomPrefs(profile.roomFingerprint, nextPrefs);
  }

  async function resetSpace() {
    if (
      !confirm(
        "Remove this space and its local message history from this device? This cannot be undone."
      )
    ) {
      return;
    }

    if (secret && profile && swRegistrationRef.current?.pushManager) {
      const sub = await swRegistrationRef.current.pushManager
        .getSubscription()
        .catch(() => null);
      if (sub) {
        await unsubscribeMailboxPush(secret.code, profile.role, sub.endpoint).catch(
          () => undefined
        );
        await sub.unsubscribe().catch(() => undefined);
      }
    }

    const fp = profile?.roomFingerprint;
    clearCryptoCache();
    await clearVault();
    clearRoomLocalMeta(fp);
    secretRef.current = null;
    profileRef.current = null;
    messagesRef.current = [];
    setVaultState(null);
    setSecret(null);
    setProfile(null);
    setMessages([]);
    setUnreadCount(0);
    setPushActive(false);
    setScreen("setup");
  }

  async function copyCode() {
    if (!secret) return;
    await navigator.clipboard.writeText(secret.code);
    showTempNotice("Invitation code copied");
  }

  function handleChatScroll() {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom < 48;
    isAtBottomRef.current = atBottom;
    if (atBottom && unreadCount > 0) {
      setUnreadCount(0);
    }
  }

  const shell = dark ? "bg-[#20211f] text-[#eee9df]" : "bg-[#f5f2ec] text-[#292821]";
  const panel = dark
    ? "bg-[#2b2c29] border-[#41413c]"
    : "bg-[#fffdf8] border-[#e9e2d7]";
  const muted = dark ? "text-[#aaa79e]" : "text-[#898477]";
  const field = dark
    ? "bg-[#353631] border-[#4a4b44] text-white placeholder:text-[#99968c]"
    : "bg-[#f7f4ee] border-[#e8e1d6] text-[#292821] placeholder:text-[#a19a8d]";

  return (
    <main className={`min-h-[100dvh] ${shell} transition-colors`}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col px-4 pb-6 pt-5 sm:px-5 sm:pb-8 sm:pt-7">
        <header className="mb-6 flex items-center justify-between sm:mb-8">
          <button
            onClick={() =>
              screen === "chat" ? void lockSpace() : setScreen("home")
            }
            className="flex items-center gap-2 rounded-full"
            aria-label="Little Space home"
          >
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                dark ? "bg-[#444239]" : "bg-[#e9e1d4]"
              }`}
            >
              <BookOpen size={19} />
            </span>
            <span className="text-left">
              <span className="block text-[15px] font-semibold tracking-tight">
                little space
              </span>
              <span
                className={`block text-[10px] uppercase tracking-[.16em] ${muted}`}
              >
                a quiet corner
              </span>
            </span>
          </button>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setDark(!dark)}
              className={`rounded-full p-2.5 ${
                dark ? "hover:bg-[#373832]" : "hover:bg-[#eae5dc]"
              }`}
              aria-label="Toggle theme"
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {secret && (
              <button
                onClick={() => {
                  setEmojiOpen(false);
                  setScreen(screen === "settings" ? "chat" : "settings");
                }}
                className={`relative rounded-full p-2.5 ${
                  dark ? "hover:bg-[#373832]" : "hover:bg-[#eae5dc]"
                }`}
                aria-label="Settings"
              >
                <MoreHorizontal size={20} />
                {unreadCount > 0 && screen !== "chat" && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#8c6e4e]" />
                )}
              </button>
            )}
          </div>
        </header>

        {screen === "setup" && (
          <section className="my-auto space-y-5">
            <div className="text-center">
              <div
                className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] ${
                  dark ? "bg-[#444239]" : "bg-[#e9e1d4]"
                }`}
              >
                <KeyRound size={27} />
              </div>
              <h1 className="text-3xl font-semibold tracking-tight">
                A space for two.
              </h1>
              <p className={`mt-2 text-sm ${muted}`}>
                Create a private space or join one with an invitation code.
              </p>
            </div>
            <div className={`rounded-3xl border p-5 ${panel}`}>
              <div
                className={`mb-4 grid grid-cols-2 rounded-xl p-1 ${
                  dark ? "bg-[#20211f]" : "bg-[#f2eee6]"
                }`}
              >
                <button
                  onClick={() => {
                    setMode("create");
                    setError("");
                  }}
                  className={`rounded-lg py-2 text-sm ${
                    mode === "create"
                      ? dark
                        ? "bg-[#45453e]"
                        : "bg-white shadow-sm"
                      : muted
                  }`}
                >
                  Create space
                </button>
                <button
                  onClick={() => {
                    setMode("join");
                    setError("");
                  }}
                  className={`rounded-lg py-2 text-sm ${
                    mode === "join"
                      ? dark
                        ? "bg-[#45453e]"
                        : "bg-white shadow-sm"
                      : muted
                  }`}
                >
                  Join space
                </button>
              </div>
              <label className={`mb-1 block text-xs font-medium ${muted}`}>
                Your display name
              </label>
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={24}
                placeholder="What should they call you?"
                className={`mb-4 w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}
              />
              {mode === "join" && (
                <>
                  <label className={`mb-1 block text-xs font-medium ${muted}`}>
                    Invitation code
                  </label>
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Paste the code you received"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className={`mb-4 w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}
                  />
                </>
              )}
              <label className={`mb-1 block text-xs font-medium ${muted}`}>
                Your private unlock phrase
              </label>
              <input
                type="password"
                value={setupPhrase}
                onChange={(e) => setSetupPhrase(e.target.value)}
                placeholder="14+ characters or several words"
                autoComplete="new-password"
                className={`w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}
              />
              <p className={`mt-2 text-[11px] leading-relaxed ${muted}`}>
                Use a strong phrase that is hard to guess. This phrase locks this
                device&apos;s local keys. It is not shared with the other person.
                Keep it safe: if you forget it, this device cannot unlock its saved
                space.
              </p>
              {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
              <button
                disabled={busy}
                onClick={() =>
                  mode === "create" ? void createSpace() : void joinSpace()
                }
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#625b4d] px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy
                  ? "Please wait…"
                  : mode === "create"
                  ? "Create my space"
                  : "Join private space"}
                <ChevronRight size={17} />
              </button>
            </div>
            <p className={`text-center text-[11px] ${muted}`}>
              No phone number · No account · Your messages are encrypted
            </p>
          </section>
        )}

        {screen === "home" && (
          <section className="flex flex-1 flex-col">
            <div className="mb-7 mt-3">
              <p
                className={`mb-2 text-xs uppercase tracking-[.2em] ${muted}`}
              >
                Your journal ·{" "}
                {new Date().toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </p>
              <h1 className="text-[34px] font-semibold leading-[1.12] tracking-[-.04em]">
                A little room
                <br />
                to breathe.
              </h1>
              <p
                className={`mt-3 max-w-[310px] text-sm leading-relaxed ${muted}`}
              >
                Collect your thoughts, keep small moments, and make space for what
                matters.
              </p>
            </div>
            <div className={`rounded-[26px] border p-5 shadow-sm ${panel}`}>
              <div className="mb-4 flex items-center justify-between">
                <span
                  className={`text-[11px] font-semibold uppercase tracking-[.17em] ${muted}`}
                >
                  Today&apos;s page
                </span>
                <Sparkles size={16} className={muted} />
              </div>
              <textarea
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  localStorage.setItem("ls-journal-note", e.target.value);
                }}
                rows={6}
                className={`w-full resize-none bg-transparent text-[15px] leading-7 outline-none ${
                  dark ? "text-[#eee9df]" : "text-[#514c42]"
                }`}
                placeholder="Write a little something…"
              />
              <div
                className={`mt-3 flex items-center justify-between border-t pt-3 ${
                  dark ? "border-[#41413c]" : "border-[#eee8de]"
                }`}
              >
                <span className={`text-[10px] ${muted}`}>
                  A note just for this device
                </span>
                <span className={`text-[10px] ${muted}`}>Saved here</span>
              </div>
            </div>
            <div className="mt-auto pt-8">
              {vault ? (
                <div className={`rounded-2xl border p-4 ${panel}`}>
                  <div className="mb-3 flex items-center gap-2">
                    <Lock size={15} className={muted} />
                    <span className={`text-xs font-medium ${muted}`}>
                      Open your private space
                    </span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void unlock(phrase);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="password"
                      value={phrase}
                      onChange={(e) => setPhrase(e.target.value)}
                      placeholder="Search your notes…"
                      autoComplete="current-password"
                      className={`min-w-0 flex-1 rounded-xl border px-3 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}
                    />
                    <button
                      disabled={busy}
                      aria-label="Open"
                      className="rounded-xl bg-[#625b4d] px-4 text-white disabled:opacity-50"
                    >
                      <ArrowUpRight size={19} />
                    </button>
                  </form>
                  {error && (
                    <p className="mt-2 text-xs text-red-500">{error}</p>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => {
                    setScreen("setup");
                    setError("");
                  }}
                  className="flex w-full items-center justify-between rounded-2xl bg-[#625b4d] px-5 py-4 text-left text-white"
                >
                  <span>
                    <span className="block text-sm font-semibold">
                      Create your private space
                    </span>
                    <span className="mt-1 block text-xs text-white/70">
                      A place only your paired devices can read.
                    </span>
                  </span>
                  <ChevronRight size={19} />
                </button>
              )}
              <p className={`mt-4 text-center text-[10px] ${muted}`}>
                Little Space · Keep the small things close.
              </p>
            </div>
          </section>
        )}

        {screen === "invite" && secret && (
          <section className="my-auto space-y-5">
            <div className="text-center">
              <div
                className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] ${
                  dark ? "bg-[#444239]" : "bg-[#e9e1d4]"
                }`}
              >
                <Heart size={27} />
              </div>
              <h1 className="text-3xl font-semibold tracking-tight">
                Your space is ready.
              </h1>
              <p className={`mt-2 text-sm ${muted}`}>
                Share this invitation code with the person you want to join.
              </p>
            </div>
            <div className={`rounded-3xl border p-5 ${panel}`}>
              <p
                className={`mb-2 text-center text-[10px] uppercase tracking-[.18em] ${muted}`}
              >
                Private invitation code
              </p>
              <div
                className={`break-all rounded-xl px-3 py-4 text-center font-mono text-[17px] tracking-wider ${
                  dark ? "bg-[#20211f]" : "bg-[#f3efe7]"
                }`}
              >
                {secret.code}
              </div>
              <button
                onClick={() => void copyCode()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#b9ad99] px-4 py-3 text-sm"
              >
                <Copy size={16} /> Copy invitation code
              </button>
              {notice && (
                <p className={`mt-2 text-center text-xs ${muted}`}>{notice}</p>
              )}
              <p className={`mt-3 text-[11px] leading-relaxed ${muted}`}>
                This code is the shared encryption secret. Send it privately, not
                in a public group. Anyone who obtains it may be able to join or
                read future messages.
              </p>
            </div>
            <button
              onClick={() => setScreen("chat")}
              className="w-full rounded-xl bg-[#625b4d] px-4 py-3.5 text-sm font-semibold text-white"
            >
              Continue to chat{" "}
              <ChevronRight className="ml-1 inline" size={17} />
            </button>
          </section>
        )}

        {screen === "chat" && secret && profile && (
          <section className="flex h-[calc(100dvh-100px)] flex-1 flex-col">
            <div
              className={`mb-3 flex items-center justify-between rounded-2xl border px-4 py-3 ${panel}`}
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e7dfd1] text-[#625b4d]">
                  <Heart size={18} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">Our little space</p>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-[#625b4d] px-2 py-0.5 text-[10px] font-medium text-white">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-0.5 flex items-center gap-1.5 text-[10px] ${muted}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        online ? "bg-green-500" : "bg-amber-500"
                      }`}
                    />
                    {online
                      ? syncing
                        ? "Checking for notes…"
                        : "Connected · live sync"
                      : "Offline · will retry automatically"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setScreen("settings")}
                  className={`rounded-full p-2 ${muted}`}
                  aria-label="Notification preferences"
                  title={
                    prefs.notificationsEnabled
                      ? "Notifications enabled"
                      : "Notifications off"
                  }
                >
                  {prefs.notificationsEnabled ? (
                    <Bell size={16} />
                  ) : (
                    <BellOff size={16} />
                  )}
                </button>
                <button
                  onClick={() => void refreshMessages()}
                  className={`rounded-full p-2 ${muted}`}
                  aria-label="Refresh messages"
                >
                  {online ? <Wifi size={17} /> : <WifiOff size={17} />}
                </button>
              </div>
            </div>

            <div className="mb-3 flex items-center justify-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-[10px] ${
                  dark
                    ? "bg-[#30312d] text-[#aaa79e]"
                    : "bg-[#ebe6dc] text-[#898477]"
                }`}
              >
                Encrypted room · {fingerprint} · Device {profile.role}
              </span>
            </div>

            <div
              ref={chatScrollRef}
              onScroll={handleChatScroll}
              className="relative flex-1 space-y-3 overflow-y-auto pb-4 pr-0.5"
              aria-live="polite"
            >
              {messages.length === 0 && (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                  <div
                    className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ${
                      dark ? "bg-[#30312d]" : "bg-[#ebe6dc]"
                    }`}
                  >
                    <MessageCircle size={22} className={muted} />
                  </div>
                  <p className="text-sm font-medium">A quiet beginning.</p>
                  <p
                    className={`mt-1 max-w-[230px] text-xs leading-relaxed ${muted}`}
                  >
                    When either of you sends a message, it will appear here.
                  </p>
                </div>
              )}

              {messages.map((message) => {
                const mine = message.sender === profile.role;
                const jumbo = isJumboEmoji(message.text);
                return (
                  <div
                    key={message.id}
                    className={`flex ${mine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[83%] rounded-2xl px-4 py-2.5 ${
                        mine
                          ? "rounded-br-md bg-[#625b4d] text-white"
                          : dark
                          ? "rounded-bl-md bg-[#353631]"
                          : "rounded-bl-md border border-[#ebe5da] bg-white"
                      }`}
                    >
                      <p
                        className={`whitespace-pre-wrap break-words leading-relaxed ${
                          jumbo ? "text-3xl leading-snug" : "text-[14px]"
                        }`}
                      >
                        {message.text}
                      </p>
                      <div
                        className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                          mine ? "text-white/70" : muted
                        }`}
                      >
                        <span>
                          {new Date(message.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {mine && message.status === "sending" && (
                          <span className="inline-flex items-center gap-0.5">
                            <Clock size={11} />
                            <span>Sending</span>
                          </span>
                        )}
                        {mine && message.status === "sent" && (
                          <span className="inline-flex items-center gap-0.5">
                            <Check size={12} />
                            <span>Sent</span>
                          </span>
                        )}
                        {mine && message.status === "delivered" && (
                          <span className="inline-flex items-center gap-0.5">
                            <CheckCheck size={12} />
                            <span>Delivered</span>
                          </span>
                        )}
                        {mine && message.status === "failed" && (
                          <button
                            type="button"
                            onClick={() => void retryMessage(message)}
                            className="inline-flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium text-red-200 underline hover:bg-red-500/30"
                          >
                            <AlertCircle size={11} />
                            <span>Failed · Retry</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {unreadCount > 0 && (
              <div className="mb-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => scrollToBottom(true)}
                  className="flex items-center gap-1.5 rounded-full bg-[#625b4d] px-3 py-1.5 text-xs font-medium text-white shadow-sm"
                >
                  <ArrowDown size={13} />
                  <span>
                    {unreadCount} new {unreadCount === 1 ? "message" : "messages"}
                  </span>
                </button>
              </div>
            )}

            {notice && (
              <p className={`mb-2 text-center text-xs ${muted}`}>{notice}</p>
            )}

            <div className="sticky bottom-1">
              {emojiOpen && (
                <EmojiPicker
                  dark={dark}
                  onSelect={insertEmoji}
                  onClose={() => setEmojiOpen(false)}
                />
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
                className={`flex items-end gap-1.5 rounded-2xl border p-2 ${panel}`}
              >
                <button
                  type="button"
                  data-emoji-toggle="true"
                  onClick={() => setEmojiOpen((open) => !open)}
                  aria-label="Toggle emoji picker"
                  aria-expanded={emojiOpen}
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    emojiOpen
                      ? dark
                        ? "bg-[#45453e] text-white"
                        : "bg-[#efe9de] text-[#292821]"
                      : muted
                  }`}
                >
                  <Smile size={19} />
                </button>
                <textarea
                  ref={textareaRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  rows={1}
                  maxLength={3000}
                  placeholder="Write a message…"
                  className={`max-h-28 min-h-[42px] flex-1 resize-y bg-transparent px-2 py-2.5 text-sm outline-none ${
                    dark
                      ? "placeholder:text-[#99968c]"
                      : "placeholder:text-[#a19a8d]"
                  }`}
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#625b4d] text-white disabled:opacity-40"
                  aria-label="Send message"
                >
                  <Send size={17} />
                </button>
              </form>
            </div>
            <p className={`mt-2 text-center text-[9px] ${muted}`}>
              End-to-end encrypted on your device before sending.
            </p>
          </section>
        )}

        {screen === "settings" && secret && profile && (
          <section className="space-y-4 pb-6">
            <button
              onClick={() => setScreen("chat")}
              className={`mb-2 flex items-center gap-2 text-sm ${muted}`}
            >
              <ArrowLeft size={16} /> Back to chat
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#625b4d] px-2 py-0.5 text-[10px] font-medium text-white">
                  {unreadCount} new
                </span>
              )}
            </button>
            <h1 className="text-3xl font-semibold tracking-tight">
              Your space
            </h1>

            <div className={`rounded-2xl border p-4 ${panel}`}>
              <p className={`text-xs ${muted}`}>Connected room</p>
              <p className="mt-1 font-mono text-sm">{fingerprint}</p>
              <p className={`mt-2 text-xs ${muted}`}>
                Your device:{" "}
                {profile.role === "A"
                  ? "Device A (Creator)"
                  : "Device B (Joined device)"}
              </p>
            </div>

            <div className={`rounded-2xl border p-4 ${panel}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Notifications</p>
                  <p className={`mt-1 text-xs leading-relaxed ${muted}`}>
                    Get notified when a new note arrives. Notification alerts
                    never display message text or sender details.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={notifBusy}
                  onClick={() => void toggleNotifications()}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                    prefs.notificationsEnabled
                      ? "bg-[#625b4d] text-white"
                      : dark
                      ? "border border-[#4a4b44] bg-[#353631]"
                      : "border border-[#d8cfc0] bg-[#f5f2ec]"
                  }`}
                >
                  {notifBusy
                    ? "Updating…"
                    : prefs.notificationsEnabled
                    ? "Enabled"
                    : "Enable"}
                </button>
              </div>

              <div
                className={`mt-3 space-y-1.5 rounded-xl p-3 text-[11px] leading-relaxed ${
                  dark ? "bg-[#20211f]" : "bg-[#f5f2ec]"
                }`}
              >
                <p>
                  <strong>Open-tab alerts:</strong>{" "}
                  {notifPermission === "unsupported"
                    ? "Not supported in this browser."
                    : notifPermission === "denied"
                    ? "Blocked in browser settings."
                    : prefs.notificationsEnabled
                    ? "Active while this app is open."
                    : "Off (permission is only requested if you enable)."}
                </p>
                <p>
                  <strong>Background Web Push (when closed):</strong>{" "}
                  {pushConfig.pushConfigured
                    ? pushActive
                      ? "Subscribed for background push."
                      : platformInfo.supportsPush
                      ? "Server ready — enable above to subscribe."
                      : "Push manager unavailable in this browser."
                    : "Requires VAPID keys on the server. Without VAPID keys, alerts only fire while the app stays open."}
                </p>
                {platformInfo.isIos && !platformInfo.isStandalone && (
                  <p className="text-amber-600 dark:text-amber-400">
                    On iPhone/iPad, open Share → Add to Home Screen and launch
                    from the Home Screen icon (iOS 16.4+) before enabling
                    notifications.
                  </p>
                )}
              </div>
              {notice && (
                <p className={`mt-2 text-xs ${muted}`}>{notice}</p>
              )}
            </div>

            <div className={`rounded-2xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">
                    Auto-lock when switching tabs
                  </p>
                  <p className={`mt-1 text-xs ${muted}`}>
                    Keep off to receive notes and notifications while this tab
                    stays open in the background.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleAutoLockOnHide}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-medium ${
                    prefs.autoLockOnHide
                      ? "bg-[#625b4d] text-white"
                      : dark
                      ? "border border-[#4a4b44] bg-[#353631]"
                      : "border border-[#d8cfc0] bg-[#f5f2ec]"
                  }`}
                >
                  {prefs.autoLockOnHide ? "On" : "Off"}
                </button>
              </div>
            </div>

            <div className={`rounded-2xl border p-4 ${panel}`}>
              <p className="text-sm font-semibold">Invitation code</p>
              <p className={`mt-1 text-xs ${muted}`}>
                Keep this code private. Anyone with it may be able to access the
                shared room.
              </p>
              <button
                onClick={() => setShowCode(!showCode)}
                className="mt-3 rounded-lg border px-3 py-2 text-xs"
              >
                {showCode ? "Hide code" : "Reveal invitation code"}
              </button>
              {showCode && (
                <div className="mt-3 break-all rounded-lg bg-black/5 p-3 font-mono text-xs">
                  {secret.code}
                </div>
              )}
              <button
                onClick={() => void copyCode()}
                className="mt-2 flex items-center gap-2 text-xs underline"
              >
                <Copy size={13} /> Copy code
              </button>
            </div>

            <button
              onClick={() => void lockSpace()}
              className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left ${panel}`}
            >
              <LockKeyhole size={18} />
              <span>
                <span className="block text-sm font-medium">
                  Lock this device
                </span>
                <span className={`text-xs ${muted}`}>
                  Return to the journal screen.
                </span>
              </span>
            </button>

            <button
              onClick={() => void resetSpace()}
              className="flex w-full items-center gap-3 rounded-2xl border border-red-200 p-4 text-left text-red-600"
            >
              <Trash2 size={18} />
              <span>
                <span className="block text-sm font-medium">
                  Remove local space
                </span>
                <span className="text-xs text-red-400">
                  Delete this device&apos;s local keys and history.
                </span>
              </span>
            </button>

            <p className={`text-[11px] leading-relaxed ${muted}`}>
              Removing this device does not erase the other person&apos;s copy or
              already queued messages. It also cannot revoke a code already
              shared; create a new room if the invitation secret is exposed.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
