"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  Copy,
  Heart,
  Image as ImageIcon,
  KeyRound,
  LockKeyhole,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Phone,
  PhoneMissed,
  Reply,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Sun,
  Trash2,
  Video,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { CallOverlay } from "@/components/CallOverlay";
import { DecoyNotes } from "@/components/DecoyNotes";
import { EmojiPicker } from "@/components/EmojiPicker";
import { EncryptedImage } from "@/components/EncryptedImage";
import { FakeAiChat } from "@/components/FakeAiChat";
import { PinPad } from "@/components/PinPad";
import {
  clearCryptoCache,
  decryptMessage,
  encryptMessage,
  randomCode,
  roomFingerprint,
  roomRealtimeChannel,
  unwrapVault,
  wrapVault,
} from "@/lib/crypto";
import { compressImageForEncryption } from "@/lib/image-utils";
import {
  clearRoomLocalMeta,
  clearVault,
  getVault,
  hashPinLocally,
  loadDecoyNotes,
  loadDisguiseConfig,
  loadMessages,
  loadNotifiedIds,
  loadPartnerName,
  loadRoomPrefs,
  loadThemeDark,
  saveDecoyNotes,
  saveDisguiseConfig,
  saveGestureVaultPayload,
  saveMessages,
  saveNotifiedIds,
  savePartnerName,
  saveProfile,
  saveRoomPrefs,
  saveThemeDark,
  setVault,
  unlockGestureVaultPayload,
} from "@/lib/storage";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import {
  createSpaceOnServer,
  fetchCallSignals,
  fetchPushConfig,
  fetchRoomMessages,
  fetchRoomStatus,
  joinSpaceOnServer,
  markMessagesStatus,
  sendCallSignal,
  sendEncryptedMessage,
  setRoomSealOnServer,
  subscribeMailboxPush,
  unsubscribeMailboxPush,
  uploadEncryptedImage,
  type CallSignalPayload,
  type PushConfigResponse,
  type RoomStatusResponse,
} from "@/lib/transport";
import type {
  ChatMessage,
  DecoyNote,
  DisguiseConfig,
  LocalProfile,
  ReplyRef,
  RoomPrefs,
  SecretData,
  Vault,
} from "@/lib/types";

type Screen =
  | "home"
  | "pin"
  | "setup"
  | "invite"
  | "chat"
  | "settings"
  | "decoy-notes"
  | "fake-ai";

interface ActiveCallState {
  callId: string;
  mode: "outgoing" | "incoming";
  callType: "audio" | "video";
  initialOffer?: RTCSessionDescriptionInit;
}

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

function formatDayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [vault, setVaultState] = useState<Vault | null>(null);
  const [secret, setSecret] = useState<SecretData | null>(null);
  const [profile, setProfile] = useState<LocalProfile | null>(null);

  const [unlockPin, setUnlockPin] = useState("");
  const [setupPin, setSetupPin] = useState("");
  const [nickname, setNickname] = useState("Me");
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [mode, setMode] = useState<"create" | "join">("create");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<ReplyRef | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const [online, setOnline] = useState(false);
  const [partnerOnline, setPartnerOnline] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [roomStatus, setRoomStatus] = useState<RoomStatusResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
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

  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [callSignals, setCallSignals] = useState<CallSignalPayload[]>([]);

  const [disguiseConfig, setDisguiseConfig] = useState<DisguiseConfig>({
    decoyPinHash: "",
    fakeAiPinHash: "",
    anyWrongPinOpensDecoy: true,
    gestureUnlockEnabled: true,
  });
  const [decoyNotesList, setDecoyNotesList] = useState<DecoyNote[]>([]);
  const [newRealPin, setNewRealPin] = useState("");
  const [newDecoyPin, setNewDecoyPin] = useState("");
  const [newFakeAiPin, setNewFakeAiPin] = useState("");
  const [decoyTitleDraft, setDecoyTitleDraft] = useState("");
  const [decoyBodyDraft, setDecoyBodyDraft] = useState("");
  const [pinSettingsStatus, setPinSettingsStatus] = useState("");

  const [prefs, setPrefs] = useState<RoomPrefs>({
    notificationsEnabled: false,
    autoLockOnHide: true,
  });
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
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
  const retryingIdsRef = useRef<Set<string>>(new Set());
  const refreshInFlightRef = useRef(false);
  const refreshQueuedRef = useRef(false);
  const errorStreakRef = useRef(0);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isAtBottomRef = useRef(true);
  const noticeTimerRef = useRef<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const sparkleTapTimesRef = useRef<number[]>([]);
  const gestureArmedUntilRef = useRef<number>(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);
  const mediaUrlCacheRef = useRef<Map<string, string>>(new Map());
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef(0);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const pickingMediaRef = useRef(false);
  const lastCallSignalAtRef = useRef(Date.now() - 10000);
  const seenCallOffersRef = useRef<Set<string>>(new Set());
  const wrongPinCountRef = useRef(0);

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

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  const showTempNotice = useCallback((text: string, durationMs = 2400) => {
    setNotice(text);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice("");
      noticeTimerRef.current = null;
    }, durationMs);
  }, []);

  const cacheMediaUrl = useCallback((mediaId: string, url: string) => {
    mediaUrlCacheRef.current.set(mediaId, url);
  }, []);

  const revokeAllMediaUrls = useCallback(() => {
    mediaUrlCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
    mediaUrlCacheRef.current.clear();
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
    setDark(loadThemeDark());
    setDisguiseConfig(loadDisguiseConfig());
    setDecoyNotesList(loadDecoyNotes());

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
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.body.style.background = dark ? "#20211f" : "#f5f2ec";
  }, [dark]);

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
        // Ignore
      }
    }
  }, []);

  const broadcastEvent = useCallback(
    async (event: string, payload: Record<string, unknown>) => {
      const ch = realtimeChannelRef.current;
      const activeSecret = secretRef.current;
      if (!ch || !activeSecret) return;
      try {
        const cipher = await encryptMessage(
          activeSecret.code,
          JSON.stringify(payload)
        );
        await ch.send({
          type: "broadcast",
          event,
          payload: { cipher, sender: profileRef.current?.role },
        });
      } catch {
        // Ignore broadcast failures; DB sync handles durability
      }
    },
    []
  );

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
        await sendEncryptedMessage(activeSecret.code, msg, activeProfile.nickname);
        await commitMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, status: m.status === "sent" || m.status === "sending" ? "sent" : m.status }
              : m
          )
        );
        void broadcastEvent("sync", { ts: Date.now() });
      } catch {
        await commitMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, status: "failed" } : m))
        );
      } finally {
        retryingIdsRef.current.delete(msg.id);
      }
    }
  }, [broadcastEvent, commitMessages]);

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
      const { messages: serverMsgs, partnerName: discoveredName } =
        await fetchRoomMessages(activeSecret.code, activeProfile.role);

      setOnline(true);
      errorStreakRef.current = 0;

      if (discoveredName) {
        setPartnerName(discoveredName);
        savePartnerName(activeProfile.roomFingerprint, discoveredName);
      }

      const currentMap = new Map(messagesRef.current.map((m) => [m.id, m]));
      const newlyArrivedPartner: ChatMessage[] = [];
      const toMarkDelivered: string[] = [];
      const toMarkRead: string[] = [];

      const activelyViewingChat =
        screenRef.current === "chat" &&
        document.visibilityState === "visible" &&
        document.hasFocus();

      let changed = false;

      for (const srv of serverMsgs) {
        const local = currentMap.get(srv.id);
        if (!local) {
          changed = true;
          if (srv.sender !== activeProfile.role) {
            newlyArrivedPartner.push(srv);
          }
          currentMap.set(srv.id, srv);
        } else if (
          srv.sender === activeProfile.role &&
          local.status !== srv.status &&
          local.status !== "sending"
        ) {
          changed = true;
          currentMap.set(srv.id, { ...local, status: srv.status });
        } else if (srv.sender !== activeProfile.role && local.status !== srv.status) {
          changed = true;
          currentMap.set(srv.id, { ...local, status: srv.status });
        }

        if (srv.sender !== activeProfile.role) {
          if (activelyViewingChat && srv.status !== "read") {
            toMarkRead.push(srv.id);
            const item = currentMap.get(srv.id);
            if (item) currentMap.set(srv.id, { ...item, status: "read" });
          } else if (!activelyViewingChat && srv.status === "sent") {
            toMarkDelivered.push(srv.id);
            const item = currentMap.get(srv.id);
            if (item) currentMap.set(srv.id, { ...item, status: "delivered" });
          }
        }
      }

      if (changed || toMarkRead.length > 0 || toMarkDelivered.length > 0) {
        const merged = Array.from(currentMap.values()).sort(
          (a, b) => a.createdAt - b.createdAt
        );
        await commitMessages(merged, true);
      }

      if (toMarkDelivered.length > 0 || toMarkRead.length > 0) {
        await markMessagesStatus(
          activeSecret.code,
          activeProfile.role,
          toMarkDelivered,
          toMarkRead
        ).catch(() => undefined);
        void broadcastEvent("status", { ts: Date.now() });
      }

      const unnotified = newlyArrivedPartner.filter(
        (m) => m.msgType !== "call" && !notifiedIdsRef.current.has(m.id)
      );

      if (unnotified.length > 0) {
        unnotified.forEach((m) => notifiedIdsRef.current.add(m.id));
        saveNotifiedIds(activeProfile.roomFingerprint, notifiedIdsRef.current);

        if (!activelyViewingChat) {
          setUnreadCount((c) => c + unnotified.length);
          void triggerPrivacyNotification();
        } else if (!isAtBottomRef.current) {
          setUnreadCount((c) => c + unnotified.length);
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
  }, [
    broadcastEvent,
    commitMessages,
    retryFailedMessages,
    scrollToBottom,
    triggerPrivacyNotification,
  ]);

  const handleIncomingCallSignals = useCallback(
    (signals: CallSignalPayload[]) => {
      if (signals.length === 0) return;

      for (const sig of signals) {
        if (sig.createdAt > lastCallSignalAtRef.current) {
          lastCallSignalAtRef.current = sig.createdAt;
        }
        if (sig.signalType === "offer" && sig.data?.sdp) {
          const callId = String(sig.data.callId || sig.id);
          if (seenCallOffersRef.current.has(callId)) continue;
          seenCallOffersRef.current.add(callId);

          if (activeCallRef.current) {
            // Already in another call -> send busy
            if (secretRef.current && profileRef.current) {
              void sendCallSignal(secretRef.current.code, profileRef.current.role, "busy", {
                callId,
              }).catch(() => undefined);
            }
            continue;
          }

          setActiveCall({
            callId,
            mode: "incoming",
            callType: sig.data.callType === "video" ? "video" : "audio",
            initialOffer: sig.data.sdp as RTCSessionDescriptionInit,
          });
        }
      }

      setCallSignals((prev) => {
        const existing = new Set(prev.map((p) => p.id));
        const added = signals.filter((s) => !existing.has(s.id));
        return added.length > 0 ? [...prev, ...added].slice(-80) : prev;
      });
    },
    []
  );

  // Supabase Realtime channel + adaptive fallback polling
  useEffect(() => {
    if (!secret || !profile) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    let callTimer: number | null = null;

    const sb = getSupabaseBrowser();
    if (sb) {
      void roomRealtimeChannel(secret.code).then((channelName) => {
        if (cancelled) return;
        const ch = sb.channel(channelName, {
          config: { presence: { key: profile.role } },
        });
        realtimeChannelRef.current = ch;

        ch.on("presence", { event: "sync" }, () => {
          const state = ch.presenceState();
          const partnerRole = profile.role === "A" ? "B" : "A";
          setPartnerOnline(Boolean(state[partnerRole]?.length));
        });

        ch.on("broadcast", { event: "sync" }, () => {
          void refreshMessages();
        });

        ch.on("broadcast", { event: "status" }, () => {
          void refreshMessages();
        });

        ch.on("broadcast", { event: "typing" }, async (msg) => {
          if (msg.payload?.sender === profile.role) return;
          setPartnerTyping(true);
          if (typingTimeoutRef.current) {
            window.clearTimeout(typingTimeoutRef.current);
          }
          typingTimeoutRef.current = window.setTimeout(() => {
            setPartnerTyping(false);
          }, 3200);
        });

        ch.on("broadcast", { event: "call-signal" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const plain = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as {
              signalType: CallSignalPayload["signalType"];
              data: Record<string, unknown>;
              createdAt: number;
              id?: string;
            };
            handleIncomingCallSignals([
              {
                id: plain.id || `rt-${Date.now()}-${Math.random()}`,
                sender: profile.role === "A" ? "B" : "A",
                signalType: plain.signalType,
                createdAt: plain.createdAt || Date.now(),
                data: plain.data || {},
              },
            ]);
          } catch {
            // Ignore unreadable signal
          }
        });

        ch.subscribe(async (status) => {
          if (status === "SUBSCRIBED") {
            await ch.track({ role: profile.role, at: Date.now() });
          }
        });
      });
    }

    const scheduleMessagePoll = () => {
      if (cancelled) return;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      const visible = document.visibilityState === "visible";
      const base = visible ? 3000 : 12000;
      const delay =
        errorStreakRef.current > 0
          ? Math.min(25000, base * Math.pow(2, errorStreakRef.current))
          : base;

      pollTimer = window.setTimeout(async () => {
        if (cancelled) return;
        if (typeof navigator === "undefined" || navigator.onLine !== false) {
          await refreshMessages();
        } else {
          setOnline(false);
        }
        scheduleMessagePoll();
      }, delay);
    };

    const pollCalls = async () => {
      if (cancelled) return;
      if (typeof navigator === "undefined" || navigator.onLine !== false) {
        const sigs = await fetchCallSignals(
          secret.code,
          profile.role,
          lastCallSignalAtRef.current
        ).catch(() => []);
        if (!cancelled && sigs.length > 0) {
          handleIncomingCallSignals(sigs);
        }
      }
      if (!cancelled) {
        callTimer = window.setTimeout(
          pollCalls,
          activeCallRef.current ? 900 : 2500
        );
      }
    };

    const triggerImmediateSync = () => {
      if (cancelled) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setOnline(false);
        return;
      }
      void refreshMessages().then(() => {
        if (!cancelled) scheduleMessagePoll();
      });
    };

    const onFocus = () => {
      pickingMediaRef.current = false;
      if (screenRef.current === "chat" && isAtBottomRef.current) {
        setUnreadCount(0);
      }
      triggerImmediateSync();
    };

    const onOffline = () => setOnline(false);

    const onSwMessage = (event: MessageEvent) => {
      if (
        event.data?.type === "ls-push-received" ||
        event.data?.type === "ls-call-received"
      ) {
        triggerImmediateSync();
      }
    };

    triggerImmediateSync();
    void pollCalls();
    void fetchRoomStatus(secret.code)
      .then(setRoomStatus)
      .catch(() => undefined);

    window.addEventListener("online", triggerImmediateSync);
    window.addEventListener("offline", onOffline);
    window.addEventListener("focus", onFocus);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      if (callTimer !== null) window.clearTimeout(callTimer);
      window.removeEventListener("online", triggerImmediateSync);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("focus", onFocus);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
      if (realtimeChannelRef.current && sb) {
        void sb.removeChannel(realtimeChannelRef.current);
        realtimeChannelRef.current = null;
      }
      setPartnerOnline(false);
      setPartnerTyping(false);
    };
  }, [handleIncomingCallSignals, profile, refreshMessages, secret]);

  const lockSpace = useCallback(async () => {
    clearCryptoCache();
    revokeAllMediaUrls();
    secretRef.current = null;
    profileRef.current = null;
    messagesRef.current = [];
    notifiedIdsRef.current = new Set();
    retryingIdsRef.current = new Set();
    setSecret(null);
    setProfile(null);
    setMessages([]);
    setUnreadCount(0);
    setEmojiOpen(false);
    setReplyingTo(null);
    setPreviewImageUrl(null);
    setActiveCall(null);
    setCallSignals([]);
    setShowCode(false);
    setUnlockPin("");
    setScreen("home");
    setError("");
  }, [revokeAllMediaUrls]);

  // Strict privacy auto-lock on background (paused only during active calls or file picker)
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (
          prefsRef.current.autoLockOnHide &&
          (secretRef.current ||
            screenRef.current === "decoy-notes" ||
            screenRef.current === "fake-ai") &&
          !activeCallRef.current &&
          !pickingMediaRef.current
        ) {
          void lockSpace();
        }
      } else if (document.visibilityState === "visible") {
        pickingMediaRef.current = false;
        if (secretRef.current && screenRef.current === "chat") {
          void refreshMessages();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [lockSpace, refreshMessages]);

  useEffect(() => {
    if (screen === "chat") {
      window.requestAnimationFrame(() => scrollToBottom(false));
    }
  }, [screen, scrollToBottom]);

  const openUnlockedSession = useCallback(async (rawSecretJson: string) => {
    const data = JSON.parse(rawSecretJson) as SecretData;
    const fp = await roomFingerprint(data.code);
    const nextProfile: LocalProfile = {
      role: data.role,
      nickname: data.nickname,
      roomFingerprint: fp,
    };
    secretRef.current = data;
    profileRef.current = nextProfile;
    notifiedIdsRef.current = loadNotifiedIds(fp);
    setPartnerName(loadPartnerName(fp));
    setPrefs(loadRoomPrefs(fp));
    setSecret(data);
    setProfile(nextProfile);
    setUnlockPin("");
    await saveProfile(nextProfile);

    const history = await loadMessages(fp, data.code);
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
  }, []);

  // Harder secret gesture Step 1: 3 taps on Sparkles icon arms the gesture for 5 seconds
  function handleSparkleGestureTap() {
    if (screen !== "home") return;
    const now = Date.now();
    const recent = sparkleTapTimesRef.current.filter((t) => now - t < 3000);
    recent.push(now);
    sparkleTapTimesRef.current = recent;

    if (recent.length >= 3) {
      sparkleTapTimesRef.current = [];
      gestureArmedUntilRef.current = now + 5000;
    }
  }

  // Harder secret gesture Step 2: press & hold book icon for 850ms while armed -> opens chat without PIN
  function handleBookPointerDown() {
    if (screen !== "home") return;
    if (gestureArmedUntilRef.current < Date.now()) return;
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTriggeredRef.current = false;

    holdTimerRef.current = window.setTimeout(async () => {
      holdTimerRef.current = null;
      holdTriggeredRef.current = true;
      gestureArmedUntilRef.current = 0;

      if (!vault) {
        setError("");
        setScreen("setup");
        return;
      }
      if (!disguiseConfig.gestureUnlockEnabled) return;

      const raw = await unlockGestureVaultPayload();
      if (raw) {
        await openUnlockedSession(raw);
      } else {
        setUnlockPin("");
        setScreen("pin");
      }
    }, 850);
  }

  function clearBookHoldTimer() {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }

  // Standard secret 3-tap gesture on the journal book icon -> opens PIN pad
  function handleSecretTriggerTap() {
    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false;
      return;
    }
    if (
      screen === "chat" ||
      screen === "decoy-notes" ||
      screen === "fake-ai"
    ) {
      void lockSpace();
      return;
    }
    if (screen !== "home") {
      setScreen("home");
      return;
    }

    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent;

    if (recent.length >= 3) {
      tapTimesRef.current = [];
      setError("");
      setUnlockPin("");
      if (vault) {
        setScreen("pin");
      } else {
        setScreen("setup");
      }
    }
  }

  const unlockWithPin = useCallback(
    async (pinValue: string) => {
      if (!vault || busy) return;

      setBusy(true);
      setError("");
      try {
        const cfg = loadDisguiseConfig();
        const enteredHash = await hashPinLocally(pinValue);

        // 1. Special Fake AI Panic PIN -> hides real chats and opens realistic AI helper
        if (cfg.fakeAiPinHash && enteredHash === cfg.fakeAiPinHash) {
          clearCryptoCache();
          revokeAllMediaUrls();
          secretRef.current = null;
          profileRef.current = null;
          messagesRef.current = [];
          setSecret(null);
          setProfile(null);
          setMessages([]);
          setUnlockPin("");
          setScreen("fake-ai");
          return;
        }

        // 2. Configured Decoy Notes PIN -> opens simple saved notes
        if (cfg.decoyPinHash && enteredHash === cfg.decoyPinHash) {
          setUnlockPin("");
          setScreen("decoy-notes");
          return;
        }

        // 3. Try real vault unwrap
        const raw = await unwrapVault(pinValue, vault);
        wrongPinCountRef.current = 0;
        if (cfg.gestureUnlockEnabled) {
          await saveGestureVaultPayload(raw).catch(() => undefined);
        }
        await openUnlockedSession(raw);
      } catch {
        const cfg = loadDisguiseConfig();
        if (cfg.anyWrongPinOpensDecoy) {
          setUnlockPin("");
          setScreen("decoy-notes");
          return;
        }

        wrongPinCountRef.current += 1;
        if (wrongPinCountRef.current >= 5) {
          window.setTimeout(() => {
            wrongPinCountRef.current = 0;
          }, 8000);
        }
        setError("Incorrect PIN");
        setUnlockPin("");
      } finally {
        setBusy(false);
      }
    },
    [busy, openUnlockedSession, revokeAllMediaUrls, vault]
  );

  function handlePinChange(nextPin: string) {
    setUnlockPin(nextPin);
    if (error) setError("");
    if (nextPin.length === 4) {
      void unlockWithPin(nextPin);
    }
  }

  async function createSpace() {
    if (!/^\d{4}$/.test(setupPin)) {
      setError("Choose a 4-digit PIN (numbers 0–9).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const code = randomCode();
      const status = await createSpaceOnServer(code);
      setRoomStatus(status);

      const data: SecretData = {
        code,
        role: "A",
        nickname: nickname.trim() || "Me",
      };
      const rawPayload = JSON.stringify(data);
      const encrypted = await wrapVault(setupPin, rawPayload);
      await setVault(encrypted);
      await saveGestureVaultPayload(rawPayload);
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
      setSetupPin("");
      setScreen("invite");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create your private space."
      );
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
    if (!/^\d{4}$/.test(setupPin)) {
      setError("Choose a 4-digit PIN (numbers 0–9).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const status = await joinSpaceOnServer(code);
      setRoomStatus(status);

      const data: SecretData = {
        code,
        role: "B",
        nickname: nickname.trim() || "Me",
      };
      const rawPayloadB = JSON.stringify(data);
      const encrypted = await wrapVault(setupPin, rawPayloadB);
      await setVault(encrypted);
      await saveGestureVaultPayload(rawPayloadB);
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
      setSetupPin("");
      setScreen("chat");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not join this private space."
      );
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
      msgType: "text",
      createdAt,
      status: "sending",
      replyTo: replyingTo || undefined,
    };

    setDraft("");
    setReplyingTo(null);
    setEmojiOpen(false);
    await commitMessages((prev) => [...prev, message], true);
    window.requestAnimationFrame(() => scrollToBottom(true));

    try {
      await sendEncryptedMessage(
        activeSecret.code,
        message,
        activeProfile.nickname
      );
      setOnline(true);
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === id
              ? { ...m, status: m.status === "sending" ? "sent" : m.status }
              : m
          ),
        true
      );
      void broadcastEvent("sync", { ts: Date.now() });
    } catch (err) {
      setOnline(false);
      await commitMessages(
        (prev) =>
          prev.map((m) => (m.id === id ? { ...m, status: "failed" } : m)),
        true
      );
      showTempNotice(
        err instanceof Error ? err.message : "Not sent yet — tap retry.",
        3500
      );
    }
  }

  async function handleImagePicked(event: ChangeEvent<HTMLInputElement>) {
    pickingMediaRef.current = false;
    const file = event.target.files?.[0];
    event.target.value = "";
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!file || !activeSecret || !activeProfile) return;

    setUploadingMedia(true);
    try {
      const compressed = await compressImageForEncryption(file);
      const attachment = await uploadEncryptedImage(
        activeSecret.code,
        compressed.bytes,
        compressed.mime,
        compressed.width,
        compressed.height
      );

      const id = crypto.randomUUID();
      const message: ChatMessage = {
        id,
        text: draft.trim(),
        sender: activeProfile.role,
        msgType: "image",
        createdAt: Date.now(),
        status: "sending",
        replyTo: replyingTo || undefined,
        media: attachment,
      };
      setDraft("");
      setReplyingTo(null);

      await commitMessages((prev) => [...prev, message], true);
      window.requestAnimationFrame(() => scrollToBottom(true));

      await sendEncryptedMessage(
        activeSecret.code,
        message,
        activeProfile.nickname
      );
      setOnline(true);
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === id
              ? { ...m, status: m.status === "sending" ? "sent" : m.status }
              : m
          ),
        true
      );
      void broadcastEvent("sync", { ts: Date.now() });
    } catch (err) {
      showTempNotice(
        err instanceof Error ? err.message : "Could not send photo.",
        3500
      );
    } finally {
      setUploadingMedia(false);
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
      await sendEncryptedMessage(
        activeSecret.code,
        message,
        activeProfile.nickname
      );
      setOnline(true);
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === message.id
              ? { ...m, status: m.status === "sending" ? "sent" : m.status }
              : m
          ),
        true
      );
      void broadcastEvent("sync", { ts: Date.now() });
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

  function startCall(callType: "audio" | "video") {
    if (!secret || !profile || activeCall) return;
    setActiveCall({
      callId: crypto.randomUUID(),
      mode: "outgoing",
      callType,
    });
  }

  async function handleCallClosed(
    outcome: "completed" | "missed" | "declined",
    durationSec: number
  ) {
    const ended = activeCallRef.current;
    setActiveCall(null);
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!ended || !activeSecret || !activeProfile) return;

    // Only caller logs the call summary so there is 1 call log entry per call
    if (ended.mode === "outgoing") {
      const logMsg: ChatMessage = {
        id: crypto.randomUUID(),
        text:
          outcome === "completed"
            ? `${ended.callType === "video" ? "Video" : "Voice"} call · ${formatDuration(durationSec)}`
            : outcome === "declined"
            ? `${ended.callType === "video" ? "Video" : "Voice"} call declined`
            : `Missed ${ended.callType} call`,
        sender: activeProfile.role,
        msgType: "call",
        createdAt: Date.now(),
        status: "sending",
        callMeta: {
          callType: ended.callType,
          outcome,
          durationSec,
        },
      };
      await commitMessages((prev) => [...prev, logMsg], true);
      try {
        await sendEncryptedMessage(
          activeSecret.code,
          logMsg,
          activeProfile.nickname
        );
        await commitMessages(
          (prev) =>
            prev.map((m) =>
              m.id === logMsg.id ? { ...m, status: "sent" } : m
            ),
          true
        );
        void broadcastEvent("sync", { ts: Date.now() });
      } catch {
        // Ignore call log upload failure
      }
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

  function handleDraftChange(val: string) {
    setDraft(val);
    const now = Date.now();
    if (val.trim() && now - lastTypingSentRef.current > 1800) {
      lastTypingSentRef.current = now;
      void broadcastEvent("typing", { ts: now });
    }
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

  function updateDisguise(partial: Partial<DisguiseConfig>) {
    const next = { ...disguiseConfig, ...partial };
    setDisguiseConfig(next);
    saveDisguiseConfig(next);
  }

  async function saveSecurityPins() {
    if (!secret) return;
    setPinSettingsStatus("");
    const real = newRealPin.trim();
    const decoy = newDecoyPin.trim();
    const fakeAi = newFakeAiPin.trim();

    if (real && !/^\d{4}$/.test(real)) {
      setPinSettingsStatus("Real PIN must be 4 digits.");
      return;
    }
    if (decoy && !/^\d{4}$/.test(decoy)) {
      setPinSettingsStatus("Decoy Notes PIN must be 4 digits.");
      return;
    }
    if (fakeAi && !/^\d{4}$/.test(fakeAi)) {
      setPinSettingsStatus("Fake AI PIN must be 4 digits.");
      return;
    }
    if (
      (decoy && decoy === real) ||
      (fakeAi && fakeAi === real) ||
      (decoy && fakeAi && decoy === fakeAi)
    ) {
      setPinSettingsStatus("Real, Decoy, and Fake AI PINs must be different.");
      return;
    }

    const nextConfig: DisguiseConfig = { ...disguiseConfig };
    if (decoy) {
      const h = await hashPinLocally(decoy);
      if (vault) {
        try {
          await unwrapVault(decoy, vault);
          setPinSettingsStatus("Decoy PIN cannot match your current Real PIN.");
          return;
        } catch {
          // distinct
        }
      }
      nextConfig.decoyPinHash = h;
    }
    if (fakeAi) {
      const h = await hashPinLocally(fakeAi);
      if (vault) {
        try {
          await unwrapVault(fakeAi, vault);
          setPinSettingsStatus("Fake AI PIN cannot match your current Real PIN.");
          return;
        } catch {
          // distinct
        }
      }
      nextConfig.fakeAiPinHash = h;
    }
    if (real) {
      const raw = JSON.stringify(secret);
      const wrapped = await wrapVault(real, raw);
      await setVault(wrapped);
      await saveGestureVaultPayload(raw);
      setVaultState(wrapped);
    }

    setDisguiseConfig(nextConfig);
    saveDisguiseConfig(nextConfig);
    setNewRealPin("");
    setNewDecoyPin("");
    setNewFakeAiPin("");
    setPinSettingsStatus("PIN settings saved");
    window.setTimeout(() => setPinSettingsStatus(""), 2500);
  }

  function addDecoyNoteFromSettings() {
    if (!decoyTitleDraft.trim() && !decoyBodyDraft.trim()) return;
    const next: DecoyNote[] = [
      {
        id: `decoy-${Date.now()}`,
        title: decoyTitleDraft.trim() || "Reminder",
        body: decoyBodyDraft.trim(),
        updatedAt: Date.now(),
      },
      ...decoyNotesList,
    ];
    setDecoyNotesList(next);
    saveDecoyNotes(next);
    setDecoyTitleDraft("");
    setDecoyBodyDraft("");
  }

  function removeDecoyNoteFromSettings(id: string) {
    const next = decoyNotesList.filter((n) => n.id !== id);
    setDecoyNotesList(next);
    saveDecoyNotes(next);
  }

  async function toggleRoomSeal() {
    if (!secret || !roomStatus) return;
    try {
      const next = await setRoomSealOnServer(secret.code, !roomStatus.sealed);
      setRoomStatus(next);
      showTempNotice(
        next.sealed
          ? "Room locked to current devices"
          : "Slot B unlocked for re-linking"
      );
    } catch {
      showTempNotice("Could not update room lock");
    }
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
    revokeAllMediaUrls();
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
    setScreen("home");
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

  const shell = dark
    ? "bg-[#20211f] text-[#eee9df]"
    : "bg-[#f5f2ec] text-[#292821]";
  const panel = dark
    ? "bg-[#2b2c29] border-[#41413c]"
    : "bg-[#fffdf8] border-[#e9e2d7]";
  const muted = dark ? "text-[#aaa79e]" : "text-[#898477]";
  const field = dark
    ? "bg-[#353631] border-[#4a4b44] text-white placeholder:text-[#99968c]"
    : "bg-[#f7f4ee] border-[#e8e1d6] text-[#292821] placeholder:text-[#a19a8d]";

  const partnerDisplay = partnerName || "Our little space";

  return (
    <main className={`min-h-[100dvh] ${shell} transition-colors`}>
      {activeCall && secret && profile && (
        <CallOverlay
          code={secret.code}
          myRole={profile.role}
          partnerLabel={partnerDisplay}
          mode={activeCall.mode}
          callType={activeCall.callType}
          callId={activeCall.callId}
          initialOffer={activeCall.initialOffer}
          incomingSignals={callSignals}
          onBroadcastSignal={(signalType, data) => {
            void broadcastEvent("call-signal", {
              id: `rt-${Date.now()}-${Math.random()}`,
              signalType,
              data,
              createdAt: Date.now(),
            });
          }}
          onClose={(outcome, durationSec) => {
            void handleCallClosed(outcome, durationSec);
          }}
        />
      )}

      {previewImageUrl && (
        <div
          onClick={() => setPreviewImageUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewImageUrl(null)}
            aria-label="Close image preview"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white"
          >
            <X size={20} />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewImageUrl}
            alt="Full screen shared photo"
            className="max-h-[90dvh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[540px] flex-col px-4 pb-5 pt-5 sm:px-5 sm:pb-7 sm:pt-7">
        <header className="mb-5 flex items-center justify-between sm:mb-6">
          <button
            type="button"
            onClick={handleSecretTriggerTap}
            onPointerDown={handleBookPointerDown}
            onPointerUp={clearBookHoldTimer}
            onPointerLeave={clearBookHoldTimer}
            onPointerCancel={clearBookHoldTimer}
            onContextMenu={(e) => e.preventDefault()}
            className="flex select-none items-center gap-2.5 rounded-full text-left"
            aria-label="Little Space home"
          >
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                dark ? "bg-[#444239]" : "bg-[#e9e1d4]"
              }`}
            >
              <BookOpen size={19} />
            </span>
            <span>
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
              type="button"
              onClick={() => {
                const next = !dark;
                setDark(next);
                saveThemeDark(next);
              }}
              className={`rounded-full p-2.5 ${
                dark ? "hover:bg-[#373832]" : "hover:bg-[#eae5dc]"
              }`}
              aria-label="Toggle theme"
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {secret && (
              <button
                type="button"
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

        {/* Innocent Journal Cover — shows NO chat, NO lock box, NO setup buttons */}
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
                Collect your thoughts, keep small moments, and make space for
                what matters.
              </p>
            </div>
            <div className={`rounded-[26px] border p-5 shadow-sm ${panel}`}>
              <div className="mb-4 flex items-center justify-between">
                <span
                  className={`text-[11px] font-semibold uppercase tracking-[.17em] ${muted}`}
                >
                  Today&apos;s page
                </span>
                <button
                  type="button"
                  onClick={handleSparkleGestureTap}
                  aria-label="Page sparkle"
                  className={`rounded-full p-1 ${muted}`}
                >
                  <Sparkles size={16} />
                </button>
              </div>
              <textarea
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  localStorage.setItem("ls-journal-note", e.target.value);
                }}
                rows={8}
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
            <p className={`mt-auto pt-8 text-center text-[10px] ${muted}`}>
              Little Space · Keep the small things close.
            </p>
          </section>
        )}

        {/* Decoy Notes (opened on wrong PIN or Decoy Notes PIN) */}
        {screen === "decoy-notes" && (
          <DecoyNotes dark={dark} onLock={() => void lockSpace()} />
        )}

        {/* Fake AI Assistant (opened on Special Fake AI PIN, hides all real chats) */}
        {screen === "fake-ai" && (
          <FakeAiChat dark={dark} onLock={() => void lockSpace()} />
        )}

        {/* Hidden 4-Digit PIN Pad */}
        {screen === "pin" && (
          <section className="my-auto py-4">
            <PinPad
              title="Enter PIN"
              subtitle="4-digit passkey for this device"
              pin={unlockPin}
              error={error}
              busy={busy}
              dark={dark}
              onChange={handlePinChange}
              onCancel={() => {
                setUnlockPin("");
                setError("");
                setScreen("home");
              }}
            />
          </section>
        )}

        {/* Hidden First-Time Setup */}
        {screen === "setup" && (
          <section className="my-auto space-y-5">
            <div className="text-center">
              <div
                className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[20px] ${
                  dark ? "bg-[#444239]" : "bg-[#e9e1d4]"
                }`}
              >
                <KeyRound size={24} />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight">
                A space for two.
              </h1>
              <p className={`mt-1.5 text-sm ${muted}`}>
                Create a private space or join with an invitation code.
              </p>
            </div>
            <div className={`rounded-3xl border p-5 ${panel}`}>
              <div
                className={`mb-4 grid grid-cols-2 rounded-xl p-1 ${
                  dark ? "bg-[#20211f]" : "bg-[#f2eee6]"
                }`}
              >
                <button
                  type="button"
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
                  type="button"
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
                Your name
              </label>
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={24}
                placeholder="How she sees you"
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
                Quick 4-digit PIN (for this phone)
              </label>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={setupPin}
                onChange={(e) =>
                  setSetupPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="4 digits (e.g. 2580)"
                className={`w-full rounded-xl border px-4 py-3 text-center font-mono text-lg tracking-[0.5em] outline-none focus:border-[#a99a81] ${field}`}
              />
              <p className={`mt-2 text-[11px] leading-relaxed ${muted}`}>
                Only you and she can pair into this space. Tap the book icon 3
                times on the journal cover to open this PIN pad anytime.
              </p>
              {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
              <button
                type="button"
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
              <button
                type="button"
                onClick={() => setScreen("home")}
                className={`mt-3 w-full text-center text-xs ${muted}`}
              >
                Back to journal
              </button>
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
                Send this invitation code to her privately. Once she joins, the
                room locks to just the two of you.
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
                type="button"
                onClick={() => void copyCode()}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#b9ad99] px-4 py-3 text-sm"
              >
                <Copy size={16} /> Copy invitation code
              </button>
              {notice && (
                <p className={`mt-2 text-center text-xs ${muted}`}>{notice}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScreen("chat")}
              className="w-full rounded-xl bg-[#625b4d] px-4 py-3.5 text-sm font-semibold text-white"
            >
              Continue to chat{" "}
              <ChevronRight className="ml-1 inline" size={17} />
            </button>
          </section>
        )}

        {/* WhatsApp-like Private Two-Person Chat */}
        {screen === "chat" && secret && profile && (
          <section className="flex h-[calc(100dvh-94px)] flex-1 flex-col">
            <div
              className={`mb-2.5 flex items-center justify-between rounded-2xl border px-3.5 py-2.5 ${panel}`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e7dfd1] text-[#625b4d]">
                  <Heart size={18} />
                  {partnerOnline && (
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold">
                      {partnerDisplay}
                    </p>
                    {unreadCount > 0 && (
                      <span className="rounded-full bg-[#625b4d] px-2 py-0.5 text-[10px] font-medium text-white">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <p
                    className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${muted}`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        partnerTyping
                          ? "bg-emerald-500 animate-pulse"
                          : online
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                      }`}
                    />
                    {partnerTyping
                      ? "typing…"
                      : partnerOnline
                      ? "online"
                      : online
                      ? syncing
                        ? "syncing…"
                        : "encrypted · ready"
                      : "offline · retrying"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => startCall("audio")}
                  className={`rounded-full p-2 ${
                    dark ? "hover:bg-[#373832]" : "hover:bg-[#f0ebe2]"
                  }`}
                  aria-label="Voice call"
                  title="Voice call"
                >
                  <Phone size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => startCall("video")}
                  className={`rounded-full p-2 ${
                    dark ? "hover:bg-[#373832]" : "hover:bg-[#f0ebe2]"
                  }`}
                  aria-label="Video call"
                  title="Video call"
                >
                  <Video size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => void refreshMessages()}
                  className={`rounded-full p-2 ${muted}`}
                  aria-label="Sync messages"
                  title="Sync now"
                >
                  {online ? <Wifi size={16} /> : <WifiOff size={16} />}
                </button>
                <button
                  type="button"
                  onClick={() => void lockSpace()}
                  className={`rounded-full p-2 ${muted}`}
                  aria-label="Lock chat"
                  title="Lock immediately"
                >
                  <LockKeyhole size={16} />
                </button>
              </div>
            </div>

            <div
              ref={chatScrollRef}
              onScroll={handleChatScroll}
              className="relative flex-1 space-y-2.5 overflow-y-auto pb-3 pr-0.5"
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
                  <p className="text-sm font-medium">Just the two of you.</p>
                  <p
                    className={`mt-1 max-w-[240px] text-xs leading-relaxed ${muted}`}
                  >
                    Send a message, photo, or start a voice or video call.
                  </p>
                </div>
              )}

              {messages.map((message, idx) => {
                const mine = message.sender === profile.role;
                const prev = idx > 0 ? messages[idx - 1] : null;
                const showDate =
                  !prev ||
                  new Date(prev.createdAt).toDateString() !==
                    new Date(message.createdAt).toDateString();

                if (message.msgType === "call") {
                  const missed = message.callMeta?.outcome !== "completed";
                  return (
                    <div key={message.id}>
                      {showDate && (
                        <div className="my-2 flex justify-center">
                          <span
                            className={`rounded-full px-3 py-0.5 text-[10px] ${
                              dark
                                ? "bg-[#30312d] text-[#aaa79e]"
                                : "bg-[#ebe6dc] text-[#898477]"
                            }`}
                          >
                            {formatDayLabel(message.createdAt)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-center py-1">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${
                            dark
                              ? "border-[#41413c] bg-[#2b2c29] text-[#cbc6bb]"
                              : "border-[#e6dfd2] bg-[#fffdf8] text-[#5e584c]"
                          }`}
                        >
                          {missed ? (
                            <PhoneMissed size={13} className="text-red-500" />
                          ) : message.callMeta?.callType === "video" ? (
                            <Video size={13} />
                          ) : (
                            <Phone size={13} />
                          )}
                          <span>{message.text}</span>
                          <span className={muted}>
                            ·{" "}
                            {new Date(message.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </span>
                      </div>
                    </div>
                  );
                }

                const jumbo =
                  message.msgType === "text" && isJumboEmoji(message.text);

                return (
                  <div key={message.id}>
                    {showDate && (
                      <div className="my-2 flex justify-center">
                        <span
                          className={`rounded-full px-3 py-0.5 text-[10px] ${
                            dark
                              ? "bg-[#30312d] text-[#aaa79e]"
                              : "bg-[#ebe6dc] text-[#898477]"
                          }`}
                        >
                          {formatDayLabel(message.createdAt)}
                        </span>
                      </div>
                    )}
                    <div
                      className={`group flex items-end gap-1.5 ${
                        mine ? "justify-end" : "justify-start"
                      }`}
                    >
                      {mine && (
                        <button
                          type="button"
                          onClick={() =>
                            setReplyingTo({
                              id: message.id,
                              sender: message.sender,
                              preview:
                                message.msgType === "image"
                                  ? message.text || "Photo"
                                  : message.text.slice(0, 80),
                            })
                          }
                          aria-label="Reply to message"
                          className={`mb-1 rounded-full p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 ${muted}`}
                        >
                          <Reply size={13} />
                        </button>
                      )}

                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 ${
                          mine
                            ? "rounded-br-sm bg-[#5e584a] text-white"
                            : dark
                            ? "rounded-bl-sm bg-[#353631]"
                            : "rounded-bl-sm border border-[#ebe5da] bg-white"
                        }`}
                      >
                        {message.replyTo && (
                          <div
                            className={`mb-1.5 rounded-lg border-l-2 px-2.5 py-1 text-[11px] ${
                              mine
                                ? "border-white/50 bg-black/15 text-white/85"
                                : dark
                                ? "border-[#a89b84] bg-black/20 text-[#ccc7bc]"
                                : "border-[#8c7d65] bg-[#f4efe6] text-[#5e584c]"
                            }`}
                          >
                            <span className="block font-semibold">
                              {message.replyTo.sender === profile.role
                                ? "You"
                                : partnerDisplay}
                            </span>
                            <span className="line-clamp-1">
                              {message.replyTo.preview}
                            </span>
                          </div>
                        )}

                        {message.msgType === "image" && message.media && (
                          <div className="mb-1.5">
                            <EncryptedImage
                              code={secret.code}
                              attachment={message.media}
                              cachedUrl={mediaUrlCacheRef.current.get(
                                message.media.mediaId
                              )}
                              onCacheUrl={cacheMediaUrl}
                              onPreview={setPreviewImageUrl}
                              dark={dark}
                            />
                          </div>
                        )}

                        {message.text && (
                          <p
                            className={`whitespace-pre-wrap break-words leading-relaxed ${
                              jumbo ? "text-3xl leading-snug" : "text-[14px]"
                            }`}
                          >
                            {message.text}
                          </p>
                        )}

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
                            <Clock size={11} aria-label="Sending" />
                          )}
                          {mine && message.status === "sent" && (
                            <Check size={12} aria-label="Sent" />
                          )}
                          {mine && message.status === "delivered" && (
                            <CheckCheck size={12} aria-label="Delivered" />
                          )}
                          {mine && message.status === "read" && (
                            <CheckCheck
                              size={12}
                              className="text-sky-300"
                              aria-label="Read"
                            />
                          )}
                          {mine && message.status === "failed" && (
                            <button
                              type="button"
                              onClick={() => void retryMessage(message)}
                              className="inline-flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-medium text-red-200 underline"
                            >
                              <AlertCircle size={11} />
                              <span>Failed · Retry</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {!mine && (
                        <button
                          type="button"
                          onClick={() =>
                            setReplyingTo({
                              id: message.id,
                              sender: message.sender,
                              preview:
                                message.msgType === "image"
                                  ? message.text || "Photo"
                                  : message.text.slice(0, 80),
                            })
                          }
                          aria-label="Reply to message"
                          className={`mb-1 rounded-full p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 ${muted}`}
                        >
                          <Reply size={13} />
                        </button>
                      )}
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
                    {unreadCount} new{" "}
                    {unreadCount === 1 ? "message" : "messages"}
                  </span>
                </button>
              </div>
            )}

            {notice && (
              <p className={`mb-1.5 text-center text-xs ${muted}`}>{notice}</p>
            )}

            <div className="sticky bottom-1">
              {emojiOpen && (
                <EmojiPicker
                  dark={dark}
                  onSelect={insertEmoji}
                  onClose={() => setEmojiOpen(false)}
                />
              )}

              {replyingTo && (
                <div
                  className={`mb-1.5 flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${panel}`}
                >
                  <div className="min-w-0 border-l-2 border-[#8c7d65] pl-2.5">
                    <p className="font-semibold">
                      Replying to{" "}
                      {replyingTo.sender === profile.role
                        ? "yourself"
                        : partnerDisplay}
                    </p>
                    <p className={`truncate ${muted}`}>{replyingTo.preview}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    aria-label="Cancel reply"
                    className={`p-1 ${muted}`}
                  >
                    <X size={15} />
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleImagePicked(e)}
                className="hidden"
              />

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
                className={`flex items-end gap-1 rounded-2xl border p-1.5 ${panel}`}
              >
                <button
                  type="button"
                  data-emoji-toggle="true"
                  onClick={() => setEmojiOpen((open) => !open)}
                  aria-label="Toggle emoji picker"
                  aria-expanded={emojiOpen}
                  className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-xl ${
                    emojiOpen
                      ? dark
                        ? "bg-[#45453e] text-white"
                        : "bg-[#efe9de] text-[#292821]"
                      : muted
                  }`}
                >
                  <Smile size={19} />
                </button>
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => {
                    pickingMediaRef.current = true;
                    fileInputRef.current?.click();
                  }}
                  aria-label="Send photo"
                  className={`flex h-10 w-9 shrink-0 items-center justify-center rounded-xl disabled:opacity-40 ${muted}`}
                >
                  <ImageIcon size={18} />
                </button>
                <textarea
                  ref={textareaRef}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  rows={1}
                  maxLength={3000}
                  placeholder={uploadingMedia ? "Encrypting photo…" : "Message…"}
                  className={`max-h-28 min-h-[40px] flex-1 resize-y bg-transparent px-1.5 py-2 text-sm outline-none ${
                    dark
                      ? "placeholder:text-[#99968c]"
                      : "placeholder:text-[#a19a8d]"
                  }`}
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || uploadingMedia}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#625b4d] text-white disabled:opacity-40"
                  aria-label="Send message"
                >
                  <Send size={17} />
                </button>
              </form>
            </div>
          </section>
        )}

        {/* Settings */}
        {screen === "settings" && secret && profile && (
          <section className="space-y-4 pb-6">
            <button
              type="button"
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
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-xs ${muted}`}>Connected room</p>
                  <p className="mt-1 font-mono text-sm">{fingerprint}</p>
                  <p className={`mt-1.5 text-xs ${muted}`}>
                    Your device:{" "}
                    {profile.role === "A"
                      ? "Device A (Creator)"
                      : "Device B (Partner)"}
                  </p>
                </div>
                <ShieldCheck size={22} className={muted} />
              </div>
              {roomStatus && (
                <div
                  className={`mt-3 flex items-center justify-between rounded-xl p-3 text-xs ${
                    dark ? "bg-[#20211f]" : "bg-[#f5f2ec]"
                  }`}
                >
                  <span>
                    {roomStatus.sealed
                      ? "Locked to 2 people only"
                      : "Waiting for partner to join"}
                  </span>
                  <button
                    type="button"
                    onClick={() => void toggleRoomSeal()}
                    className="underline"
                  >
                    {roomStatus.sealed ? "Allow re-link" : "Seal now"}
                  </button>
                </div>
              )}
            </div>

            <div className={`rounded-2xl border p-4 ${panel}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Notifications</p>
                  <p className={`mt-1 text-xs leading-relaxed ${muted}`}>
                    Alerts never display message text or sender details.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={notifBusy}
                  onClick={() => void toggleNotifications()}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium disabled:opacity-50 ${
                    prefs.notificationsEnabled
                      ? "bg-[#625b4d] text-white"
                      : dark
                      ? "border border-[#4a4b44] bg-[#353631]"
                      : "border border-[#d8cfc0] bg-[#f5f2ec]"
                  }`}
                >
                  {prefs.notificationsEnabled ? (
                    <>
                      <Bell size={13} /> Enabled
                    </>
                  ) : (
                    <>
                      <BellOff size={13} /> Enable
                    </>
                  )}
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
                    ? "Active while open."
                    : "Off."}
                </p>
                <p>
                  <strong>Background Web Push:</strong>{" "}
                  {pushConfig.pushConfigured
                    ? pushActive
                      ? "Subscribed."
                      : platformInfo.supportsPush
                      ? "Server ready — enable above to subscribe."
                      : "Unavailable in this browser."
                    : "Requires VAPID keys on the server."}
                </p>
                {platformInfo.isIos && !platformInfo.isStandalone && (
                  <p className="text-amber-600 dark:text-amber-400">
                    On iOS, add to Home Screen first (Share → Add to Home
                    Screen) on iOS 16.4+.
                  </p>
                )}
              </div>
            </div>

            <div className={`rounded-2xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">
                    Lock immediately when hidden
                  </p>
                  <p className={`mt-1 text-xs ${muted}`}>
                    Returns to the journal cover whenever you leave or switch
                    apps. Tap the book icon 3 times + PIN to re-open.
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

            <div className={`space-y-4 rounded-2xl border p-4 ${panel}`}>
              <div>
                <p className="text-sm font-semibold">
                  PINs, Decoy Notes &amp; Fake AI Mode
                </p>
                <p className={`mt-1 text-xs leading-relaxed ${muted}`}>
                  Manage what opens for different PINs. Hard no-PIN gesture: tap
                  the ✨ sparkle icon 3 times, then hold the top-left book icon
                  for 1 second.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium">
                  Hard gesture unlock (no PIN)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateDisguise({
                      gestureUnlockEnabled: !disguiseConfig.gestureUnlockEnabled,
                    })
                  }
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium ${
                    disguiseConfig.gestureUnlockEnabled
                      ? "bg-[#625b4d] text-white"
                      : dark
                      ? "border border-[#4a4b44] bg-[#353631]"
                      : "border border-[#d8cfc0] bg-[#f5f2ec]"
                  }`}
                >
                  {disguiseConfig.gestureUnlockEnabled ? "On" : "Off"}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium">
                  Open decoy notes on any wrong PIN
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateDisguise({
                      anyWrongPinOpensDecoy: !disguiseConfig.anyWrongPinOpensDecoy,
                    })
                  }
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium ${
                    disguiseConfig.anyWrongPinOpensDecoy
                      ? "bg-[#625b4d] text-white"
                      : dark
                      ? "border border-[#4a4b44] bg-[#353631]"
                      : "border border-[#d8cfc0] bg-[#f5f2ec]"
                  }`}
                >
                  {disguiseConfig.anyWrongPinOpensDecoy ? "On" : "Off"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className={`mb-1 block text-[11px] ${muted}`}>
                    Change Real PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newRealPin}
                    onChange={(e) =>
                      setNewRealPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="4 digits"
                    className={`w-full rounded-xl border px-3 py-2 text-center font-mono text-sm tracking-widest outline-none ${field}`}
                  />
                </div>
                <div>
                  <label className={`mb-1 block text-[11px] ${muted}`}>
                    Decoy Notes PIN {disguiseConfig.decoyPinHash ? "(set)" : ""}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newDecoyPin}
                    onChange={(e) =>
                      setNewDecoyPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="4 digits"
                    className={`w-full rounded-xl border px-3 py-2 text-center font-mono text-sm tracking-widest outline-none ${field}`}
                  />
                </div>
                <div>
                  <label className={`mb-1 block text-[11px] ${muted}`}>
                    Fake AI PIN {disguiseConfig.fakeAiPinHash ? "(set)" : ""}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newFakeAiPin}
                    onChange={(e) =>
                      setNewFakeAiPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="4 digits"
                    className={`w-full rounded-xl border px-3 py-2 text-center font-mono text-sm tracking-widest outline-none ${field}`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void saveSecurityPins()}
                  className="rounded-xl bg-[#625b4d] px-3.5 py-2 text-xs font-medium text-white"
                >
                  Save PIN changes
                </button>
                {disguiseConfig.decoyPinHash && (
                  <button
                    type="button"
                    onClick={() => updateDisguise({ decoyPinHash: "" })}
                    className={`rounded-xl border px-3 py-2 text-xs ${muted}`}
                  >
                    Clear Decoy PIN
                  </button>
                )}
                {disguiseConfig.fakeAiPinHash && (
                  <button
                    type="button"
                    onClick={() => updateDisguise({ fakeAiPinHash: "" })}
                    className={`rounded-xl border px-3 py-2 text-xs ${muted}`}
                  >
                    Clear AI PIN
                  </button>
                )}
              </div>
              {pinSettingsStatus && (
                <p className={`text-xs ${muted}`}>{pinSettingsStatus}</p>
              )}

              <div
                className={`space-y-2 rounded-xl p-3 ${
                  dark ? "bg-[#20211f]" : "bg-[#f5f2ec]"
                }`}
              >
                <p className="text-xs font-semibold">
                  Decoy notes ({decoyNotesList.length})
                </p>
                <div className="space-y-1.5">
                  {decoyNotesList.map((dn) => (
                    <div
                      key={dn.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate">{dn.title}</span>
                      <button
                        type="button"
                        onClick={() => removeDecoyNoteFromSettings(dn.id)}
                        className="shrink-0 text-red-500 underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5 pt-1">
                  <input
                    value={decoyTitleDraft}
                    onChange={(e) => setDecoyTitleDraft(e.target.value)}
                    placeholder="New decoy note title"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${field}`}
                  />
                  <input
                    value={decoyBodyDraft}
                    onChange={(e) => setDecoyBodyDraft(e.target.value)}
                    placeholder="Decoy note text"
                    className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${field}`}
                  />
                  <button
                    type="button"
                    onClick={addDecoyNoteFromSettings}
                    className="rounded-lg border border-[#b9ad99] px-3 py-1.5 text-xs"
                  >
                    Add decoy note
                  </button>
                </div>
              </div>
            </div>

            <div className={`rounded-2xl border p-4 ${panel}`}>
              <p className="text-sm font-semibold">Invitation code</p>
              <p className={`mt-1 text-xs ${muted}`}>
                Keep this code private between the two of you.
              </p>
              <button
                type="button"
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
                type="button"
                onClick={() => void copyCode()}
                className="mt-2 flex items-center gap-2 text-xs underline"
              >
                <Copy size={13} /> Copy code
              </button>
            </div>

            <button
              type="button"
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
              type="button"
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
          </section>
        )}
      </div>
    </main>
  );
}
