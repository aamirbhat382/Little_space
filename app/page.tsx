"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  BookOpen,
  CalendarHeart,
  ChevronRight,
  Copy,
  Download,
  EyeOff,
  Heart,
  KeyRound,
  LockKeyhole,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Phone,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Video,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { CallOverlay } from "@/components/CallOverlay";
import {
  SpacePhotosView,
  SpaceSearchView,
} from "@/components/ChatBrowsePanel";
import { ChatComposer } from "@/components/ChatComposer";
import { ChatWallpaper } from "@/components/ChatWallpaper";
import { DecoyNotes } from "@/components/DecoyNotes";
import { FakeAiChat } from "@/components/FakeAiChat";
import { MessageBubble } from "@/components/MessageBubble";
import { PinPad } from "@/components/PinPad";
import { CHAT_THEMES, getChatTheme } from "@/lib/chat-themes";
import {
  clearCryptoCache,
  decryptMessage,
  encryptMessage,
  randomCode,
  roomFingerprint,
  roomRealtimeChannel,
  unwrapVault,
  warmRoomCrypto,
  wrapVault,
} from "@/lib/crypto";
import { compressImageForEncryption } from "@/lib/image-utils";
import {
  clearRoomLocalMeta,
  clearVault,
  flushScheduledSaves,
  getVault,
  hashPinLocally,
  loadDecoyNotes,
  loadDisguiseConfig,
  loadMessages,
  loadNotifiedIds,
  loadPartnerName,
  loadRomanticMeta,
  loadRoomPrefs,
  loadThemeDark,
  removeEncryptedMediaLocal,
  resolvePushCover,
  saveDecoyNotes,
  saveDisguiseConfig,
  saveGestureVaultPayload,
  saveMessages,
  saveNotifiedIds,
  savePartnerName,
  saveProfile,
  savePushCoverLocal,
  saveRomanticMeta,
  saveRoomPrefs,
  saveThemeDark,
  scheduleSaveMessages,
  setVault,
  unlockGestureVaultPayload,
} from "@/lib/storage";
import { getSupabaseBrowser } from "@/lib/supabase-browser";
import {
  buildEncryptedMessageRow,
  createSpaceOnServer,
  decryptEncryptedRow,
  deleteMessageOnServer,
  downloadEncryptedImage,
  downloadViewOnceImageUrl,
  fetchCallSignals,
  fetchPushConfig,
  fetchRoomMessages,
  fetchRoomStatus,
  joinSpaceOnServer,
  markMessagesStatus,
  pruneServerMessages,
  sendCallSignal,
  sendDeleteEvent,
  sendEditEvent,
  sendEncryptedMessage,
  sendHeartPulse,
  sendReaction,
  sendRomanticMeta,
  sendViewOnceOpenedEvent,
  setRoomSealOnServer,
  subscribeMailboxPush,
  unsubscribeMailboxPush,
  uploadEncryptedAudio,
  uploadEncryptedImage,
  type CallSignalPayload,
  type EncryptedServerRow,
  type PushConfigResponse,
  type RoomStatusResponse,
} from "@/lib/transport";
import type {
  ChatMessage,
  DecoyNote,
  DisguiseConfig,
  LocalProfile,
  MediaAttachment,
  PushDisguisePreset,
  ReplyRef,
  RomanticMeta,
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

function parseLocalDate(dateStr?: string): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function getDaysTogether(sinceStr?: string): number | null {
  const start = parseLocalDate(sinceStr);
  if (!start) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - start.getTime()) / 86_400_000) + 1;
  return diff >= 1 ? diff : null;
}

function formatMilestoneCountdown(dateStr?: string): string | null {
  const target = parseLocalDate(dateStr);
  if (!target) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Today ✨";
  if (diff === 1) return "Tomorrow";
  if (diff > 1) return `in ${diff} days`;
  return `${Math.abs(diff)} days ago`;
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

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const MESSAGE_PAGE_SIZE = 30;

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
  const [visibleCount, setVisibleCount] = useState(MESSAGE_PAGE_SIZE);
  const [replyingTo, setReplyingTo] = useState<ReplyRef | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
  const [settingsTab, setSettingsTab] = useState<
    "info" | "search" | "photos" | "themes" | "privacy"
  >("info");
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(
    null
  );
  const [previewImage, setPreviewImage] = useState<{
    url: string;
    mime?: string;
  } | null>(null);
  const [viewOncePreview, setViewOncePreview] = useState<{
    messageId: string;
    url: string;
    caption: string;
  } | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [viewportOffsetTop, setViewportOffsetTop] = useState<number>(0);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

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
  const [unreadCount, setUnreadCount] = useState(0);

  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [callSignals, setCallSignals] = useState<CallSignalPayload[]>([]);
  const [openMenuMessageId, setOpenMenuMessageId] = useState<string | null>(null);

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
    chatTheme: "warm-paper",
    chatWallpaper: "as-doodle",
  });
  const [romanticMeta, setRomanticMeta] = useState<RomanticMeta>({ updatedAt: 0 });
  const [editingDates, setEditingDates] = useState(false);
  const [dateSinceDraft, setDateSinceDraft] = useState("");
  const [milestoneTitleDraft, setMilestoneTitleDraft] = useState("");
  const [milestoneDateDraft, setMilestoneDateDraft] = useState("");
  const [pinnedNoteDraft, setPinnedNoteDraft] = useState("");
  const [floatingHearts, setFloatingHearts] = useState<Array<{ id: number; left: number }>>([]);
  const [warmBanner, setWarmBanner] = useState("");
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
  const pollCountRef = useRef(0);
  const loadingOlderRef = useRef(false);
  const pendingScrollRestoreRef = useRef<{
    prevHeight: number;
    prevTop: number;
  } | null>(null);
  const errorStreakRef = useRef(0);
  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const isAtBottomRef = useRef(true);
  const noticeTimerRef = useRef<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const sparkleTapTimesRef = useRef<number[]>([]);
  const gestureArmedUntilRef = useRef<number>(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);
  const mediaUrlCacheRef = useRef<Map<string, string>>(new Map());
  const pendingUploadFilesRef = useRef<Map<string, File>>(new Map());
  const activeSendStartedAtRef = useRef<Map<string, number>>(new Map());
  const sendChainRef = useRef<Promise<void>>(Promise.resolve());
  const backoffAttemptRef = useRef(0);
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef(0);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const pickingMediaRef = useRef(false);
  const lastCallSignalAtRef = useRef(Date.now() - 10000);
  const seenCallOffersRef = useRef<Set<string>>(new Set());
  const wrongPinCountRef = useRef(0);
  const lastHeartPulseSeenRef = useRef(0);
  const warmBannerTimerRef = useRef<number | null>(null);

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

  const triggerHeartShower = useCallback((bannerText?: string) => {
    const base = Date.now();
    const burst = [0, 1, 2, 3].map((i) => ({
      id: base + i,
      left: 52 + ((i * 11) % 34),
    }));
    setFloatingHearts((prev) => [...prev.slice(-8), ...burst]);
    window.setTimeout(() => {
      const ids = new Set(burst.map((b) => b.id));
      setFloatingHearts((prev) => prev.filter((item) => !ids.has(item.id)));
    }, 1900);

    if (bannerText) {
      setWarmBanner(bannerText);
      if (warmBannerTimerRef.current) {
        window.clearTimeout(warmBannerTimerRef.current);
      }
      warmBannerTimerRef.current = window.setTimeout(() => {
        setWarmBanner("");
        warmBannerTimerRef.current = null;
      }, 4200);
    }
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
      persistMode: "none" | "debounced" | "immediate" = "debounced"
    ): Promise<ChatMessage[]> => {
      const next =
        typeof updater === "function" ? updater(messagesRef.current) : updater;
      messagesRef.current = next;
      setMessages(next);
      if (persistMode !== "none" && profileRef.current && secretRef.current) {
        if (persistMode === "immediate") {
          await saveMessages(
            profileRef.current.roomFingerprint,
            secretRef.current.code,
            next
          );
        } else {
          scheduleSaveMessages(
            profileRef.current.roomFingerprint,
            secretRef.current.code,
            next
          );
        }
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
    setShowScrollBottom(false);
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

  // Keep mobile chat height locked to visualViewport so keyboard never hides header or input
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const syncHeight = () => {
      setViewportHeight(Math.round(vv.height));
      setViewportOffsetTop(Math.max(0, Math.round(vv.offsetTop)));
    };
    syncHeight();
    vv.addEventListener("resize", syncHeight);
    vv.addEventListener("scroll", syncHeight);
    return () => {
      vv.removeEventListener("resize", syncHeight);
      vv.removeEventListener("scroll", syncHeight);
    };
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

    const cover = resolvePushCover(prefsRef.current);
    const title = cover.title;
    const options: NotificationOptions = {
      body: cover.body,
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

  const broadcastEncryptedRow = useCallback(
    async (row: EncryptedServerRow) => {
      const ch = realtimeChannelRef.current;
      if (!ch) return;
      try {
        await ch.send({
          type: "broadcast",
          event: "msg",
          payload: { row, sender: profileRef.current?.role },
        });
      } catch {
        // DB sync fallback handles delivery
      }
    },
    []
  );

  const retryFailedMessages = useCallback(async () => {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;

    const now = Date.now();
    const candidates = messagesRef.current.filter(
      (m) =>
        m.sender === activeProfile.role &&
        !retryingIdsRef.current.has(m.id) &&
        (m.status === "failed" ||
          (m.status === "sending" &&
            (!activeSendStartedAtRef.current.has(m.id) ||
              now - (activeSendStartedAtRef.current.get(m.id) ?? 0) > 18_000)))
    );

    for (const msg of candidates) {
      if (!secretRef.current || !profileRef.current) return;
      retryingIdsRef.current.add(msg.id);
      if (msg.status !== "sending") {
        void commitMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, status: "sending" } : m))
        );
      }

      try {
        let targetToSend = msg;
        if (msg.msgType === "image" && msg.media && !msg.media.iv) {
          const pendingFile = pendingUploadFilesRef.current.get(msg.id);
          if (!pendingFile) {
            throw new Error("Photo file unavailable");
          }
          const compressed = await compressImageForEncryption(pendingFile);
          const attachment = await uploadEncryptedImage(
            activeSecret.code,
            compressed.bytes,
            compressed.mime,
            compressed.width,
            compressed.height,
            Boolean(msg.media.viewOnce),
            msg.media.mediaId
          );
          targetToSend = { ...msg, media: attachment };
          pendingUploadFilesRef.current.delete(msg.id);
        }

        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname
        );
        void broadcastEncryptedRow(row);
        await sendEncryptedMessage(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname,
          row
        );
        activeSendStartedAtRef.current.delete(msg.id);
        void commitMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  media: targetToSend.media,
                  status:
                    m.status === "sent" || m.status === "sending"
                      ? "sent"
                      : m.status,
                }
              : m
          )
        );
        void broadcastEvent("sync", { ts: Date.now() });
      } catch {
        activeSendStartedAtRef.current.delete(msg.id);
        void commitMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, status: "failed" } : m))
        );
      } finally {
        retryingIdsRef.current.delete(msg.id);
      }
    }
  }, [broadcastEncryptedRow, broadcastEvent, commitMessages]);

  const refreshMessages = useCallback(async (manual = false) => {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile) return;

    if (refreshInFlightRef.current) {
      refreshQueuedRef.current = true;
      return;
    }

    refreshInFlightRef.current = true;
    const knownMap = new Map(messagesRef.current.map((m) => [m.id, m]));
    const currentPoll = pollCountRef.current++;
    const shouldFullSync =
      manual || knownMap.size === 0 || currentPoll % 6 === 0;

    let maxCreatedAt = 0;
    let minPendingAt = Infinity;
    for (const m of knownMap.values()) {
      if (m.createdAt > maxCreatedAt) maxCreatedAt = m.createdAt;
      if (
        (m.status === "sent" || m.status === "delivered") &&
        m.createdAt < minPendingAt
      ) {
        minPendingAt = m.createdAt;
      }
    }

    let afterMs = 0;
    if (!shouldFullSync) {
      const baseline = Number.isFinite(minPendingAt)
        ? Math.min(minPendingAt, maxCreatedAt)
        : maxCreatedAt;
      if (baseline > 45_000) {
        afterMs = baseline - 45_000;
      }
    }

    if (manual || knownMap.size === 0) {
      setSyncing(true);
    }

    try {
      const {
        messages: serverMsgs,
        reactions,
        edits,
        deletes,
        viewOnces,
        heartPulses,
        romanticMeta: serverRomanticMeta,
        ackedControlIds,
        partnerName: discoveredName,
      } = await fetchRoomMessages(
        activeSecret.code,
        activeProfile.role,
        afterMs,
        knownMap
      );

      // Abort if user locked or switched rooms while the network request was in flight
      if (
        !secretRef.current ||
        !profileRef.current ||
        profileRef.current.roomFingerprint !== activeProfile.roomFingerprint
      ) {
        return;
      }

      setOnline(true);
      errorStreakRef.current = 0;

      if (discoveredName) {
        setPartnerName(discoveredName);
        savePartnerName(activeProfile.roomFingerprint, discoveredName);
      }

      // Merge against the live messagesRef.current (not stale pre-fetch snapshot)
      // so messages sent or received via Realtime during the fetch are never dropped.
      const currentMap = new Map(messagesRef.current.map((m) => [m.id, m]));
      const deletedTargetSet = new Set(deletes.map((d) => d.targetId));
      const newlyArrivedPartner: ChatMessage[] = [];
      const toMarkDelivered: string[] = [];
      const toMarkRead: string[] = [];
      const readOwnIdsToPrune: string[] = [];

      const activelyViewingChat =
        screenRef.current === "chat" &&
        document.visibilityState === "visible" &&
        document.hasFocus();

      let changed = false;
      const now = Date.now();

      for (const [id, existing] of currentMap.entries()) {
        if (existing.expiresAt && existing.expiresAt <= now) {
          currentMap.delete(id);
          changed = true;
          if (existing.media?.mediaId) {
            mediaUrlCacheRef.current.delete(existing.media.mediaId);
            void removeEncryptedMediaLocal(existing.media.mediaId).catch(
              () => undefined
            );
          }
        }
      }

      for (const srv of serverMsgs) {
        if (deletedTargetSet.has(srv.id)) continue;
        if (srv.expiresAt && srv.expiresAt <= now) continue;
        const local = currentMap.get(srv.id);
        if (!local) {
          changed = true;
          if (srv.sender !== activeProfile.role) {
            newlyArrivedPartner.push(srv);
          }
          currentMap.set(srv.id, srv);
        } else {
          const nextStatus =
            local.status === "sending" ? local.status : srv.status;
          const nextEditedAt =
            srv.editedAt && (!local.editedAt || srv.editedAt > local.editedAt)
              ? srv.editedAt
              : local.editedAt;
          const nextText =
            srv.editedAt && (!local.editedAt || srv.editedAt > local.editedAt)
              ? srv.text
              : local.text;
          const reactionsChanged =
            JSON.stringify(local.reactions || {}) !==
            JSON.stringify(srv.reactions || {});
          if (
            local.status !== nextStatus ||
            reactionsChanged ||
            local.text !== nextText ||
            local.editedAt !== nextEditedAt
          ) {
            changed = true;
            currentMap.set(srv.id, {
              ...local,
              text: nextText,
              editedAt: nextEditedAt,
              status: nextStatus,
              reactions: srv.reactions ?? local.reactions,
            });
          }
          if (srv.sender === activeProfile.role && nextStatus === "read") {
            readOwnIdsToPrune.push(srv.id);
          }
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

      for (const rx of reactions) {
        const target = currentMap.get(rx.targetId);
        if (!target) continue;
        const nextReactions = { ...(target.reactions || {}) };
        if (rx.emoji) nextReactions[rx.sender] = rx.emoji;
        else delete nextReactions[rx.sender];
        const nextClean =
          Object.keys(nextReactions).length > 0 ? nextReactions : undefined;
        if (
          JSON.stringify(target.reactions || {}) !==
          JSON.stringify(nextClean || {})
        ) {
          changed = true;
          currentMap.set(rx.targetId, { ...target, reactions: nextClean });
        }
      }

      for (const ed of edits) {
        const target = currentMap.get(ed.targetId);
        if (!target || target.sender !== ed.sender) continue;
        if (!target.editedAt || ed.editedAt >= target.editedAt) {
          if (target.text !== ed.text || target.editedAt !== ed.editedAt) {
            changed = true;
            currentMap.set(ed.targetId, {
              ...target,
              text: ed.text,
              editedAt: ed.editedAt,
            });
          }
        }
      }

      for (const del of deletes) {
        const removed = currentMap.get(del.targetId);
        if (removed) {
          currentMap.delete(del.targetId);
          changed = true;
          if (removed.media?.mediaId) {
            void removeEncryptedMediaLocal(removed.media.mediaId).catch(
              () => undefined
            );
          }
        }
      }

      for (const vo of viewOnces) {
        const target = currentMap.get(vo.targetId);
        if (!target || target.viewedOnceAt) continue;
        changed = true;
        currentMap.set(vo.targetId, { ...target, viewedOnceAt: vo.viewedAt });
        if (target.media?.mediaId) {
          mediaUrlCacheRef.current.delete(target.media.mediaId);
          void removeEncryptedMediaLocal(target.media.mediaId).catch(
            () => undefined
          );
        }
      }

      if (
        serverRomanticMeta &&
        serverRomanticMeta.updatedAt > (romanticMeta.updatedAt || 0)
      ) {
        setRomanticMeta(serverRomanticMeta);
        saveRomanticMeta(activeProfile.roomFingerprint, serverRomanticMeta);
      }

      const incomingPulse = heartPulses
        .filter((p) => p.sender !== activeProfile.role)
        .sort((a, b) => b.sentAt - a.sentAt)[0];
      if (incomingPulse && incomingPulse.sentAt > lastHeartPulseSeenRef.current) {
        lastHeartPulseSeenRef.current = incomingPulse.sentAt;
        const label = discoveredName || partnerName || "Your person";
        triggerHeartShower(`${label} is thinking of you ✨`);
      }

      if (changed || toMarkRead.length > 0 || toMarkDelivered.length > 0) {
        const merged = Array.from(currentMap.values()).sort(
          (a, b) => a.createdAt - b.createdAt
        );
        await commitMessages(merged, "immediate");
      }

      if (toMarkDelivered.length > 0 || toMarkRead.length > 0) {
        void markMessagesStatus(
          activeSecret.code,
          activeProfile.role,
          toMarkDelivered,
          toMarkRead
        ).catch(() => undefined);
        void broadcastEvent("msg-ack", {
          deliveredIds: toMarkDelivered,
          readIds: toMarkRead,
        });
      }

      if (readOwnIdsToPrune.length > 0 || ackedControlIds.length > 0) {
        await pruneServerMessages(
          activeSecret.code,
          activeProfile.role,
          readOwnIdsToPrune,
          ackedControlIds
        );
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
    let reconnectTimer: number | null = null;

    const sb = getSupabaseBrowser();
    const connectRealtime = () => {
      if (!sb || cancelled) return;
      void roomRealtimeChannel(secret.code).then((channelName) => {
        if (cancelled) return;
        if (realtimeChannelRef.current) {
          void sb.removeChannel(realtimeChannelRef.current);
          realtimeChannelRef.current = null;
        }
        const ch = sb.channel(channelName, {
          config: { presence: { key: profile.role } },
        });
        realtimeChannelRef.current = ch;

        ch.on("presence", { event: "sync" }, () => {
          const state = ch.presenceState();
          const partnerRole = profile.role === "A" ? "B" : "A";
          setPartnerOnline(Boolean(state[partnerRole]?.length));
        });

        ch.on("broadcast", { event: "msg" }, async (msg) => {
          if (msg.payload?.sender === profile.role) return;
          try {
            let row = msg.payload?.row as EncryptedServerRow | undefined;
            if (!row && msg.payload?.cipher) {
              const payload = JSON.parse(
                await decryptMessage(secret.code, String(msg.payload.cipher))
              ) as { row?: EncryptedServerRow };
              row = payload.row;
            }
            if (!row) return;
            const decrypted = await decryptEncryptedRow(
              secret.code,
              row,
              profile.role
            );
            if (!decrypted) return;

            if (decrypted.partnerName) {
              setPartnerName(decrypted.partnerName);
              savePartnerName(profile.roomFingerprint, decrypted.partnerName);
            }

            const incoming = decrypted.message;
            if (incoming.expiresAt && incoming.expiresAt <= Date.now()) return;
            const already = messagesRef.current.some((m) => m.id === incoming.id);
            if (already) return;

            const activelyViewingChat =
              screenRef.current === "chat" &&
              document.visibilityState === "visible" &&
              document.hasFocus();
            const nextStatus = activelyViewingChat ? "read" : "delivered";
            const finalMsg: ChatMessage = { ...incoming, status: nextStatus };

            // Acknowledge immediately over Realtime before writing IndexedDB!
            void broadcastEvent("msg-ack", {
              deliveredIds: activelyViewingChat ? [] : [incoming.id],
              readIds: activelyViewingChat ? [incoming.id] : [],
            });
            void markMessagesStatus(
              secret.code,
              profile.role,
              activelyViewingChat ? [] : [incoming.id],
              activelyViewingChat ? [incoming.id] : [],
              true
            ).catch(() => undefined);

            setPartnerTyping(false);
            await commitMessages(
              (prev) =>
                prev.some((m) => m.id === finalMsg.id)
                  ? prev
                  : [...prev, finalMsg].sort((a, b) => a.createdAt - b.createdAt),
              "immediate"
            );

            if (
              incoming.msgType !== "call" &&
              !notifiedIdsRef.current.has(incoming.id)
            ) {
              notifiedIdsRef.current.add(incoming.id);
              saveNotifiedIds(profile.roomFingerprint, notifiedIdsRef.current);
              if (!activelyViewingChat) {
                setUnreadCount((c) => c + 1);
                void triggerPrivacyNotification();
              } else if (!isAtBottomRef.current) {
                setUnreadCount((c) => c + 1);
              } else {
                window.requestAnimationFrame(() => scrollToBottom(true));
              }
            }
          } catch {
            void refreshMessages();
          }
        });

        ch.on("broadcast", { event: "msg-ack" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const payload = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as { deliveredIds?: string[]; readIds?: string[] };
            const deliveredSet = new Set(payload.deliveredIds || []);
            const readSet = new Set(payload.readIds || []);
            if (deliveredSet.size === 0 && readSet.size === 0) return;

            let updated = false;
            await commitMessages(
              (prev) =>
                prev.map((m) => {
                  if (m.sender !== profile.role) return m;
                  if (readSet.has(m.id) && m.status !== "read") {
                    updated = true;
                    return { ...m, status: "read" };
                  }
                  if (deliveredSet.has(m.id) && m.status === "sent") {
                    updated = true;
                    return { ...m, status: "delivered" };
                  }
                  return m;
                }),
              "immediate"
            );
            if (!updated) return;
            if (readSet.size > 0) {
              const idsToPrune = Array.from(readSet);
              window.setTimeout(() => {
                if (secretRef.current && profileRef.current) {
                  void pruneServerMessages(
                    secretRef.current.code,
                    profileRef.current.role,
                    idsToPrune,
                    []
                  );
                }
              }, 900);
            }
          } catch {
            // Ignore malformed ack
          }
        });

        ch.on("broadcast", { event: "msg-edit" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const payload = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as { id?: string; text?: string; editedAt?: number };
            if (!payload.id || typeof payload.text !== "string") return;
            const nextText = payload.text;
            const nextEditedAt = Number(payload.editedAt) || Date.now();
            await commitMessages(
              (prev) =>
                prev.map((m) =>
                  m.id === payload.id
                    ? { ...m, text: nextText, editedAt: nextEditedAt }
                    : m
                ),
              "immediate"
            );
          } catch {
            // Ignore malformed edit broadcast
          }
        });

        ch.on("broadcast", { event: "msg-react" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const payload = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as {
              targetId?: string;
              sender?: "A" | "B";
              emoji?: string;
            };
            if (!payload.targetId || !payload.sender) return;
            const reactSender = payload.sender;
            const nextEmoji = typeof payload.emoji === "string" ? payload.emoji : "";

            await commitMessages(
              (prev) =>
                prev.map((m) => {
                  if (m.id !== payload.targetId) return m;
                  const nextReactions = { ...(m.reactions || {}) };
                  if (nextEmoji) nextReactions[reactSender] = nextEmoji;
                  else delete nextReactions[reactSender];
                  return {
                    ...m,
                    reactions:
                      Object.keys(nextReactions).length > 0
                        ? nextReactions
                        : undefined,
                  };
                }),
              "immediate"
            );
          } catch {
            // Ignore malformed reaction broadcast
          }
        });

        ch.on("broadcast", { event: "msg-delete" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const payload = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as { id?: string };
            if (!payload.id) return;
            await commitMessages(
              (prev) => prev.filter((m) => m.id !== payload.id),
              "immediate"
            );
            const removedTarget = messagesRef.current.find(
              (m) => m.id === payload.id
            );
            if (removedTarget?.media?.mediaId) {
              void removeEncryptedMediaLocal(removedTarget.media.mediaId).catch(
                () => undefined
              );
            }
          } catch {
            // Ignore malformed delete broadcast
          }
        });

        ch.on("broadcast", { event: "msg-view-once" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const payload = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as { targetId?: string; viewedAt?: number };
            if (!payload.targetId) return;
            const viewedAt = Number(payload.viewedAt) || Date.now();
            await commitMessages(
              (prev) =>
                prev.map((m) =>
                  m.id === payload.targetId && !m.viewedOnceAt
                    ? { ...m, viewedOnceAt: viewedAt }
                    : m
                ),
              "immediate"
            );
          } catch {
            // Ignore malformed view-once broadcast
          }
        });

        ch.on("broadcast", { event: "sync" }, () => {
          void refreshMessages();
        });

        ch.on("broadcast", { event: "heart-pulse" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const payload = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as { sentAt?: number };
            const sentAt = Number(payload.sentAt) || Date.now();
            if (sentAt <= lastHeartPulseSeenRef.current) return;
            lastHeartPulseSeenRef.current = sentAt;
            triggerHeartShower(`${partnerName || "Your person"} is thinking of you ✨`);
          } catch {
            // Ignore malformed pulse
          }
        });

        ch.on("broadcast", { event: "couple-meta" }, async (msg) => {
          if (msg.payload?.sender === profile.role || !msg.payload?.cipher) return;
          try {
            const nextMeta = JSON.parse(
              await decryptMessage(secret.code, String(msg.payload.cipher))
            ) as RomanticMeta;
            if (!nextMeta || typeof nextMeta.updatedAt !== "number") return;
            setRomanticMeta((prev) => {
              if (nextMeta.updatedAt <= (prev.updatedAt || 0)) return prev;
              saveRomanticMeta(profile.roomFingerprint, nextMeta);
              return nextMeta;
            });
          } catch {
            // Ignore malformed couple meta
          }
        });

        ch.on("broadcast", { event: "status" }, () => {
          void refreshMessages();
        });

        ch.on("broadcast", { event: "typing" }, async (msg) => {
          if (msg.payload?.sender === profile.role) return;
          setPartnerTyping(true);
          if (screenRef.current === "chat" && isAtBottomRef.current) {
            window.requestAnimationFrame(() => scrollToBottom(true));
          }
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
          if (cancelled) return;
          if (status === "SUBSCRIBED") {
            void ch.track({ role: profile.role, at: Date.now() });
            void refreshMessages();
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            if (realtimeChannelRef.current === ch) {
              realtimeChannelRef.current = null;
            }
            void sb.removeChannel(ch);
            if (reconnectTimer === null && !cancelled) {
              reconnectTimer = window.setTimeout(() => {
                reconnectTimer = null;
                connectRealtime();
                void refreshMessages();
              }, 2500);
            }
          }
        });
      });
    };

    if (sb) {
      connectRealtime();
    }

    const scheduleMessagePoll = () => {
      if (cancelled) return;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      const visible = document.visibilityState === "visible";
      const hasRealtime = Boolean(sb);
      const base = visible ? (hasRealtime ? 8000 : 2500) : 14000;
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
      window.setTimeout(() => {
        pickingMediaRef.current = false;
      }, 500);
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
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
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

  // Automatic exponential backoff retry while open whenever messages are failed or stale in sending
  useEffect(() => {
    if (!secret || !profile) {
      backoffAttemptRef.current = 0;
      return;
    }
    const now = Date.now();
    const hasPendingRetry = messages.some(
      (m) =>
        m.sender === profile.role &&
        (m.status === "failed" ||
          (m.status === "sending" &&
            (!activeSendStartedAtRef.current.has(m.id) ||
              now - (activeSendStartedAtRef.current.get(m.id) ?? 0) > 18_000)))
    );

    if (!hasPendingRetry) {
      backoffAttemptRef.current = 0;
      return;
    }

    const delays = [5000, 15000, 30000, 60000];
    const delayMs = delays[Math.min(backoffAttemptRef.current, delays.length - 1)];
    const timer = window.setTimeout(() => {
      backoffAttemptRef.current += 1;
      void retryFailedMessages();
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [messages, online, profile, retryFailedMessages, secret]);

  // Periodic local expiry cleanup for disappearing messages
  useEffect(() => {
    if (!secret || !profile) return;
    const sweepExpired = () => {
      const now = Date.now();
      const hasExpired = messagesRef.current.some(
        (m) => typeof m.expiresAt === "number" && m.expiresAt <= now
      );
      if (!hasExpired) return;
      void commitMessages((prev) => {
        const ts = Date.now();
        return prev.filter((m) => {
          if (typeof m.expiresAt === "number" && m.expiresAt <= ts) {
            if (m.media?.mediaId) {
              mediaUrlCacheRef.current.delete(m.media.mediaId);
              void removeEncryptedMediaLocal(m.media.mediaId).catch(
                () => undefined
              );
            }
            return false;
          }
          return true;
        });
      }, "immediate");
    };

    const timer = window.setInterval(sweepExpired, 30_000);
    return () => window.clearInterval(timer);
  }, [commitMessages, profile, secret]);

  const lockSpace = useCallback(async () => {
    if (profileRef.current) {
      await flushScheduledSaves(profileRef.current.roomFingerprint).catch(
        () => undefined
      );
    }
    clearCryptoCache();
    revokeAllMediaUrls();
    secretRef.current = null;
    profileRef.current = null;
    messagesRef.current = [];
    notifiedIdsRef.current = new Set();
    retryingIdsRef.current = new Set();
    pendingUploadFilesRef.current.clear();
    activeSendStartedAtRef.current.clear();
    setSecret(null);
    setProfile(null);
    setMessages([]);
    setVisibleCount(MESSAGE_PAGE_SIZE);
    setUnreadCount(0);
    setReplyingTo(null);
    setEditingMessage(null);
    setSettingsTab("info");
    setHighlightedMessageId(null);
    setPreviewImage(null);
    setViewOncePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setActiveCall(null);
    setCallSignals([]);
    setShowCode(false);
    setUnlockPin("");
    setScreen("home");
    setError("");
  }, [revokeAllMediaUrls]);

  // Strict privacy auto-lock on background (paused only during active calls or file picker)
  useEffect(() => {
    const flushNow = () => {
      if (profileRef.current) {
        void flushScheduledSaves(profileRef.current.roomFingerprint).catch(
          () => undefined
        );
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushNow();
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
        window.setTimeout(() => {
          pickingMediaRef.current = false;
        }, 500);
        if (secretRef.current && screenRef.current === "chat") {
          void refreshMessages();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flushNow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flushNow);
    };
  }, [lockSpace, refreshMessages]);

  useEffect(() => {
    if (screen === "chat") {
      setVisibleCount(MESSAGE_PAGE_SIZE);
      window.requestAnimationFrame(() => scrollToBottom(false));
      if (secretRef.current) {
        void refreshMessages();
      }
    }
  }, [screen, scrollToBottom, refreshMessages]);

  const openUnlockedSession = useCallback(async (rawSecretJson: string) => {
    const data = JSON.parse(rawSecretJson) as SecretData;
    warmRoomCrypto(data.code);
    const fp = await roomFingerprint(data.code);
    const nextProfile: LocalProfile = {
      role: data.role,
      nickname: data.nickname,
      roomFingerprint: fp,
    };
    await saveProfile(nextProfile);
    const history = await loadMessages(fp, data.code);

    notifiedIdsRef.current = loadNotifiedIds(fp);
    let addedOld = false;
    for (const m of history) {
      if (m.sender !== nextProfile.role && !notifiedIdsRef.current.has(m.id)) {
        notifiedIdsRef.current.add(m.id);
        addedOld = true;
      }
    }
    if (addedOld) saveNotifiedIds(fp, notifiedIdsRef.current);

    // Load history into refs/state BEFORE setting secret & profile so the sync
    // useEffect never starts refreshMessages with an empty messagesRef.
    secretRef.current = data;
    profileRef.current = nextProfile;
    messagesRef.current = history;
    const loadedPrefs = loadRoomPrefs(fp);
    const loadedRomantic = loadRomanticMeta(fp);
    const cover = resolvePushCover(loadedPrefs);
    void savePushCoverLocal(cover.title, cover.body);
    setPartnerName(loadPartnerName(fp));
    setPrefs(loadedPrefs);
    setRomanticMeta(loadedRomantic);
    setDateSinceDraft(loadedRomantic.togetherSince || "");
    setMilestoneTitleDraft(loadedRomantic.milestoneTitle || "");
    setMilestoneDateDraft(loadedRomantic.milestoneDate || "");
    setPinnedNoteDraft(loadedRomantic.pinnedNote || "");
    setMessages(history);
    setVisibleCount(MESSAGE_PAGE_SIZE);
    setUnreadCount(0);
    setUnlockPin("");
    setSecret(data);
    setProfile(nextProfile);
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
      warmRoomCrypto(code);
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
      warmRoomCrypto(code);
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
      const existing = await loadMessages(fp, code);
      secretRef.current = data;
      profileRef.current = p;
      messagesRef.current = existing;
      notifiedIdsRef.current = loadNotifiedIds(fp);
      setPrefs(loadRoomPrefs(fp));
      await saveProfile(p);
      setMessages(existing);
      setSecret(data);
      setProfile(p);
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

  const sendTextMessage = useCallback(
    async (text: string) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile || !text.trim() || busy) return;

      const id = crypto.randomUUID();
      const createdAt = Date.now();
      const disappearSec = prefsRef.current.disappearAfterSec || 0;
      const message: ChatMessage = {
        id,
        text: text.trim(),
        sender: activeProfile.role,
        msgType: "text",
        createdAt,
        expiresAt: disappearSec > 0 ? createdAt + disappearSec * 1000 : undefined,
        status: "sending",
        replyTo: replyingTo || undefined,
      };

      setReplyingTo(null);
      activeSendStartedAtRef.current.set(id, createdAt);
      void commitMessages((prev) => [...prev, message], "immediate");
      window.requestAnimationFrame(() => scrollToBottom(true));

      const task = sendChainRef.current
        .catch(() => undefined)
        .then(async () => {
          try {
            const row = await buildEncryptedMessageRow(
              activeSecret.code,
              message,
              activeProfile.nickname
            );
            // Fire Realtime WebSocket packet and durable DB write simultaneously
            void broadcastEncryptedRow(row);
            await sendEncryptedMessage(
              activeSecret.code,
              message,
              activeProfile.nickname,
              row
            );
            activeSendStartedAtRef.current.delete(id);
            setOnline(true);
            void commitMessages(
              (prev) =>
                prev.map((m) =>
                  m.id === id
                    ? { ...m, status: m.status === "sending" ? "sent" : m.status }
                    : m
                ),
              "immediate"
            );
          } catch (err) {
            activeSendStartedAtRef.current.delete(id);
            setOnline(false);
            void commitMessages(
              (prev) =>
                prev.map((m) => (m.id === id ? { ...m, status: "failed" } : m)),
              "immediate"
            );
            showTempNotice(
              err instanceof Error ? err.message : "Not sent yet — tap retry.",
              3500
            );
          }
        });

      sendChainRef.current = task;
      await task;
    },
    [broadcastEncryptedRow, busy, commitMessages, replyingTo, scrollToBottom, showTempNotice]
  );

  const handleImagePicked = useCallback(
    async (file: File, caption: string, viewOnce = false) => {
      pickingMediaRef.current = false;
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!file || !activeSecret || !activeProfile) return;

      const id = crypto.randomUUID();
      const mediaId = crypto.randomUUID();
      const instantUrl = URL.createObjectURL(file);
      if (!viewOnce) {
        cacheMediaUrl(mediaId, instantUrl);
      }
      pendingUploadFilesRef.current.set(id, file);

      const createdAt = Date.now();
      const disappearSec = prefsRef.current.disappearAfterSec || 0;
      const initialMessage: ChatMessage = {
        id,
        text: caption,
        sender: activeProfile.role,
        msgType: "image",
        createdAt,
        expiresAt: disappearSec > 0 ? createdAt + disappearSec * 1000 : undefined,
        status: "sending",
        replyTo: replyingTo || undefined,
        media: {
          mediaId,
          iv: "",
          mime: file.type || "image/jpeg",
          viewOnce: viewOnce || undefined,
        },
      };
      setReplyingTo(null);

      // Show instant preview in chat immediately without blocking the composer!
      await commitMessages((prev) => [...prev, initialMessage], "immediate");
      window.requestAnimationFrame(() => scrollToBottom(true));

      try {
        const compressed = await compressImageForEncryption(file);
        const attachment = await uploadEncryptedImage(
          activeSecret.code,
          compressed.bytes,
          compressed.mime,
          compressed.width,
          compressed.height,
          viewOnce,
          mediaId
        );

        const readyMessage: ChatMessage = {
          ...initialMessage,
          media: attachment,
        };
        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          readyMessage,
          activeProfile.nickname
        );
        void broadcastEncryptedRow(row);
        await sendEncryptedMessage(
          activeSecret.code,
          readyMessage,
          activeProfile.nickname,
          row
        );
        pendingUploadFilesRef.current.delete(id);
        if (viewOnce) {
          URL.revokeObjectURL(instantUrl);
        }
        setOnline(true);
        await commitMessages(
          (prev) =>
            prev.map((m) =>
              m.id === id
                ? {
                    ...m,
                    media: attachment,
                    status: m.status === "sending" ? "sent" : m.status,
                  }
                : m
            ),
          "immediate"
        );
      } catch (err) {
        setOnline(false);
        await commitMessages(
          (prev) =>
            prev.map((m) => (m.id === id ? { ...m, status: "failed" } : m)),
          "immediate"
        );
        showTempNotice(
          err instanceof Error
            ? `${err.message} — tap retry.`
            : "Could not send photo — tap retry.",
          3500
        );
      }
    },
    [
      broadcastEncryptedRow,
      cacheMediaUrl,
      commitMessages,
      replyingTo,
      scrollToBottom,
      showTempNotice,
    ]
  );

  const handleAudioRecorded = useCallback(
    async (bytes: Uint8Array, mime: string, durationSec: number) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;

      setUploadingMedia(true);
      try {
        const attachment = await uploadEncryptedAudio(
          activeSecret.code,
          bytes,
          mime,
          durationSec
        );
        const id = crypto.randomUUID();
        const createdAt = Date.now();
        const disappearSec = prefsRef.current.disappearAfterSec || 0;
        const message: ChatMessage = {
          id,
          text: "",
          sender: activeProfile.role,
          msgType: "audio",
          createdAt,
          expiresAt: disappearSec > 0 ? createdAt + disappearSec * 1000 : undefined,
          status: "sending",
          replyTo: replyingTo || undefined,
          media: attachment,
        };
        setReplyingTo(null);

        await commitMessages((prev) => [...prev, message], "immediate");
        window.requestAnimationFrame(() => scrollToBottom(true));

        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          message,
          activeProfile.nickname
        );
        void broadcastEncryptedRow(row);
        await sendEncryptedMessage(
          activeSecret.code,
          message,
          activeProfile.nickname,
          row
        );
        setOnline(true);
        await commitMessages(
          (prev) =>
            prev.map((m) =>
              m.id === id
                ? { ...m, status: m.status === "sending" ? "sent" : m.status }
                : m
            ),
          "immediate"
        );
      } catch (err) {
        showTempNotice(
          err instanceof Error ? err.message : "Could not send voice note.",
          3500
        );
      } finally {
        setUploadingMedia(false);
      }
    },
    [broadcastEncryptedRow, commitMessages, replyingTo, scrollToBottom, showTempNotice]
  );

  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;

      const target = messagesRef.current.find((m) => m.id === messageId);
      if (!target) return;
      const currentMine = target.reactions?.[activeProfile.role] || "";
      const nextEmoji = currentMine === emoji ? "" : emoji;

      await commitMessages(
        (prev) =>
          prev.map((m) => {
            if (m.id !== messageId) return m;
            const nextReactions = { ...(m.reactions || {}) };
            if (nextEmoji) nextReactions[activeProfile.role] = nextEmoji;
            else delete nextReactions[activeProfile.role];
            return {
              ...m,
              reactions:
                Object.keys(nextReactions).length > 0 ? nextReactions : undefined,
            };
          }),
        "immediate"
      );

      void broadcastEvent("msg-react", {
        targetId: messageId,
        sender: activeProfile.role,
        emoji: nextEmoji,
      });
      void sendReaction(
        activeSecret.code,
        messageId,
        activeProfile.role,
        nextEmoji
      ).catch(() => undefined);
    },
    [broadcastEvent, commitMessages]
  );

  const toggleStarMessage = useCallback(
    async (message: ChatMessage) => {
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === message.id ? { ...m, starred: !m.starred } : m
          ),
        "immediate"
      );
      showTempNotice(
        message.starred ? "Removed from Saved" : "Saved to your favorites ★",
        1800
      );
    },
    [commitMessages, showTempNotice]
  );

  const sendThinkingOfYou = useCallback(async () => {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile) return;
    const sentAt = Date.now();
    triggerHeartShower();
    showTempNotice("Sent a warm thought ♥", 2000);
    void broadcastEvent("heart-pulse", { sentAt });
    void sendHeartPulse(activeSecret.code, activeProfile.role, sentAt).catch(
      () => undefined
    );
  }, [broadcastEvent, showTempNotice, triggerHeartShower]);

  const saveSharedDates = useCallback(async () => {
    const activeSecret = secretRef.current;
    const activeProfile = profileRef.current;
    if (!activeSecret || !activeProfile) return;

    const nextMeta: RomanticMeta = {
      togetherSince: dateSinceDraft.trim(),
      milestoneTitle: milestoneTitleDraft.trim().slice(0, 48),
      milestoneDate: milestoneDateDraft.trim(),
      pinnedNote: pinnedNoteDraft.trim().slice(0, 140),
      updatedAt: Date.now(),
    };
    setRomanticMeta(nextMeta);
    saveRomanticMeta(activeProfile.roomFingerprint, nextMeta);
    setEditingDates(false);

    void broadcastEvent("couple-meta", nextMeta as unknown as Record<string, unknown>);
    try {
      await sendRomanticMeta(activeSecret.code, activeProfile.role, nextMeta);
      showTempNotice("Updated & shared ♥", 2000);
    } catch {
      showTempNotice("Saved locally; will sync when online.", 2500);
    }
  }, [
    broadcastEvent,
    dateSinceDraft,
    milestoneDateDraft,
    milestoneTitleDraft,
    pinnedNoteDraft,
    showTempNotice,
  ]);

  const unsendMessage = useCallback(
    async (message: ChatMessage) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;

      await commitMessages(
        (prev) => prev.filter((m) => m.id !== message.id),
        "immediate"
      );
      if (message.media?.mediaId) {
        void removeEncryptedMediaLocal(message.media.mediaId).catch(
          () => undefined
        );
      }
      void broadcastEvent("msg-delete", { id: message.id });

      try {
        await deleteMessageOnServer(
          activeSecret.code,
          message.id,
          message.media?.mediaId
        );
        void sendDeleteEvent(
          activeSecret.code,
          message.id,
          activeProfile.role
        ).catch(() => undefined);
      } catch {
        showTempNotice("Removed locally; server sync will retry.");
      }
    },
    [broadcastEvent, commitMessages, showTempNotice]
  );

  const editMessage = useCallback(
    async (message: ChatMessage, nextText: string) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;
      const trimmed = nextText.trim();
      if (message.msgType === "text" && !trimmed) return;
      const editedAt = Date.now();
      setEditingMessage(null);

      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === message.id
              ? { ...m, text: trimmed, editedAt }
              : m
          ),
        "immediate"
      );

      void broadcastEvent("msg-edit", {
        id: message.id,
        text: trimmed,
        editedAt,
      });
      try {
        await sendEditEvent(
          activeSecret.code,
          message.id,
          activeProfile.role,
          trimmed,
          editedAt
        );
      } catch {
        showTempNotice("Edited locally; partner sync will retry.");
      }
    },
    [broadcastEvent, commitMessages, showTempNotice]
  );

  const handleStartEdit = useCallback((message: ChatMessage) => {
    setReplyingTo(null);
    setEditingMessage(message);
  }, []);

  const handleStartReply = useCallback((ref: ReplyRef) => {
    setEditingMessage(null);
    setReplyingTo(ref);
  }, []);

  const openViewOncePhoto = useCallback(
    async (message: ChatMessage) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (
        !activeSecret ||
        !activeProfile ||
        !message.media ||
        !message.media.viewOnce ||
        message.viewedOnceAt
      ) {
        return;
      }

      try {
        const url = await downloadViewOnceImageUrl(
          activeSecret.code,
          message.media
        );
        const viewedAt = Date.now();
        setViewOncePreview({
          messageId: message.id,
          url,
          caption: message.text,
        });

        await commitMessages(
          (prev) =>
            prev.map((m) =>
              m.id === message.id ? { ...m, viewedOnceAt: viewedAt } : m
            ),
          "immediate"
        );
        mediaUrlCacheRef.current.delete(message.media.mediaId);
        void removeEncryptedMediaLocal(message.media.mediaId).catch(
          () => undefined
        );
        void broadcastEvent("msg-view-once", {
          targetId: message.id,
          viewedAt,
        });
        void sendViewOnceOpenedEvent(
          activeSecret.code,
          message.id,
          activeProfile.role,
          viewedAt
        ).catch(() => undefined);
      } catch (err) {
        showTempNotice(
          err instanceof Error ? err.message : "Could not open view-once photo.",
          2600
        );
      }
    },
    [broadcastEvent, commitMessages, showTempNotice]
  );

  const closeViewOncePreview = useCallback(() => {
    setViewOncePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handlePreviewImage = useCallback(
    (url: string, attachment?: MediaAttachment) => {
      setPreviewImage({ url, mime: attachment?.mime });
    },
    []
  );

  const saveImageUrlToPhone = useCallback(
    async (url: string, mime = "image/jpeg") => {
      const ext = mime.includes("png")
        ? "png"
        : mime.includes("webp")
        ? "webp"
        : "jpg";
      const filename = `little-space-${Date.now()}.${ext}`;
      try {
        const res = await fetch(url);
        const blob = await res.blob();
        const file = new File([blob], filename, { type: blob.type || mime });
        if (
          platformInfo.isIos &&
          typeof navigator !== "undefined" &&
          navigator.canShare?.({ files: [file] })
        ) {
          await navigator.share({ files: [file] });
          showTempNotice("Choose Save Image to save to Photos", 2500);
          return;
        }
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = objectUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        showTempNotice("Photo saved to your device", 2200);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        showTempNotice("Could not save photo", 2500);
      }
    },
    [platformInfo.isIos, showTempNotice]
  );

  const handleSaveBubbleImage = useCallback(
    async (message: ChatMessage, cachedUrl?: string) => {
      const activeSecret = secretRef.current;
      if (!activeSecret || !message.media) return;
      try {
        const url =
          cachedUrl ||
          (await downloadEncryptedImage(
            activeSecret.code,
            message.media,
            message.sender !== profileRef.current?.role
          ));
        if (!cachedUrl) {
          cacheMediaUrl(message.media.mediaId, url);
        }
        await saveImageUrlToPhone(url, message.media.mime);
      } catch {
        showTempNotice("Could not load photo to save", 2500);
      }
    },
    [cacheMediaUrl, saveImageUrlToPhone, showTempNotice]
  );

  const retryMessage = useCallback(
    async (message: ChatMessage) => {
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
        "debounced"
      );

      try {
        let targetToSend = message;
        if (
          message.msgType === "image" &&
          message.media &&
          !message.media.iv
        ) {
          const pendingFile = pendingUploadFilesRef.current.get(message.id);
          if (!pendingFile) {
            throw new Error("Original photo file unavailable");
          }
          const compressed = await compressImageForEncryption(pendingFile);
          const attachment = await uploadEncryptedImage(
            activeSecret.code,
            compressed.bytes,
            compressed.mime,
            compressed.width,
            compressed.height,
            Boolean(message.media.viewOnce),
            message.media.mediaId
          );
          targetToSend = { ...message, media: attachment };
          pendingUploadFilesRef.current.delete(message.id);
        }

        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname
        );
        void broadcastEncryptedRow(row);
        await sendEncryptedMessage(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname,
          row
        );
        setOnline(true);
        await commitMessages(
          (prev) =>
            prev.map((m) =>
              m.id === message.id
                ? {
                    ...m,
                    media: targetToSend.media,
                    status: m.status === "sending" ? "sent" : m.status,
                  }
                : m
            ),
          "immediate"
        );
      } catch {
        setOnline(false);
        await commitMessages(
          (prev) =>
            prev.map((m) =>
              m.id === message.id ? { ...m, status: "failed" } : m
            ),
          "immediate"
        );
        showTempNotice("Still waiting for a connection.", 2600);
      } finally {
        retryingIdsRef.current.delete(message.id);
      }
    },
    [broadcastEncryptedRow, commitMessages, showTempNotice]
  );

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
      await commitMessages((prev) => [...prev, logMsg], "debounced");
      try {
        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          logMsg,
          activeProfile.nickname
        );
        void broadcastEncryptedRow(row);
        await sendEncryptedMessage(
          activeSecret.code,
          logMsg,
          activeProfile.nickname,
          row
        );
        await commitMessages(
          (prev) =>
            prev.map((m) =>
              m.id === logMsg.id ? { ...m, status: "sent" } : m
            ),
          "debounced"
        );
      } catch {
        // Ignore call log upload failure
      }
    }
  }

  const sendTypingSignal = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSentRef.current > 1800) {
      lastTypingSentRef.current = now;
      void broadcastEvent("typing", { ts: now });
    }
  }, [broadcastEvent]);

  const handleMediaPickerOpen = useCallback(() => {
    pickingMediaRef.current = true;
  }, []);

  const handleMediaPickerClose = useCallback(() => {
    pickingMediaRef.current = false;
  }, []);

  const jumpToMessage = useCallback((messageId: string) => {
    const list = messagesRef.current;
    const idx = list.findIndex((m) => m.id === messageId);
    if (idx === -1) return;
    const needed = list.length - idx + 5;
    setScreen("chat");
    setVisibleCount((prev) => Math.max(prev, needed));
    setHighlightedMessageId(messageId);
    window.setTimeout(() => {
      const el = chatScrollRef.current?.querySelector(
        `[data-message-id="${messageId}"]`
      );
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 90);
    window.setTimeout(() => {
      setHighlightedMessageId((cur) => (cur === messageId ? null : cur));
    }, 2000);
  }, []);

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

  function selectChatTheme(themeId: string) {
    if (!profile) return;
    const nextPrefs = { ...prefs, chatTheme: themeId };
    setPrefs(nextPrefs);
    saveRoomPrefs(profile.roomFingerprint, nextPrefs);
  }

  function selectChatWallpaper(wallpaper: "as-doodle" | "none") {
    if (!profile) return;
    const nextPrefs = { ...prefs, chatWallpaper: wallpaper };
    setPrefs(nextPrefs);
    saveRoomPrefs(profile.roomFingerprint, nextPrefs);
  }

  function selectDisappearTimer(seconds: number) {
    if (!profile) return;
    const nextPrefs = { ...prefs, disappearAfterSec: seconds };
    setPrefs(nextPrefs);
    saveRoomPrefs(profile.roomFingerprint, nextPrefs);
  }

  function updatePushDisguise(partial: Partial<RoomPrefs>) {
    if (!profile) return;
    const nextPrefs = { ...prefs, ...partial };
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

  const visibleMessages = useMemo(
    () =>
      messages.length > visibleCount
        ? messages.slice(messages.length - visibleCount)
        : messages,
    [messages, visibleCount]
  );
  const hasOlderMessages = messages.length > visibleMessages.length;

  const loadOlderMessages = useCallback(() => {
    const el = chatScrollRef.current;
    if (!el || loadingOlderRef.current) return;
    if (messagesRef.current.length <= visibleCount) return;
    loadingOlderRef.current = true;
    pendingScrollRestoreRef.current = {
      prevHeight: el.scrollHeight,
      prevTop: el.scrollTop,
    };
    setVisibleCount((c) => c + MESSAGE_PAGE_SIZE);
  }, [visibleCount]);

  useLayoutEffect(() => {
    const snap = pendingScrollRestoreRef.current;
    const el = chatScrollRef.current;
    if (!snap || !el) return;
    pendingScrollRestoreRef.current = null;
    const delta = el.scrollHeight - snap.prevHeight;
    if (delta > 0) {
      el.scrollTop = snap.prevTop + delta;
    }
    window.requestAnimationFrame(() => {
      loadingOlderRef.current = false;
    });
  }, [visibleMessages.length]);

  function handleChatScroll() {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom < 48;
    isAtBottomRef.current = atBottom;
    if (distanceFromBottom > 180) {
      setShowScrollBottom(true);
    } else if (distanceFromBottom < 80) {
      setShowScrollBottom(false);
    }
    if (atBottom && unreadCount > 0) {
      setUnreadCount(0);
    }
    if (el.scrollTop < 100 && hasOlderMessages && !loadingOlderRef.current) {
      loadOlderMessages();
    }
  }

  const sharedPhotosCount = useMemo(
    () =>
      messages.filter(
        (m) => m.msgType === "image" && Boolean(m.media) && !m.media?.viewOnce
      ).length,
    [messages]
  );

  const chatTheme = useMemo(
    () => getChatTheme(prefs.chatTheme),
    [prefs.chatTheme]
  );
  const useCustomChatTheme = screen === "chat" || screen === "settings";
  const shell = useCustomChatTheme
    ? `${dark ? chatTheme.darkBg : chatTheme.lightBg} ${
        dark ? "text-[#eee9df]" : "text-[#292821]"
      }`
    : dark
    ? "bg-[#20211f] text-[#eee9df]"
    : "bg-[#f5f2ec] text-[#292821]";
  const panel = useCustomChatTheme
    ? dark
      ? chatTheme.panelDark
      : chatTheme.panelLight
    : dark
    ? "bg-[#2b2c29] border-[#41413c]"
    : "bg-[#fffdf8] border-[#e9e2d7]";
  const muted = dark ? "text-[#aaa79e]" : "text-[#898477]";
  const field = dark
    ? "bg-[#353631] border-[#4a4b44] text-white placeholder:text-[#99968c]"
    : "bg-[#f7f4ee] border-[#e8e1d6] text-[#292821] placeholder:text-[#a19a8d]";

  const partnerDisplay = partnerName || "Our little space";
  const isFixedViewport = screen === "chat" || screen === "fake-ai";
  const daysTogether = useMemo(
    () => getDaysTogether(romanticMeta.togetherSince),
    [romanticMeta.togetherSince]
  );
  const milestoneCountdown = useMemo(
    () => formatMilestoneCountdown(romanticMeta.milestoneDate),
    [romanticMeta.milestoneDate]
  );

  return (
    <main
      style={
        isFixedViewport && viewportHeight
          ? { height: `${viewportHeight}px`, top: `${viewportOffsetTop}px` }
          : undefined
      }
      className={`${
        isFixedViewport
          ? "fixed inset-x-0 top-0 flex h-[100dvh] flex-col overflow-hidden overscroll-none"
          : "min-h-[100dvh]"
      } ${shell} transition-colors`}
    >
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

      {viewOncePreview && (
        <div
          onClick={closeViewOncePreview}
          role="dialog"
          aria-modal="true"
          aria-label="View-once photo"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-black/95 p-4 text-white"
        >
          <div className="mx-auto flex w-full max-w-[540px] items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              <EyeOff size={13} /> View once
            </span>
            <button
              type="button"
              onClick={closeViewOncePreview}
              aria-label="Close view-once photo"
              className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X size={20} />
            </button>
          </div>
          <div className="mx-auto flex min-h-0 w-full max-w-[540px] flex-1 items-center justify-center py-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={viewOncePreview.url}
              alt="View-once shared photo"
              onClick={(e) => e.stopPropagation()}
              className="max-h-full max-w-full rounded-2xl object-contain"
            />
          </div>
          {viewOncePreview.caption ? (
            <p className="mx-auto max-w-[540px] pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center text-sm text-white/90">
              {viewOncePreview.caption}
            </p>
          ) : (
            <p className="pb-[max(0.5rem,env(safe-area-inset-bottom))] text-center text-[11px] text-white/60">
              Disappears after closing
            </p>
          )}
        </div>
      )}

      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <div className="absolute right-4 top-4 flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void saveImageUrlToPhone(previewImage.url, previewImage.mime);
              }}
              aria-label="Save photo to phone"
              className="flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/25"
            >
              <Download size={16} /> Save
            </button>
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              aria-label="Close image preview"
              className="rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X size={20} />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewImage.url}
            alt="Full screen shared photo"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

      <div
        className={`mx-auto flex w-full max-w-[540px] flex-col px-4 sm:px-5 ${
          isFixedViewport
            ? "min-h-0 flex-1 overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:pt-4"
            : "min-h-[100dvh] pb-5 pt-5 sm:pb-7 sm:pt-7"
        }`}
      >
        <header
          className={`flex shrink-0 items-center justify-between ${
            isFixedViewport ? "mb-2.5" : "mb-5 sm:mb-6"
          }`}
        >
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
            {secret && screen !== "chat" && (
              <button
                type="button"
                onClick={() => {
                  setScreen(screen === "settings" ? "chat" : "settings");
                }}
                className={`relative rounded-full p-2.5 ${
                  dark ? "hover:bg-[#373832]" : "hover:bg-[#eae5dc]"
                }`}
                aria-label="Settings"
              >
                <MoreHorizontal size={20} />
                {unreadCount > 0 && (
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
            <div
              className={`rounded-[28px] border p-5 shadow-sm transition ${panel}`}
            >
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
          <section className="flex min-h-0 flex-1 flex-col">
            <div
              className={`mb-2 flex shrink-0 items-center justify-between gap-2 rounded-2xl border px-3 py-2 shadow-sm backdrop-blur-md transition ${panel}`}
            >
              <button
                type="button"
                onClick={() => {
                  setSettingsTab("info");
                  setScreen("settings");
                }}
                aria-label="Open space options"
                className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-0.5 text-left transition ${
                  dark ? "hover:bg-white/5" : "hover:bg-black/5"
                }`}
              >
                <div
                  className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm ring-2 ${
                    dark ? "ring-white/10" : "ring-white/80"
                  } ${chatTheme.avatarBg} ${chatTheme.avatarText}`}
                >
                  <Heart size={18} />
                  {partnerOnline && (
                    <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-semibold">
                      {partnerDisplay}
                    </p>
                    {unreadCount > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium text-white ${chatTheme.accentBg}`}
                      >
                        {unreadCount}
                      </span>
                    )}
                    <ChevronRight size={13} className={`shrink-0 opacity-50 ${muted}`} />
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
                    <span className="truncate">
                      {partnerTyping
                        ? "typing…"
                        : partnerOnline
                        ? `online${daysTogether ? ` · Day ${daysTogether}` : " · tap for info"}`
                        : online
                        ? syncing
                          ? "syncing…"
                          : daysTogether
                          ? `Day ${daysTogether} together`
                          : "encrypted · tap for info"
                        : "offline · tap for info"}
                    </span>
                  </p>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => void sendThinkingOfYou()}
                  className={`rounded-full p-2 text-rose-500 transition active:scale-90 ${
                    dark ? "hover:bg-[#373832]" : "hover:bg-[#f0ebe2]"
                  }`}
                  aria-label="Send thinking of you"
                  title="Thinking of you ♥"
                >
                  <Heart size={16} className="fill-rose-500/20" />
                </button>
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
              </div>
            </div>

            {(romanticMeta.pinnedNote || warmBanner) && (
              <div className="mb-1.5 flex shrink-0 flex-col gap-1">
                {warmBanner && (
                  <div
                    role="status"
                    className={`flex items-center justify-center gap-1.5 rounded-full border px-3 py-1 text-center text-[11px] font-medium shadow-sm backdrop-blur-md ${
                      dark
                        ? "border-rose-400/30 bg-rose-950/60 text-rose-200"
                        : "border-rose-200 bg-rose-50/90 text-rose-700"
                    }`}
                  >
                    <Heart size={12} className="fill-rose-500 text-rose-500" />
                    <span>{warmBanner}</span>
                  </div>
                )}
                {romanticMeta.pinnedNote && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsTab("info");
                      setScreen("settings");
                    }}
                    className={`flex items-center justify-center gap-1.5 truncate rounded-xl border px-3 py-1 text-[11px] italic backdrop-blur-sm ${panel}`}
                  >
                    <Sparkles size={11} className="shrink-0 opacity-70" />
                    <span className="truncate">{romanticMeta.pinnedNote}</span>
                  </button>
                )}
              </div>
            )}

            <div className="relative min-h-0 flex-1 overflow-hidden">
              {prefs.chatWallpaper !== "none" && <ChatWallpaper dark={dark} />}
              {floatingHearts.length > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
                >
                  {floatingHearts.map((h) => (
                    <span
                      key={h.id}
                      style={{ left: `${h.left}%` }}
                      className="ls-float-heart absolute bottom-6 text-rose-500"
                    >
                      <Heart size={18} className="fill-rose-500" />
                    </span>
                  ))}
                </div>
              )}
              <div
                ref={chatScrollRef}
                onScroll={handleChatScroll}
                className="relative z-10 h-full space-y-2.5 overflow-y-auto overscroll-contain pb-2 pr-0.5"
                aria-live="polite"
              >
              {messages.length === 0 && (
                <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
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

              {hasOlderMessages && (
                <div className="flex justify-center py-1">
                  <button
                    type="button"
                    onClick={loadOlderMessages}
                    className={`rounded-full px-3 py-1 text-[11px] ${
                      dark
                        ? "bg-[#30312d] text-[#aaa79e]"
                        : "bg-[#ebe6dc] text-[#787266]"
                    }`}
                  >
                    Load older messages ({messages.length - visibleMessages.length} more)
                  </button>
                </div>
              )}

              {visibleMessages.map((message, idx) => {
                const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                const showDate =
                  !prev ||
                  new Date(prev.createdAt).toDateString() !==
                    new Date(message.createdAt).toDateString();

                return (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    showDate={showDate}
                    myRole={profile.role}
                    partnerDisplay={partnerDisplay}
                    code={secret.code}
                    dark={dark}
                    theme={chatTheme}
                    mutedClass={muted}
                    menuOpen={openMenuMessageId === message.id}
                    highlighted={highlightedMessageId === message.id}
                    cachedMediaUrl={
                      message.media
                        ? mediaUrlCacheRef.current.get(message.media.mediaId)
                        : undefined
                    }
                    onCacheMediaUrl={cacheMediaUrl}
                    onPreviewImage={handlePreviewImage}
                    onOpenViewOnce={openViewOncePhoto}
                    onSaveImage={handleSaveBubbleImage}
                    onReply={handleStartReply}
                    onJumpToMessage={jumpToMessage}
                    onEdit={handleStartEdit}
                    onRetry={retryMessage}
                    onReact={toggleReaction}
                    onToggleStar={toggleStarMessage}
                    onUnsend={unsendMessage}
                    onToggleMenu={setOpenMenuMessageId}
                  />
                );
              })}

              {partnerTyping && (
                <div
                  className="flex items-end justify-start pt-0.5"
                  aria-label={`${partnerDisplay} is typing`}
                >
                  <div
                    className={`inline-flex items-center gap-1 rounded-2xl rounded-bl-sm px-4 py-3 ${
                      dark
                        ? chatTheme.partnerBubbleDark
                        : chatTheme.partnerBubbleLight
                    }`}
                  >
                    <span
                      className="ls-typing-dot h-2 w-2 rounded-full bg-current"
                      style={{ animationDelay: "0ms" }}
                    />
                    <span
                      className="ls-typing-dot h-2 w-2 rounded-full bg-current"
                      style={{ animationDelay: "160ms" }}
                    />
                    <span
                      className="ls-typing-dot h-2 w-2 rounded-full bg-current"
                      style={{ animationDelay: "320ms" }}
                    />
                  </div>
                </div>
              )}
              </div>
            </div>

            {(unreadCount > 0 || showScrollBottom) && (
              <div className="my-1.5 flex shrink-0 justify-center">
                <button
                  type="button"
                  onClick={() => scrollToBottom(true)}
                  aria-label={unreadCount > 0 ? "Jump to new messages" : "Scroll to latest"}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium shadow-sm transition active:scale-95 ${
                    unreadCount > 0
                      ? `text-white ${chatTheme.accentBg}`
                      : dark
                      ? "border border-[#41413c] bg-[#2b2c29]/90 text-[#eee9df] backdrop-blur-md"
                      : "border border-[#e5ddd0] bg-white/90 text-[#292821] backdrop-blur-md"
                  }`}
                >
                  <ArrowDown size={13} />
                  <span>
                    {unreadCount > 0
                      ? `${unreadCount} new ${
                          unreadCount === 1 ? "message" : "messages"
                        }`
                      : "Latest"}
                  </span>
                </button>
              </div>
            )}

            {notice && (
              <p className={`mb-1 shrink-0 text-center text-xs ${muted}`}>
                {notice}
              </p>
            )}

            <ChatComposer
              dark={dark}
              panelClass={panel}
              mutedClass={muted}
              accentClass={chatTheme.accentBg}
              myRole={profile.role}
              partnerDisplay={partnerDisplay}
              draftStorageRoom={profile.roomFingerprint}
              replyingTo={replyingTo}
              editingMessage={editingMessage}
              uploadingMedia={uploadingMedia}
              onCancelReply={() => setReplyingTo(null)}
              onCancelEdit={() => setEditingMessage(null)}
              onTyping={sendTypingSignal}
              onSendText={(txt) => void sendTextMessage(txt)}
              onSubmitEdit={(msg, txt) => void editMessage(msg, txt)}
              onPickImage={(file, caption, viewOnce) =>
                void handleImagePicked(file, caption, viewOnce)
              }
              onSendAudio={(bytes, mime, dur) =>
                void handleAudioRecorded(bytes, mime, dur)
              }
              onMediaPickerOpen={handleMediaPickerOpen}
              onMediaPickerClose={handleMediaPickerClose}
              onMicError={(msg) => showTempNotice(msg, 3200)}
            />
          </section>
        )}

        {/* Categorized Space Page (replaces popups) */}
        {screen === "settings" && secret && profile && (
          <section className="space-y-4 pb-6">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setScreen("chat")}
                className={`flex items-center gap-2 text-sm ${muted}`}
              >
                <ArrowLeft size={16} /> Back to chat
                {unreadCount > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${chatTheme.accentBg}`}
                  >
                    {unreadCount} new
                  </span>
                )}
              </button>
            </div>

            <div className={`flex items-center gap-3 rounded-2xl border p-3.5 ${panel}`}>
              <div
                className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${chatTheme.avatarBg} ${chatTheme.avatarText}`}
              >
                <Heart size={19} />
                {partnerOnline && (
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-lg font-semibold tracking-tight">
                  {partnerDisplay}
                </h1>
                <p className={`text-xs ${muted}`}>
                  {partnerOnline
                    ? "online"
                    : online
                    ? syncing
                      ? "syncing…"
                      : "encrypted · ready"
                    : "offline · retrying"}
                </p>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Space sections"
              className="grid grid-cols-5 gap-1.5"
            >
              {(
                [
                  { id: "info", label: "Info" },
                  { id: "search", label: "Search" },
                  { id: "photos", label: `Photos${sharedPhotosCount > 0 ? ` (${sharedPhotosCount})` : ""}` },
                  { id: "themes", label: "Themes" },
                  { id: "privacy", label: "Privacy" },
                ] as const
              ).map((t) => {
                const active = settingsTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSettingsTab(t.id)}
                    className={`truncate rounded-xl px-2 py-2 text-center text-xs font-medium transition ${
                      active
                        ? chatTheme.accentBg
                        : dark
                        ? "border border-[#41413c] bg-[#2b2c29]/80 text-[#cbc6bb]"
                        : "border border-[#e6dfd2] bg-white/75 text-[#5e584c]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {settingsTab === "info" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      void refreshMessages(true);
                      showTempNotice("Syncing messages…", 1800);
                    }}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left ${panel}`}
                  >
                    {online ? (
                      <Wifi size={18} className={chatTheme.accentText} />
                    ) : (
                      <WifiOff size={18} className="text-amber-500" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">Sync now</span>
                      <span className={`block truncate text-[11px] ${muted}`}>
                        {syncing ? "Syncing…" : online ? "Connected" : "Offline"}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void lockSpace()}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left ${panel}`}
                  >
                    <LockKeyhole size={18} className={chatTheme.accentText} />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">Lock chat</span>
                      <span className={`block truncate text-[11px] ${muted}`}>
                        Back to journal
                      </span>
                    </span>
                  </button>
                </div>

                {notice && (
                  <p className={`text-center text-xs ${muted}`}>{notice}</p>
                )}

                <div className={`rounded-2xl border p-4 ${panel}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-semibold">
                        <CalendarHeart size={15} className="text-rose-500" /> Us
                        &amp; Milestones
                      </p>
                      {!editingDates && (
                        <div className="mt-2 space-y-1.5 text-xs">
                          {daysTogether ? (
                            <p className="font-medium">
                              Day {daysTogether} together ♥
                            </p>
                          ) : (
                            <p className={muted}>
                              Set your special start date or next countdown.
                            </p>
                          )}
                          {romanticMeta.milestoneTitle && milestoneCountdown && (
                            <p className={muted}>
                              {romanticMeta.milestoneTitle}:{" "}
                              <span className="font-medium text-current">
                                {milestoneCountdown}
                              </span>
                            </p>
                          )}
                          {romanticMeta.pinnedNote && (
                            <p
                              className={`mt-1.5 rounded-xl px-3 py-2 italic ${
                                dark ? "bg-[#20211f]" : "bg-[#f5f2ec]"
                              }`}
                            >
                              &ldquo;{romanticMeta.pinnedNote}&rdquo;
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!editingDates) {
                          setDateSinceDraft(romanticMeta.togetherSince || "");
                          setMilestoneTitleDraft(
                            romanticMeta.milestoneTitle || ""
                          );
                          setMilestoneDateDraft(romanticMeta.milestoneDate || "");
                          setPinnedNoteDraft(romanticMeta.pinnedNote || "");
                        }
                        setEditingDates((v) => !v);
                      }}
                      className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium ${
                        dark
                          ? "border border-[#4a4b44] bg-[#353631]"
                          : "border border-[#d8cfc0] bg-[#f5f2ec]"
                      }`}
                    >
                      {editingDates ? "Cancel" : "Edit"}
                    </button>
                  </div>

                  {editingDates && (
                    <div className="mt-3 space-y-2.5">
                      <div>
                        <label className={`mb-1 block text-[11px] ${muted}`}>
                          Together since
                        </label>
                        <input
                          type="date"
                          value={dateSinceDraft}
                          onChange={(e) => setDateSinceDraft(e.target.value)}
                          className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className={`mb-1 block text-[11px] ${muted}`}>
                            Next special event
                          </label>
                          <input
                            type="text"
                            maxLength={48}
                            value={milestoneTitleDraft}
                            onChange={(e) =>
                              setMilestoneTitleDraft(e.target.value)
                            }
                            placeholder="e.g. Anniversary, Date night"
                            className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                          />
                        </div>
                        <div>
                          <label className={`mb-1 block text-[11px] ${muted}`}>
                            Event date
                          </label>
                          <input
                            type="date"
                            value={milestoneDateDraft}
                            onChange={(e) =>
                              setMilestoneDateDraft(e.target.value)
                            }
                            className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                          />
                        </div>
                      </div>
                      <div>
                        <label className={`mb-1 block text-[11px] ${muted}`}>
                          Pinned little note (shown quietly in chat)
                        </label>
                        <input
                          type="text"
                          maxLength={140}
                          value={pinnedNoteDraft}
                          onChange={(e) => setPinnedNoteDraft(e.target.value)}
                          placeholder="e.g. Counting down till Sunday ♥"
                          className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void saveSharedDates()}
                        className={`rounded-xl px-4 py-2 text-xs font-medium text-white ${chatTheme.accentBg}`}
                      >
                        Save &amp; share
                      </button>
                    </div>
                  )}
                </div>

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
              </div>
            )}

            {settingsTab === "search" && (
              <SpaceSearchView
                messages={messages}
                myRole={profile.role}
                partnerDisplay={partnerDisplay}
                dark={dark}
                panelClass={panel}
                mutedClass={muted}
                onJumpToMessage={jumpToMessage}
              />
            )}

            {settingsTab === "photos" && (
              <SpacePhotosView
                messages={messages}
                myRole={profile.role}
                code={secret.code}
                dark={dark}
                panelClass={panel}
                mutedClass={muted}
                cachedUrls={mediaUrlCacheRef.current}
                onCacheMediaUrl={cacheMediaUrl}
                onPreviewImage={handlePreviewImage}
              />
            )}

            {settingsTab === "themes" && (
              <div className="space-y-3">
                <div
                  className={`relative space-y-2 overflow-hidden rounded-2xl border p-4 ${panel}`}
                >
                  {prefs.chatWallpaper !== "none" && (
                    <ChatWallpaper dark={dark} />
                  )}
                  <div className="relative z-10 space-y-2">
                    <p
                      className={`text-[11px] uppercase tracking-wider ${muted}`}
                    >
                      Preview
                    </p>
                    <div className="flex justify-start">
                      <span
                        className={`rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs ${
                          dark
                            ? chatTheme.partnerBubbleDark
                            : chatTheme.partnerBubbleLight
                        }`}
                      >
                        Thinking of you today
                      </span>
                    </div>
                    <div className="flex justify-end">
                      <span
                        className={`rounded-2xl rounded-br-sm px-3.5 py-2 text-xs ${
                          dark ? chatTheme.myBubbleDark : chatTheme.myBubbleLight
                        }`}
                      >
                        Always right here ❤️
                      </span>
                    </div>
                  </div>
                </div>

                <div className={`rounded-2xl border p-4 ${panel}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold">Chat wallpaper</p>
                      <p className={`mt-1 text-xs ${muted}`}>
                        Subtle A &amp; S WhatsApp-style background inside chat.
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      {(
                        [
                          { id: "as-doodle", label: "A & S" },
                          { id: "none", label: "Plain" },
                        ] as const
                      ).map((w) => {
                        const active =
                          (prefs.chatWallpaper || "as-doodle") === w.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => selectChatWallpaper(w.id)}
                            aria-pressed={active}
                            className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                              active
                                ? chatTheme.accentBg
                                : dark
                                ? "border border-[#4a4b44] bg-[#353631]"
                                : "border border-[#d8cfc0] bg-[#f5f2ec]"
                            }`}
                          >
                            {w.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className={`rounded-2xl border p-4 ${panel}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">Chat theme</p>
                      <p className={`mt-1 text-xs ${muted}`}>
                        Changes only the private chat look. The journal cover stays plain.
                      </p>
                    </div>
                    <span className={`text-xs font-medium ${chatTheme.accentText}`}>
                      {chatTheme.name}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {CHAT_THEMES.map((t) => {
                      const selected = chatTheme.id === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selectChatTheme(t.id)}
                          aria-pressed={selected}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs shadow-sm transition active:scale-[0.98] ${
                            selected
                              ? dark
                                ? "border-[#eee9df] bg-[#353631] font-semibold"
                                : "border-[#292821] bg-[#f5f2ec] font-semibold"
                              : dark
                              ? "border-[#41413c] hover:bg-[#353631]/60"
                              : "border-[#e9e2d7] hover:bg-[#f5f2ec]/70"
                          }`}
                        >
                          <span
                            className="h-5 w-5 shrink-0 rounded-full border border-black/15 shadow-inner"
                            style={{ backgroundColor: t.swatch }}
                          />
                          <span className="truncate">{t.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {settingsTab === "privacy" && (
              <div className="space-y-4">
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
                          ? chatTheme.accentBg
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

                  <div className="mt-4 border-t border-current/10 pt-3">
                    <p className="text-xs font-semibold">
                      Lock-screen notification cover
                    </p>
                    <p className={`mt-0.5 text-[11px] ${muted}`}>
                      Choose neutral wording shown on your lock screen (even for
                      background push). Preview:{" "}
                      <span className="font-medium">
                        {resolvePushCover(prefs).title} —{" "}
                        {resolvePushCover(prefs).body}
                      </span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: "default", label: "Default" },
                          { id: "journal", label: "Journal" },
                          { id: "notes", label: "Study Notes" },
                          { id: "backup", label: "Backup" },
                          { id: "custom", label: "Custom" },
                        ] as Array<{ id: PushDisguisePreset; label: string }>
                      ).map((opt) => {
                        const active =
                          (prefs.pushDisguisePreset || "default") === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updatePushDisguise({ pushDisguisePreset: opt.id })
                            }
                            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-medium transition ${
                              active
                                ? `text-white ${chatTheme.accentBg}`
                                : dark
                                ? "border border-[#4a4b44] bg-[#353631]"
                                : "border border-[#d8cfc0] bg-[#f5f2ec]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    {prefs.pushDisguisePreset === "custom" && (
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          maxLength={48}
                          value={prefs.pushCustomTitle || ""}
                          onChange={(e) =>
                            updatePushDisguise({
                              pushCustomTitle: e.target.value,
                            })
                          }
                          placeholder="Cover title (e.g. Reading List)"
                          className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                        />
                        <input
                          type="text"
                          maxLength={96}
                          value={prefs.pushCustomBody || ""}
                          onChange={(e) =>
                            updatePushDisguise({
                              pushCustomBody: e.target.value,
                            })
                          }
                          placeholder="Cover text (e.g. Bookmark synced)"
                          className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className={`rounded-2xl border p-4 ${panel}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-sm font-semibold">
                        <Timer size={14} /> Disappearing messages
                      </p>
                      <p className={`mt-1 text-xs ${muted}`}>
                        New messages you send auto-delete locally on both devices
                        after this time.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { sec: 0, label: "Off" },
                        { sec: 86400, label: "24h" },
                        { sec: 604800, label: "7d" },
                      ].map((opt) => {
                        const active = (prefs.disappearAfterSec || 0) === opt.sec;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => selectDisappearTimer(opt.sec)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                              active
                                ? `text-white ${chatTheme.accentBg}`
                                : dark
                                ? "border border-[#4a4b44] bg-[#353631]"
                                : "border border-[#d8cfc0] bg-[#f5f2ec]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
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
                          ? chatTheme.accentBg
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
                          ? chatTheme.accentBg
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
                          ? chatTheme.accentBg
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
                      className={`rounded-xl px-3.5 py-2 text-xs font-medium ${chatTheme.accentBg}`}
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
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
