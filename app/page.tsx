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
  BookOpen,
  ChevronRight,
  Copy,
  Download,
  EyeOff,
  Heart,
  Image as ImageIcon,
  KeyRound,
  LockKeyhole,
  MessageCircle,
  Moon,
  MoreVertical,
  Palette,
  Phone,
  Pin,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { CallOverlay } from "@/components/CallOverlay";
import { SpaceSearchView } from "@/components/ChatBrowsePanel";
import { ChatComposer } from "@/components/ChatComposer";
import { ChatWallpaper } from "@/components/ChatWallpaper";
import { DecoyNotes } from "@/components/DecoyNotes";
import { FakeAiChat } from "@/components/FakeAiChat";
import { GalleryView } from "@/components/GalleryView";
import { InstallAppCard } from "@/components/InstallAppCard";
import { JournalCover } from "@/components/JournalCover";
import { MessageBubble } from "@/components/MessageBubble";
import { BiometricGate } from "@/components/BiometricGate";
import { PermissionsCard } from "@/components/PermissionsCard";
import { PhoneCheckCard } from "@/components/PhoneCheckCard";
import { PhotoLightbox, type LightboxItem } from "@/components/PhotoLightbox";
import { PinPad } from "@/components/PinPad";
import { SecurityLockCard } from "@/components/SecurityLockCard";
import {
  isBiometricLockEnabled,
  loadShakeSensitivity,
  loadShakeToLockEnabled,
  saveShakeSensitivity,
  saveShakeToLockEnabled,
  SHAKE_THRESHOLDS,
  type ShakeSensitivity,
} from "@/lib/device-security";
import {
  WHATS_NEW_VERSION_KEY,
  WhatsNewModal,
} from "@/components/WhatsNewModal";
import {
  LOVE_GESTURES,
  playGentleSound,
  playSendPop,
  triggerHaptic,
} from "@/lib/couple-prompts";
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
import {
  compressImageForEncryption,
} from "@/lib/image-utils";
import { formatStickerPreview } from "@/lib/emoji-stickers";
import { formatLastSeen } from "@/lib/format-time";
import { compressAvatarDataUrl } from "@/lib/video-compress";
import {
  clearRoomLocalMeta,
  clearVault,
  flushScheduledSaves,
  getVault,
  hashPinLocally,
  loadCustomWallpaper,
  loadDecoyNotes,
  loadDisguiseConfig,
  loadMessages,
  loadNotifiedIds,
  loadPartnerLastSeen,
  loadPartnerName,
  loadRomanticMeta,
  loadRoomPrefs,
  loadThemeDark,
  removeCustomWallpaper,
  removeEncryptedMediaLocal,
  resolvePushCover,
  saveCustomWallpaper,
  saveDecoyNotes,
  saveDisguiseConfig,
  saveGestureVaultPayload,
  saveMessages,
  saveNotifiedIds,
  savePartnerLastSeen,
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
  deleteAttachmentMediaOnServer,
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
  uploadEncryptedFile,
  uploadEncryptedImage,
  uploadEncryptedVideo,
  type CallSignalPayload,
  type EncryptedServerRow,
  type PushConfigResponse,
  type RoomStatusResponse,
} from "@/lib/transport";
import type {
  ChatFontSize,
  ChatMessage,
  ChatWallpaperPreset,
  DecoyNote,
  DisguiseConfig,
  LocalProfile,
  MediaAttachment,
  NotificationSoundPreset,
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
  | "profile"
  | "settings"
  | "decoy-notes"
  | "fake-ai";

function formatDisappearBadge(sec?: number): string | null {
  if (!sec || sec <= 0) return null;
  if (sec >= 604800 && sec % 604800 === 0) return `${sec / 604800}w`;
  if (sec === 86400) return "24h";
  if (sec >= 86400) return `${Math.round(sec / 86400)}d`;
  if (sec >= 3600) return `${Math.round(sec / 3600)}h`;
  return `${Math.max(1, Math.round(sec / 60))}m`;
}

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
    "info" | "themes" | "privacy"
  >("themes");
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(
    null
  );
  const [previewImage, setPreviewImage] = useState<{
    url: string;
    mime?: string;
    mediaId?: string;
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
  const [partnerLastSeen, setPartnerLastSeen] = useState<number | null>(null);
  const [lastSeenTick, setLastSeenTick] = useState(0);
  const [customWallpaperUrl, setCustomWallpaperUrl] = useState<string | null>(null);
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
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [showLoveInMenu, setShowLoveInMenu] = useState(false);
  const [profileTab, setProfileTab] = useState<"media" | "search">("media");
  const [profileLoveOpen, setProfileLoveOpen] = useState(false);
  const [uploadProgressMap, setUploadProgressMap] = useState<Record<string, number>>({});
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const [edgeSwipeDx, setEdgeSwipeDx] = useState(0);
  const [shakeToLockEnabled, setShakeToLockEnabled] = useState(false);
  const [shakeSensitivity, setShakeSensitivity] =
    useState<ShakeSensitivity>("normal");
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricLocked, setBiometricLocked] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [callSignals, setCallSignals] = useState<CallSignalPayload[]>([]);
  const [callReactionState, setCallReactionState] = useState<{
    id: number;
    emoji: string;
  } | null>(null);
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
    chatSoundEnabled: true,
    sendSoundEnabled: true,
    hapticsEnabled: true,
    notificationSound: "chime",
    fontSize: "normal",
    enterToSend: false,
  });
  const [romanticMeta, setRomanticMeta] = useState<RomanticMeta>({ updatedAt: 0 });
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
  const romanticMetaRef = useRef<RomanticMeta>({ updatedAt: 0 });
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
  const pendingUploadAudioRef = useRef<
    Map<
      string,
      { bytes: Uint8Array; mime: string; durationSec: number; viewOnce?: boolean }
    >
  >(new Map());
  const autoRetryCountRef = useRef<Map<string, number>>(new Map());
  const activeSendStartedAtRef = useRef<Map<string, number>>(new Map());
  const sendChainRef = useRef<Promise<void>>(Promise.resolve());
  const backoffAttemptRef = useRef(0);
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef(0);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const pickingMediaRef = useRef(false);
  const pickingMediaSinceRef = useRef(0);
  const lastCallSignalAtRef = useRef(Date.now() - 10000);
  const seenCallOffersRef = useRef<Set<string>>(new Set());
  const wrongPinCountRef = useRef(0);
  const lastHeartPulseSeenRef = useRef(0);
  const warmBannerTimerRef = useRef<number | null>(null);
  const partnerOnlineRef = useRef(false);
  const partnerLastSeenRef = useRef<number | null>(null);
  const wallpaperFileInputRef = useRef<HTMLInputElement>(null);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const callReactionSeqRef = useRef(0);
  const pullStartYRef = useRef<number | null>(null);
  const pullReadyHapticRef = useRef(false);
  const edgeSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const pushedSubViewRef = useRef(false);
  const unlockSourceRef = useRef<"gesture" | "pin">("pin");

  const recordPartnerLastSeen = useCallback((ts: number, fp?: string) => {
    if (!Number.isFinite(ts) || ts <= 0) return;
    if (partnerLastSeenRef.current && ts <= partnerLastSeenRef.current) return;
    partnerLastSeenRef.current = ts;
    setPartnerLastSeen(ts);
    const roomFp = fp || profileRef.current?.roomFingerprint;
    if (roomFp) {
      savePartnerLastSeen(roomFp, ts);
    }
  }, []);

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
    romanticMetaRef.current = romanticMeta;
  }, [romanticMeta]);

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

  const getCachedMediaUrl = useCallback((mediaId: string) => {
    return mediaUrlCacheRef.current.get(mediaId);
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
      const hadController = Boolean(navigator.serviceWorker.controller);
      const onControllerChange = () => {
        if (hadController) setUpdateReady(true);
      };
      navigator.serviceWorker.addEventListener(
        "controllerchange",
        onControllerChange
      );

      navigator.serviceWorker
        .register("/sw.js")
        .then(async (reg) => {
          swRegistrationRef.current = reg;
          if (reg.waiting && hadController) {
            setUpdateReady(true);
          }
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (
                installing.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                setUpdateReady(true);
              }
            });
          });
          void reg.update().catch(() => undefined);
          if ("pushManager" in reg) {
            const sub = await reg.pushManager.getSubscription().catch(() => null);
            setPushActive(Boolean(sub));
          }
        })
        .catch(() => undefined);

      return () => {
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          onControllerChange
        );
      };
    }
  }, []);

  useEffect(() => {
    const unlocked =
      Boolean(secret && profile) &&
      (screen === "chat" || screen === "profile" || screen === "settings");
    const theme = getChatTheme(prefs.chatTheme);
    const pageBg = unlocked
      ? dark
        ? theme.darkBgHex
        : theme.lightBgHex
      : dark
      ? "#171816"
      : "#f3efe8";
    const chromeBg =
      unlocked && screen === "chat"
        ? dark
          ? theme.headerDarkHex
          : theme.headerLightHex
        : pageBg;

    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.documentElement.style.backgroundColor = chromeBg;
    document.body.style.backgroundColor = chromeBg;

    // Update all theme-color meta tags (Next.js/browsers may keep media-specific ones)
    const metas = document.querySelectorAll<HTMLMetaElement>(
      'meta[name="theme-color"]'
    );
    if (metas.length === 0) {
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.content = chromeBg;
      document.head.appendChild(meta);
    } else {
      metas.forEach((meta) => {
        meta.removeAttribute("media");
        meta.content = chromeBg;
      });
    }

    let navMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="msapplication-navbutton-color"]'
    );
    if (!navMeta) {
      navMeta = document.createElement("meta");
      navMeta.name = "msapplication-navbutton-color";
      document.head.appendChild(navMeta);
    }
    navMeta.content = chromeBg;
  }, [dark, secret, profile, screen, prefs.chatTheme]);

  // Load per-device Shake-to-Lock & Biometric Lock preferences after hydration
  useEffect(() => {
    setShakeToLockEnabled(loadShakeToLockEnabled());
    setShakeSensitivity(loadShakeSensitivity());
    setBiometricEnabled(isBiometricLockEnabled());
  }, []);

  // Show one-time playful "What's New" reveal popup per device after unlocking chat
  useEffect(() => {
    if (!secret || !profile || screen !== "chat" || biometricLocked) return;
    try {
      if (localStorage.getItem(WHATS_NEW_VERSION_KEY) === "1") return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setWhatsNewOpen(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [secret, profile, screen, biometricLocked]);

  // Native hardware/gesture Back button support for overlays & sub-screens
  useEffect(() => {
    const inSubView =
      screen === "profile" ||
      screen === "settings" ||
      Boolean(previewImage) ||
      headerMenuOpen;

    if (inSubView && !pushedSubViewRef.current) {
      try {
        window.history.pushState({ lsSubView: true }, "");
        pushedSubViewRef.current = true;
      } catch {
        // Ignore history restrictions in sandboxed iframes
      }
    } else if (!inSubView) {
      pushedSubViewRef.current = false;
    }
  }, [screen, previewImage, headerMenuOpen]);

  useEffect(() => {
    const handlePopState = () => {
      pushedSubViewRef.current = false;
      if (previewImage) {
        setPreviewImage(null);
        return;
      }
      if (headerMenuOpen) {
        setHeaderMenuOpen(false);
        return;
      }
      if (screen === "profile" || screen === "settings") {
        setScreen("chat");
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [previewImage, headerMenuOpen, screen]);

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

    const MAX_AUTO_RETRIES = 3;
    const now = Date.now();
    const candidates = messagesRef.current.filter((m) => {
      if (m.sender !== activeProfile.role) return false;
      if (retryingIdsRef.current.has(m.id)) return false;
      if ((autoRetryCountRef.current.get(m.id) ?? 0) >= MAX_AUTO_RETRIES) {
        return false;
      }
      const staleMs = m.msgType === "text" ? 18_000 : 60_000;
      const isRetryableState =
        m.status === "failed" ||
        (m.status === "sending" &&
          (!activeSendStartedAtRef.current.has(m.id) ||
            now - (activeSendStartedAtRef.current.get(m.id) ?? 0) > staleMs));
      if (!isRetryableState) return false;
      if (m.media && !m.media.iv) {
        if (m.msgType === "audio") {
          return pendingUploadAudioRef.current.has(m.id);
        }
        if (
          m.msgType === "image" ||
          m.msgType === "video" ||
          m.msgType === "file"
        ) {
          return pendingUploadFilesRef.current.has(m.id);
        }
      }
      return true;
    });

    let sentCount = 0;

    for (const msg of candidates) {
      if (!secretRef.current || !profileRef.current) return;
      retryingIdsRef.current.add(msg.id);
      autoRetryCountRef.current.set(
        msg.id,
        (autoRetryCountRef.current.get(msg.id) ?? 0) + 1
      );
      if (msg.status !== "sending") {
        void commitMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, status: "sending" } : m))
        );
      }

      activeSendStartedAtRef.current.set(msg.id, Date.now());
      try {
        let targetToSend = msg;
        if (msg.msgType === "image" && msg.media && !msg.media.iv) {
          const pendingFile = pendingUploadFilesRef.current.get(msg.id);
          if (!pendingFile) {
            throw new Error("Photo file unavailable");
          }
          const compressed = await compressImageForEncryption(pendingFile);
          // Always generate a fresh mediaId on retry so a late duplicate request
          // can never overwrite storage with a mismatched AES-GCM IV.
          const attachment = await uploadEncryptedImage(
            activeSecret.code,
            compressed.bytes,
            compressed.mime,
            compressed.width,
            compressed.height,
            Boolean(msg.media.viewOnce)
          );
          const prevPreview = mediaUrlCacheRef.current.get(msg.media.mediaId);
          if (prevPreview && !attachment.viewOnce) {
            cacheMediaUrl(attachment.mediaId, prevPreview);
          }
          targetToSend = { ...msg, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? { ...m, media: attachment } : m))
          );
        } else if (msg.msgType === "video" && msg.media && !msg.media.iv) {
          const pendingFile = pendingUploadFilesRef.current.get(msg.id);
          if (!pendingFile) {
            throw new Error("Video file unavailable");
          }
          const plainBytes = new Uint8Array(await pendingFile.arrayBuffer());
          const attachment = await uploadEncryptedVideo(
            activeSecret.code,
            plainBytes,
            pendingFile.type || "video/mp4",
            msg.media.durationSec || 0,
            msg.media.width,
            msg.media.height,
            undefined,
            undefined,
            {
              isRound: msg.media.isRound,
              viewOnce: msg.media.viewOnce,
            }
          );
          const prevPreview = mediaUrlCacheRef.current.get(msg.media.mediaId);
          if (prevPreview && !attachment.viewOnce) {
            cacheMediaUrl(attachment.mediaId, prevPreview);
          }
          targetToSend = { ...msg, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? { ...m, media: attachment } : m))
          );
        } else if (msg.msgType === "file" && msg.media && !msg.media.iv) {
          const pendingFile = pendingUploadFilesRef.current.get(msg.id);
          if (!pendingFile) {
            throw new Error("File unavailable");
          }
          const plainBytes = new Uint8Array(await pendingFile.arrayBuffer());
          const attachment = await uploadEncryptedFile(
            activeSecret.code,
            plainBytes,
            pendingFile.type || "application/octet-stream",
            pendingFile.name || msg.media.fileName || "shared-file",
            undefined,
            undefined
          );
          targetToSend = { ...msg, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? { ...m, media: attachment } : m))
          );
        } else if (msg.msgType === "audio" && msg.media && !msg.media.iv) {
          const pendingAudio = pendingUploadAudioRef.current.get(msg.id);
          if (!pendingAudio) {
            throw new Error("Voice note unavailable");
          }
          const attachment = await uploadEncryptedAudio(
            activeSecret.code,
            pendingAudio.bytes,
            pendingAudio.mime,
            pendingAudio.durationSec,
            pendingAudio.viewOnce
          );
          targetToSend = { ...msg, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) => (m.id === msg.id ? { ...m, media: attachment } : m))
          );
        }

        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname
        );
        await sendEncryptedMessage(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname,
          row
        );
        void broadcastEncryptedRow(row);
        pendingUploadFilesRef.current.delete(msg.id);
        pendingUploadAudioRef.current.delete(msg.id);
        activeSendStartedAtRef.current.delete(msg.id);
        autoRetryCountRef.current.delete(msg.id);
        sentCount += 1;
        setOnline(true);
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

    if (sentCount > 0) {
      showTempNotice(
        `Connection back — sent ${sentCount} queued ${
          sentCount === 1 ? "message" : "messages"
        }`,
        2800
      );
    }
  }, [broadcastEncryptedRow, broadcastEvent, cacheMediaUrl, commitMessages, showTempNotice]);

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
        serverRomanticMeta.updatedAt > (romanticMetaRef.current.updatedAt || 0)
      ) {
        romanticMetaRef.current = serverRomanticMeta;
        setRomanticMeta(serverRomanticMeta);
        saveRomanticMeta(activeProfile.roomFingerprint, serverRomanticMeta);
      }

      const incomingPulse = heartPulses
        .filter((p) => p.sender !== activeProfile.role)
        .sort((a, b) => b.sentAt - a.sentAt)[0];
      if (incomingPulse && incomingPulse.sentAt > lastHeartPulseSeenRef.current) {
        lastHeartPulseSeenRef.current = incomingPulse.sentAt;
        const label =
          prefsRef.current.partnerNickname?.trim() ||
          discoveredName ||
          partnerName ||
          "Your person";
        const found = LOVE_GESTURES.find((g) => g.id === incomingPulse.gesture);
        const msgText = found
          ? found.receivedNotice(label)
          : `${label} is thinking of you`;
        triggerHeartShower(msgText);
        if (prefsRef.current.chatSoundEnabled !== false) {
          playGentleSound(prefsRef.current.notificationSound || "chime");
        }
        if (prefsRef.current.hapticsEnabled !== false) {
          triggerHaptic(18);
        }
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

      if (newlyArrivedPartner.length > 0) {
        const latestPartnerTs = Math.max(
          ...newlyArrivedPartner.map((m) => m.createdAt || 0)
        );
        if (latestPartnerTs > 0) {
          recordPartnerLastSeen(latestPartnerTs, activeProfile.roomFingerprint);
        }
      }

      if (unnotified.length > 0) {
        unnotified.forEach((m) => notifiedIdsRef.current.add(m.id));
        saveNotifiedIds(activeProfile.roomFingerprint, notifiedIdsRef.current);

        if (!activelyViewingChat) {
          setUnreadCount((c) => c + unnotified.length);
          if (prefsRef.current.chatSoundEnabled !== false) {
            playGentleSound(prefsRef.current.notificationSound || "chime");
          }
          void triggerPrivacyNotification();
        } else if (!isAtBottomRef.current) {
          setUnreadCount((c) => c + unnotified.length);
          if (prefsRef.current.chatSoundEnabled !== false) {
            playGentleSound(prefsRef.current.notificationSound || "chime");
          }
        } else {
          if (prefsRef.current.chatSoundEnabled !== false) {
            playGentleSound(prefsRef.current.notificationSound || "chime");
          }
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
    let reconnectAttempts = 0;
    const removingChannels = new WeakSet<RealtimeChannel>();

    const sb = getSupabaseBrowser();
    const safeRemoveChannel = (channel: RealtimeChannel | null) => {
      if (!sb || !channel || removingChannels.has(channel)) return;
      removingChannels.add(channel);
      if (realtimeChannelRef.current === channel) {
        realtimeChannelRef.current = null;
      }
      try {
        void sb.removeChannel(channel).catch(() => undefined);
      } catch {
        // Ignore teardown errors from already-closed channels
      }
    };

    const connectRealtime = () => {
      if (!sb || cancelled) return;
      void roomRealtimeChannel(secret.code).then((channelName) => {
        if (cancelled) return;
        const prevCh = realtimeChannelRef.current;
        if (prevCh) {
          realtimeChannelRef.current = null;
          safeRemoveChannel(prevCh);
        }
        const ch = sb.channel(channelName, {
          config: { presence: { key: profile.role } },
        });
        realtimeChannelRef.current = ch;
        let handlingClose = false;

        ch.on("presence", { event: "sync" }, () => {
          const state = ch.presenceState();
          const partnerRole = profile.role === "A" ? "B" : "A";
          const isOnlineNow = Boolean(state[partnerRole]?.length);
          if (partnerOnlineRef.current && !isOnlineNow) {
            recordPartnerLastSeen(Date.now(), profile.roomFingerprint);
          } else if (isOnlineNow) {
            recordPartnerLastSeen(Date.now(), profile.roomFingerprint);
          }
          partnerOnlineRef.current = isOnlineNow;
          setPartnerOnline(isOnlineNow);
        });

        ch.on("presence", { event: "leave" }, ({ key }) => {
          const partnerRole = profile.role === "A" ? "B" : "A";
          if (key === partnerRole) {
            partnerOnlineRef.current = false;
            setPartnerOnline(false);
            recordPartnerLastSeen(Date.now(), profile.roomFingerprint);
          }
        });

        ch.on("broadcast", { event: "last-seen" }, (msg) => {
          if (msg.payload?.sender === profile.role) return;
          const ts = Number(msg.payload?.at) || Date.now();
          recordPartnerLastSeen(ts, profile.roomFingerprint);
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
            recordPartnerLastSeen(Date.now(), profile.roomFingerprint);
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
            ) as { sentAt?: number; gesture?: string; callReaction?: string };
            if (
              typeof payload.callReaction === "string" &&
              payload.callReaction.length > 0 &&
              payload.callReaction.length <= 16
            ) {
              setCallReactionState({
                id: ++callReactionSeqRef.current,
                emoji: payload.callReaction,
              });
              return;
            }
            const sentAt = Number(payload.sentAt) || Date.now();
            if (sentAt <= lastHeartPulseSeenRef.current) return;
            lastHeartPulseSeenRef.current = sentAt;
            recordPartnerLastSeen(sentAt, profile.roomFingerprint);
            const label =
              prefsRef.current.partnerNickname?.trim() ||
              partnerName ||
              "Your person";
            const found = LOVE_GESTURES.find((g) => g.id === payload.gesture);
            const banner = found
              ? found.receivedNotice(label)
              : `${label} is thinking of you`;
            triggerHeartShower(banner);
            if (prefsRef.current.chatSoundEnabled !== false) {
              playGentleSound(prefsRef.current.notificationSound || "chime");
            }
            if (prefsRef.current.hapticsEnabled !== false) {
              triggerHaptic(18);
            }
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
              romanticMetaRef.current = nextMeta;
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
          recordPartnerLastSeen(Date.now(), profile.roomFingerprint);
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

        ch.subscribe((status) => {
          if (cancelled || handlingClose || removingChannels.has(ch)) return;
          if (status === "SUBSCRIBED") {
            reconnectAttempts = 0;
            void ch.track({ role: profile.role, at: Date.now() });
            void refreshMessages();
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            handlingClose = true;
            if (realtimeChannelRef.current === ch) {
              realtimeChannelRef.current = null;
            }
            // Defer removal so we never re-enter Phoenix Channel.leave() inside onClose
            window.setTimeout(() => safeRemoveChannel(ch), 0);
            if (reconnectTimer === null && !cancelled) {
              const delay = Math.min(15000, 2500 * Math.pow(1.5, reconnectAttempts));
              reconnectAttempts = Math.min(reconnectAttempts + 1, 6);
              reconnectTimer = window.setTimeout(() => {
                reconnectTimer = null;
                connectRealtime();
                void refreshMessages();
              }, delay);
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
      if (realtimeChannelRef.current) {
        const ch = realtimeChannelRef.current;
        realtimeChannelRef.current = null;
        safeRemoveChannel(ch);
      }
      partnerOnlineRef.current = false;
      setPartnerOnline(false);
      setPartnerTyping(false);
    };
  }, [handleIncomingCallSignals, profile, recordPartnerLastSeen, refreshMessages, secret]);

  // Automatic exponential backoff retry while open whenever messages are failed or stale in sending
  useEffect(() => {
    if (!secret || !profile) {
      backoffAttemptRef.current = 0;
      return;
    }
    const now = Date.now();
    const hasPendingRetry = messages.some((m) => {
      if (m.sender !== profile.role) return false;
      if ((autoRetryCountRef.current.get(m.id) ?? 0) >= 3) return false;
      const staleMs = m.msgType === "text" ? 18_000 : 60_000;
      const isRetryableState =
        m.status === "failed" ||
        (m.status === "sending" &&
          (!activeSendStartedAtRef.current.has(m.id) ||
            now - (activeSendStartedAtRef.current.get(m.id) ?? 0) > staleMs));
      if (!isRetryableState) return false;
      if (m.media && !m.media.iv) {
        if (m.msgType === "audio") {
          return pendingUploadAudioRef.current.has(m.id);
        }
        if (
          m.msgType === "image" ||
          m.msgType === "video" ||
          m.msgType === "file"
        ) {
          return pendingUploadFilesRef.current.has(m.id);
        }
      }
      return true;
    });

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
    if (realtimeChannelRef.current && profileRef.current) {
      void realtimeChannelRef.current
        .send({
          type: "broadcast",
          event: "last-seen",
          payload: { sender: profileRef.current.role, at: Date.now() },
        })
        .catch(() => undefined);
    }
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
    pendingUploadAudioRef.current.clear();
    autoRetryCountRef.current.clear();
    activeSendStartedAtRef.current.clear();
    setSecret(null);
    setProfile(null);
    setBiometricLocked(false);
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
    partnerOnlineRef.current = false;
    partnerLastSeenRef.current = null;
    setPartnerLastSeen(null);
    setCustomWallpaperUrl(null);
    setScreen("home");
    setError("");
  }, [revokeAllMediaUrls]);

  useEffect(() => {
    if (screen !== "chat" || partnerOnline || !partnerLastSeen) return;
    const timer = window.setInterval(() => {
      setLastSeenTick((t) => t + 1);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [screen, partnerOnline, partnerLastSeen]);

  // Strict privacy auto-lock on background (paused only during active calls or file picker)
  useEffect(() => {
    const flushNow = () => {
      if (realtimeChannelRef.current && profileRef.current) {
        void realtimeChannelRef.current
          .send({
            type: "broadcast",
            event: "last-seen",
            payload: { sender: profileRef.current.role, at: Date.now() },
          })
          .catch(() => undefined);
      }
      if (profileRef.current) {
        void flushScheduledSaves(profileRef.current.roomFingerprint).catch(
          () => undefined
        );
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushNow();
        const pickerActive =
          pickingMediaRef.current &&
          Date.now() - pickingMediaSinceRef.current < 180_000;
        if (
          prefsRef.current.autoLockOnHide &&
          (secretRef.current ||
            screenRef.current === "decoy-notes" ||
            screenRef.current === "fake-ai") &&
          !activeCallRef.current &&
          !pickerActive
        ) {
          void lockSpace();
        }
      } else if (document.visibilityState === "visible") {
        window.setTimeout(() => {
          pickingMediaRef.current = false;
          pickingMediaSinceRef.current = 0;
        }, 2500);
        if (secretRef.current && screenRef.current === "chat") {
          void refreshMessages();
        }
        void swRegistrationRef.current?.update().catch(() => undefined);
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

  // Shake to Lock: two quick spikes within 650ms snaps back to Journal cover instantly
  useEffect(() => {
    if (
      !shakeToLockEnabled ||
      !secret ||
      !profile ||
      (screen !== "chat" && screen !== "profile" && screen !== "settings")
    ) {
      return;
    }
    const threshold = SHAKE_THRESHOLDS[shakeSensitivity];
    let lastX: number | null = null;
    let lastY: number | null = null;
    let lastZ: number | null = null;
    let spikeTimes: number[] = [];
    let lockedAt = 0;

    const onMotion = (event: DeviceMotionEvent) => {
      const now = Date.now();
      if (now - lockedAt < 1200) return;

      const linear = event.acceleration;
      let magnitude = 0;
      if (
        linear &&
        (linear.x !== null || linear.y !== null || linear.z !== null)
      ) {
        const lx = linear.x ?? 0;
        const ly = linear.y ?? 0;
        const lz = linear.z ?? 0;
        magnitude = Math.sqrt(lx * lx + ly * ly + lz * lz);
      } else {
        const g = event.accelerationIncludingGravity;
        if (!g) return;
        const gx = g.x ?? 0;
        const gy = g.y ?? 0;
        const gz = g.z ?? 0;
        if (lastX !== null && lastY !== null && lastZ !== null) {
          const dx = gx - lastX;
          const dy = gy - lastY;
          const dz = gz - lastZ;
          magnitude = Math.sqrt(dx * dx + dy * dy + dz * dz);
        }
        lastX = gx;
        lastY = gy;
        lastZ = gz;
      }

      if (magnitude >= threshold) {
        spikeTimes = spikeTimes.filter((t) => now - t < 650);
        spikeTimes.push(now);
        if (spikeTimes.length >= 2) {
          spikeTimes = [];
          lockedAt = now;
          triggerHaptic(18);
          void lockSpace();
        }
      }
    };

    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [shakeToLockEnabled, shakeSensitivity, secret, profile, screen, lockSpace]);

  const openUnlockedSession = useCallback(
    async (rawSecretJson: string, source: "gesture" | "pin" = "pin") => {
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
      const loadedWallpaper = loadCustomWallpaper(fp);
      const storedLastSeen = loadPartnerLastSeen(fp);
      const latestPartnerMsgTs = history.reduce(
        (max, m) =>
          m.sender !== nextProfile.role && m.createdAt > max ? m.createdAt : max,
        0
      );
      const initialLastSeen =
        Math.max(storedLastSeen || 0, latestPartnerMsgTs) || null;
      partnerLastSeenRef.current = initialLastSeen;
      setPartnerLastSeen(initialLastSeen);
      if (
        initialLastSeen &&
        (!storedLastSeen || initialLastSeen > storedLastSeen)
      ) {
        savePartnerLastSeen(fp, initialLastSeen);
      }
      setCustomWallpaperUrl(loadedWallpaper);
      const cover = resolvePushCover(loadedPrefs);
      void savePushCoverLocal(cover.title, cover.body);
      setPartnerName(loadPartnerName(fp));
      setPrefs(loadedPrefs);
      romanticMetaRef.current = loadedRomantic;
      setRomanticMeta(loadedRomantic);
      setMessages(history);
      setVisibleCount(MESSAGE_PAGE_SIZE);
      setUnreadCount(0);
      setUnlockPin("");
      unlockSourceRef.current = source;
      setBiometricLocked(isBiometricLockEnabled());
      setSecret(data);
      setProfile(nextProfile);
      setScreen("chat");
    },
    []
  );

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
        await openUnlockedSession(raw, "gesture");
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
      if (
        prefsRef.current.chatSoundEnabled !== false &&
        prefsRef.current.sendSoundEnabled !== false
      ) {
        playSendPop();
      }
      if (prefsRef.current.hapticsEnabled !== false) {
        triggerHaptic(8);
      }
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
    async (file: File, caption: string, viewOnce = false, hd = false) => {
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
      activeSendStartedAtRef.current.set(id, createdAt);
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

      await commitMessages((prev) => [...prev, initialMessage], "immediate");
      window.requestAnimationFrame(() => scrollToBottom(true));

      try {
        const compressed = await compressImageForEncryption(
          file,
          hd ? 1920 : 1280,
          hd ? 0.9 : 0.82
        );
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
        await commitMessages(
          (prev) =>
            prev.map((m) => (m.id === id ? { ...m, media: attachment } : m)),
          "immediate"
        );
        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          readyMessage,
          activeProfile.nickname
        );
        await sendEncryptedMessage(
          activeSecret.code,
          readyMessage,
          activeProfile.nickname,
          row
        );
        // Broadcast only after durable DB write + storage upload succeeded
        void broadcastEncryptedRow(row);
        activeSendStartedAtRef.current.delete(id);
        pendingUploadFilesRef.current.delete(id);
        if (viewOnce) {
          URL.revokeObjectURL(instantUrl);
        }
        if (
          prefsRef.current.chatSoundEnabled !== false &&
          prefsRef.current.sendSoundEnabled !== false
        ) {
          playSendPop();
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
        activeSendStartedAtRef.current.delete(id);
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

  const handleImagesPicked = useCallback(
    async (files: File[], caption: string, viewOnce = false, hd = false) => {
      for (let i = 0; i < files.length; i++) {
        await handleImagePicked(
          files[i],
          i === 0 ? caption : "",
          viewOnce && files.length === 1,
          hd
        );
      }
    },
    [handleImagePicked]
  );

  const handleVideoPicked = useCallback(
    async (
      file: File,
      caption: string,
      meta: {
        durationSec: number;
        width: number;
        height: number;
        isRound?: boolean;
        viewOnce?: boolean;
      }
    ) => {
      pickingMediaRef.current = false;
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!file || !activeSecret || !activeProfile) return;

      const id = crypto.randomUUID();
      const mediaId = crypto.randomUUID();
      if (!meta.viewOnce) {
        const instantUrl = URL.createObjectURL(file);
        cacheMediaUrl(mediaId, instantUrl);
      }
      pendingUploadFilesRef.current.set(id, file);

      const createdAt = Date.now();
      activeSendStartedAtRef.current.set(id, createdAt);
      const disappearSec = prefsRef.current.disappearAfterSec || 0;
      const initialMessage: ChatMessage = {
        id,
        text: caption,
        sender: activeProfile.role,
        msgType: "video",
        createdAt,
        expiresAt: disappearSec > 0 ? createdAt + disappearSec * 1000 : undefined,
        status: "sending",
        replyTo: replyingTo || undefined,
        media: {
          mediaId,
          iv: "",
          mime: file.type || "video/mp4",
          width: meta.width || undefined,
          height: meta.height || undefined,
          durationSec: meta.durationSec || undefined,
          sizeBytes: file.size,
          isRound: meta.isRound || undefined,
          viewOnce: meta.viewOnce || undefined,
        },
      };
      setReplyingTo(null);
      setUploadProgressMap((prev) => ({ ...prev, [id]: 4 }));
      await commitMessages((prev) => [...prev, initialMessage], "immediate");
      window.requestAnimationFrame(() => scrollToBottom(true));

      try {
        const plainBytes = new Uint8Array(await file.arrayBuffer());
        const attachment = await uploadEncryptedVideo(
          activeSecret.code,
          plainBytes,
          file.type || "video/mp4",
          meta.durationSec,
          meta.width || undefined,
          meta.height || undefined,
          (pct) => {
            setUploadProgressMap((prev) => ({ ...prev, [id]: pct }));
          },
          mediaId,
          {
            isRound: meta.isRound,
            viewOnce: meta.viewOnce,
          }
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
        activeSendStartedAtRef.current.delete(id);
        pendingUploadFilesRef.current.delete(id);
        setUploadProgressMap((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        if (
          prefsRef.current.chatSoundEnabled !== false &&
          prefsRef.current.sendSoundEnabled !== false
        ) {
          playSendPop();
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
        activeSendStartedAtRef.current.delete(id);
        setUploadProgressMap((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        setOnline(false);
        await commitMessages(
          (prev) =>
            prev.map((m) => (m.id === id ? { ...m, status: "failed" } : m)),
          "immediate"
        );
        showTempNotice(
          err instanceof Error ? err.message : "Could not send video.",
          3800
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

  const handleSaveVideo = useCallback(
    (url: string, attachment: MediaAttachment) => {
      const a = document.createElement("a");
      a.href = url;
      const ext = attachment.mime?.includes("webm") ? "webm" : "mp4";
      a.download = `little-space-video-${Date.now()}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showTempNotice("Video saved to device", 1800);
    },
    [showTempNotice]
  );

  const handleFilePicked = useCallback(
    async (file: File, caption: string) => {
      pickingMediaRef.current = false;
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!file || !activeSecret || !activeProfile) return;

      const id = crypto.randomUUID();
      const mediaId = crypto.randomUUID();
      pendingUploadFilesRef.current.set(id, file);
      const createdAt = Date.now();
      activeSendStartedAtRef.current.set(id, createdAt);
      const disappearSec = prefsRef.current.disappearAfterSec || 0;
      const initialMessage: ChatMessage = {
        id,
        text: caption,
        sender: activeProfile.role,
        msgType: "file",
        createdAt,
        expiresAt: disappearSec > 0 ? createdAt + disappearSec * 1000 : undefined,
        status: "sending",
        replyTo: replyingTo || undefined,
        media: {
          mediaId,
          iv: "",
          mime: file.type || "application/octet-stream",
          fileName: file.name || "shared-file",
          sizeBytes: file.size,
        },
      };
      setReplyingTo(null);
      setUploadProgressMap((prev) => ({ ...prev, [id]: 4 }));
      await commitMessages((prev) => [...prev, initialMessage], "immediate");
      window.requestAnimationFrame(() => scrollToBottom(true));

      try {
        const plainBytes = new Uint8Array(await file.arrayBuffer());
        const attachment = await uploadEncryptedFile(
          activeSecret.code,
          plainBytes,
          file.type || "application/octet-stream",
          file.name || "shared-file",
          (pct) => {
            setUploadProgressMap((prev) => ({ ...prev, [id]: pct }));
          },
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
        activeSendStartedAtRef.current.delete(id);
        pendingUploadFilesRef.current.delete(id);
        setUploadProgressMap((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        if (
          prefsRef.current.chatSoundEnabled !== false &&
          prefsRef.current.sendSoundEnabled !== false
        ) {
          playSendPop();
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
        activeSendStartedAtRef.current.delete(id);
        setUploadProgressMap((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
        setOnline(false);
        await commitMessages(
          (prev) =>
            prev.map((m) => (m.id === id ? { ...m, status: "failed" } : m)),
          "immediate"
        );
        showTempNotice(
          err instanceof Error ? err.message : "Could not send file.",
          3800
        );
      }
    },
    [broadcastEncryptedRow, commitMessages, replyingTo, scrollToBottom, showTempNotice]
  );

  const handleAudioRecorded = useCallback(
    async (
      bytes: Uint8Array,
      mime: string,
      durationSec: number,
      viewOnce?: boolean
    ) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;

      const id = crypto.randomUUID();
      const mediaId = crypto.randomUUID();
      const createdAt = Date.now();
      activeSendStartedAtRef.current.set(id, createdAt);
      const disappearSec = prefsRef.current.disappearAfterSec || 0;
      const initialMessage: ChatMessage = {
        id,
        text: "",
        sender: activeProfile.role,
        msgType: "audio",
        createdAt,
        expiresAt: disappearSec > 0 ? createdAt + disappearSec * 1000 : undefined,
        status: "sending",
        replyTo: replyingTo || undefined,
        media: {
          mediaId,
          iv: "",
          mime,
          durationSec,
          viewOnce: viewOnce || undefined,
        },
      };
      pendingUploadAudioRef.current.set(id, {
        bytes,
        mime,
        durationSec,
        viewOnce,
      });
      setReplyingTo(null);
      setUploadingMedia(true);

      await commitMessages((prev) => [...prev, initialMessage], "immediate");
      window.requestAnimationFrame(() => scrollToBottom(true));

      try {
        const attachment = await uploadEncryptedAudio(
          activeSecret.code,
          bytes,
          mime,
          durationSec,
          viewOnce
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
        activeSendStartedAtRef.current.delete(id);
        pendingUploadAudioRef.current.delete(id);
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
        activeSendStartedAtRef.current.delete(id);
        setOnline(false);
        await commitMessages(
          (prev) =>
            prev.map((m) => (m.id === id ? { ...m, status: "failed" } : m)),
          "immediate"
        );
        showTempNotice(
          err instanceof Error
            ? `${err.message} — will retry automatically.`
            : "Could not send voice note — will retry automatically.",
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

  const sendThinkingOfYou = useCallback(
    async (
      gesture: "thinking" | "hug" | "kiss" | "miss" | "proud" | "love" = "thinking"
    ) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;
      const sentAt = Date.now();
      setHeaderMenuOpen(false);
      setShowLoveInMenu(false);
      setProfileLoveOpen(false);
      triggerHeartShower();
      if (prefsRef.current.hapticsEnabled !== false) {
        triggerHaptic(14);
      }
      const found = LOVE_GESTURES.find((g) => g.id === gesture);
      showTempNotice(found ? found.sentNotice : "Sent a warm thought", 2000);
      void broadcastEvent("heart-pulse", { sentAt, gesture });
      void sendHeartPulse(
        activeSecret.code,
        activeProfile.role,
        sentAt,
        gesture
      ).catch(() => undefined);
    },
    [broadcastEvent, showTempNotice, triggerHeartShower]
  );

  const updateRomanticMeta = useCallback(
    (updater: (prev: RomanticMeta) => RomanticMeta, noticeText?: string) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;
      const nextMeta = updater(romanticMetaRef.current);
      romanticMetaRef.current = nextMeta;
      setRomanticMeta(nextMeta);
      saveRomanticMeta(activeProfile.roomFingerprint, nextMeta);
      void broadcastEvent(
        "couple-meta",
        nextMeta as unknown as Record<string, unknown>
      );
      void sendRomanticMeta(
        activeSecret.code,
        activeProfile.role,
        nextMeta
      ).catch(() => {
        showTempNotice("Saved locally; will sync when online.", 2400);
      });
      if (noticeText) {
        showTempNotice(noticeText, 1900);
      }
    },
    [broadcastEvent, showTempNotice]
  );

  const togglePinMessage = useCallback(
    (message: ChatMessage) => {
      const currentPinned = romanticMetaRef.current.pinnedMessageId;
      const preview =
        (message.text?.trim()
          ? formatStickerPreview(message.text.trim()).slice(0, 120)
          : "") ||
        (message.msgType === "image"
          ? "Shared photo"
          : message.msgType === "video"
          ? "Shared video"
          : message.msgType === "audio"
          ? "Voice note"
          : "Moment");
      if (currentPinned === message.id) {
        updateRomanticMeta(
          (prev) => ({
            ...prev,
            pinnedMessageId: undefined,
            pinnedMessagePreview: undefined,
            updatedAt: Date.now(),
          }),
          "Message unpinned"
        );
      } else {
        updateRomanticMeta(
          (prev) => ({
            ...prev,
            pinnedMessageId: message.id,
            pinnedMessagePreview: preview,
            updatedAt: Date.now(),
          }),
          "Pinned for both of you"
        );
      }
    },
    [updateRomanticMeta]
  );

  const unsendMessage = useCallback(
    async (message: ChatMessage) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (!activeSecret || !activeProfile) return;

      await commitMessages(
        (prev) => prev.filter((m) => m.id !== message.id),
        "immediate"
      );
      if (message.media) {
        const ids = message.media.chunkIds?.length
          ? message.media.chunkIds
          : [message.media.mediaId];
        ids.forEach((cid) => {
          void removeEncryptedMediaLocal(cid).catch(() => undefined);
        });
      }
      void broadcastEvent("msg-delete", { id: message.id });

      try {
        await deleteMessageOnServer(
          activeSecret.code,
          message.id,
          message.media?.mediaId
        );
        if (message.media?.chunkIds?.length) {
          void deleteAttachmentMediaOnServer(activeSecret.code, message.media);
        }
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

  const markViewOnceConsumed = useCallback(
    async (message: ChatMessage) => {
      const activeSecret = secretRef.current;
      const activeProfile = profileRef.current;
      if (
        !activeSecret ||
        !activeProfile ||
        !message.media?.viewOnce ||
        message.viewedOnceAt
      ) {
        return;
      }
      const viewedAt = Date.now();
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
    },
    [broadcastEvent, commitMessages]
  );

  const closeViewOncePreview = useCallback(() => {
    setViewOncePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handlePreviewImage = useCallback(
    (url: string, attachment?: MediaAttachment) => {
      setPreviewImage({
        url,
        mime: attachment?.mime,
        mediaId: attachment?.mediaId,
      });
    },
    []
  );

  const lightboxItems = useMemo<LightboxItem[]>(() => {
    const items: LightboxItem[] = [];
    for (const m of messages) {
      if (
        m.msgType === "image" &&
        m.media &&
        !m.media.viewOnce &&
        !m.viewedOnceAt
      ) {
        items.push({
          id: m.id,
          media: m.media,
          caption: m.text || undefined,
          createdAt: m.createdAt,
        });
      }
    }
    return items;
  }, [messages]);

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
      autoRetryCountRef.current.delete(message.id);
      await commitMessages(
        (prev) =>
          prev.map((m) =>
            m.id === message.id ? { ...m, status: "sending" } : m
          ),
        "debounced"
      );

      activeSendStartedAtRef.current.set(message.id, Date.now());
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
          // Fresh mediaId guarantees no late duplicate upload can overwrite with a mismatched IV
          const attachment = await uploadEncryptedImage(
            activeSecret.code,
            compressed.bytes,
            compressed.mime,
            compressed.width,
            compressed.height,
            Boolean(message.media.viewOnce)
          );
          const prevPreview = mediaUrlCacheRef.current.get(message.media.mediaId);
          if (prevPreview && !attachment.viewOnce) {
            cacheMediaUrl(attachment.mediaId, prevPreview);
          }
          targetToSend = { ...message, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) =>
              m.id === message.id ? { ...m, media: attachment } : m
            )
          );
        } else if (
          message.msgType === "video" &&
          message.media &&
          !message.media.iv
        ) {
          const pendingFile = pendingUploadFilesRef.current.get(message.id);
          if (!pendingFile) {
            throw new Error("Original video file unavailable");
          }
          const plainBytes = new Uint8Array(await pendingFile.arrayBuffer());
          const attachment = await uploadEncryptedVideo(
            activeSecret.code,
            plainBytes,
            pendingFile.type || "video/mp4",
            message.media.durationSec || 0,
            message.media.width,
            message.media.height,
            undefined,
            undefined,
            {
              isRound: message.media.isRound,
              viewOnce: message.media.viewOnce,
            }
          );
          const prevPreview = mediaUrlCacheRef.current.get(message.media.mediaId);
          if (prevPreview && !attachment.viewOnce) {
            cacheMediaUrl(attachment.mediaId, prevPreview);
          }
          targetToSend = { ...message, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) =>
              m.id === message.id ? { ...m, media: attachment } : m
            )
          );
        } else if (
          message.msgType === "file" &&
          message.media &&
          !message.media.iv
        ) {
          const pendingFile = pendingUploadFilesRef.current.get(message.id);
          if (!pendingFile) {
            throw new Error("Original file unavailable");
          }
          const plainBytes = new Uint8Array(await pendingFile.arrayBuffer());
          const attachment = await uploadEncryptedFile(
            activeSecret.code,
            plainBytes,
            pendingFile.type || "application/octet-stream",
            pendingFile.name || message.media.fileName || "shared-file",
            undefined,
            undefined
          );
          targetToSend = { ...message, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) =>
              m.id === message.id ? { ...m, media: attachment } : m
            )
          );
        } else if (
          message.msgType === "audio" &&
          message.media &&
          !message.media.iv
        ) {
          const pendingAudio = pendingUploadAudioRef.current.get(message.id);
          if (!pendingAudio) {
            throw new Error("Original voice note unavailable");
          }
          const attachment = await uploadEncryptedAudio(
            activeSecret.code,
            pendingAudio.bytes,
            pendingAudio.mime,
            pendingAudio.durationSec,
            pendingAudio.viewOnce
          );
          targetToSend = { ...message, media: attachment };
          await commitMessages((prev) =>
            prev.map((m) =>
              m.id === message.id ? { ...m, media: attachment } : m
            )
          );
        }

        const row = await buildEncryptedMessageRow(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname
        );
        await sendEncryptedMessage(
          activeSecret.code,
          targetToSend,
          activeProfile.nickname,
          row
        );
        void broadcastEncryptedRow(row);
        activeSendStartedAtRef.current.delete(message.id);
        pendingUploadFilesRef.current.delete(message.id);
        pendingUploadAudioRef.current.delete(message.id);
        autoRetryCountRef.current.delete(message.id);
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
        activeSendStartedAtRef.current.delete(message.id);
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
    [broadcastEncryptedRow, cacheMediaUrl, commitMessages, showTempNotice]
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
    pickingMediaSinceRef.current = Date.now();
  }, []);

  const handleMediaPickerClose = useCallback(() => {
    pickingMediaRef.current = false;
    pickingMediaSinceRef.current = 0;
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

  function selectChatWallpaper(wallpaper: ChatWallpaperPreset) {
    if (!profile) return;
    if (wallpaper === "custom" && !customWallpaperUrl) {
      handleMediaPickerOpen();
      wallpaperFileInputRef.current?.click();
      return;
    }
    const nextPrefs = { ...prefs, chatWallpaper: wallpaper };
    setPrefs(nextPrefs);
    saveRoomPrefs(profile.roomFingerprint, nextPrefs);
  }

  async function handleCustomWallpaperPick(file: File | null) {
    handleMediaPickerClose();
    if (!file || !profile) return;
    try {
      const compressed = await compressImageForEncryption(file, 1080, 0.78);
      const blob = new Blob([compressed.bytes as BlobPart], {
        type: compressed.mime || "image/jpeg",
      });
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image"));
        reader.readAsDataURL(blob);
      });
      if (!dataUrl.startsWith("data:image/")) {
        showTempNotice("Could not load that image.", 2000);
        return;
      }
      const saved = saveCustomWallpaper(profile.roomFingerprint, dataUrl);
      if (!saved) {
        showTempNotice("Photo is too large for local storage.", 2400);
        return;
      }
      setCustomWallpaperUrl(dataUrl);
      const nextPrefs: RoomPrefs = {
        ...prefs,
        chatWallpaper: "custom",
        customWallpaperOpacity: prefs.customWallpaperOpacity ?? 0.45,
        customWallpaperBlur: prefs.customWallpaperBlur ?? 0,
      };
      setPrefs(nextPrefs);
      saveRoomPrefs(profile.roomFingerprint, nextPrefs);
      showTempNotice("Wallpaper updated", 1500);
    } catch {
      showTempNotice("Could not set wallpaper photo.", 2000);
    }
  }

  async function handleAvatarPick(file: File | null) {
    handleMediaPickerClose();
    if (!file || !profile) return;
    try {
      const dataUrl = await compressAvatarDataUrl(file);
      if (!dataUrl.startsWith("data:image/")) {
        showTempNotice("Could not load that image.", 2000);
        return;
      }
      const role = profile.role;
      updateRomanticMeta((prev) => ({
        ...prev,
        avatars: {
          ...(prev.avatars || {}),
          [role]: dataUrl,
        },
      }));
      showTempNotice("Profile photo updated", 1500);
    } catch {
      showTempNotice("Could not update profile photo.", 2000);
    }
  }

  function handleRemoveCustomWallpaper() {
    if (!profile) return;
    removeCustomWallpaper(profile.roomFingerprint);
    setCustomWallpaperUrl(null);
    if (prefs.chatWallpaper === "custom") {
      const nextPrefs: RoomPrefs = { ...prefs, chatWallpaper: "as-doodle" };
      setPrefs(nextPrefs);
      saveRoomPrefs(profile.roomFingerprint, nextPrefs);
    }
    showTempNotice("Wallpaper photo removed", 1500);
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
    setConfirmResetOpen(false);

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

  const sharedMediaCount = useMemo(
    () =>
      messages.filter(
        (m) =>
          (m.msgType === "image" || m.msgType === "video") &&
          Boolean(m.media) &&
          !m.media?.viewOnce
      ).length,
    [messages]
  );

  const chatTheme = useMemo(
    () => getChatTheme(prefs.chatTheme),
    [prefs.chatTheme]
  );
  const isUnlockedWorkspace =
    Boolean(secret && profile) &&
    (screen === "chat" || screen === "profile" || screen === "settings");
  const shell = isUnlockedWorkspace
    ? `${dark ? chatTheme.darkBg : chatTheme.lightBg} ${
        dark ? "text-[#f0ebe2]" : "text-[#24211b]"
      }`
    : dark
    ? "bg-[#171816] text-[#f0ebe2]"
    : "bg-[#f3efe8] text-[#24211b]";
  const panel = isUnlockedWorkspace
    ? dark
      ? chatTheme.panelDark
      : chatTheme.panelLight
    : dark
    ? "bg-[#222320]/90 border-[#343530]"
    : "bg-[#fffdf9]/90 border-[#e4dbce]";
  const muted = dark ? "text-[#a49f94]" : "text-[#7d7567]";
  const field = dark
    ? "bg-[#2c2d29] border-[#3d3e38] text-[#f0ebe2] placeholder:text-[#7f7b72]"
    : "bg-[#f5f0e7] border-[#e2d9cb] text-[#24211b] placeholder:text-[#9c9385]";

  const partnerDisplay =
    prefs.partnerNickname?.trim() || partnerName || "Our little space";
  const partnerRole: "A" | "B" = profile?.role === "A" ? "B" : "A";
  const myAvatar = profile ? romanticMeta.avatars?.[profile.role] || null : null;
  const partnerAvatar = romanticMeta.avatars?.[partnerRole] || null;
  const partnerBio = romanticMeta.bios?.[partnerRole] || "";
  const myBioSynced = profile ? romanticMeta.bios?.[profile.role] || "" : "";
  const disappearBadge = formatDisappearBadge(prefs.disappearAfterSec);
  const isFixedViewport = isUnlockedWorkspace || screen === "fake-ai";
  const containerMaxWidth = isUnlockedWorkspace
    ? "max-w-[920px]"
    : screen === "home"
    ? "max-w-[1060px]"
    : screen === "decoy-notes"
    ? "max-w-[960px]"
    : screen === "fake-ai"
    ? "max-w-[820px]"
    : "max-w-[560px]";

  const daysTogether = useMemo(
    () => getDaysTogether(romanticMeta.togetherSince),
    [romanticMeta.togetherSince]
  );
  const milestoneCountdown = useMemo(
    () => formatMilestoneCountdown(romanticMeta.milestoneDate),
    [romanticMeta.milestoneDate]
  );

  const renderToggleSwitch = (
    checked: boolean,
    onToggle: () => void,
    label: string,
    disabled = false
  ) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5a5345]/40 disabled:opacity-50 ${
        checked
          ? chatTheme.accentBg
          : dark
          ? "bg-[#383933]"
          : "bg-[#d8cfc0]"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );

  const renderSpaceTabs = () => (
    <div
      role="tablist"
      aria-label="Settings sections"
      className={`grid grid-cols-3 gap-1 rounded-2xl p-1 ${
        dark ? "bg-[#171816]/90" : "bg-[#ede7dc]/90"
      }`}
    >
      {(
        [
          { id: "themes", label: "Personalize", icon: Palette },
          { id: "privacy", label: "Privacy", icon: Shield },
          { id: "info", label: "Account", icon: ShieldCheck },
        ] as const
      ).map((t) => {
        const active = settingsTab === t.id;
        const Icon = t.icon;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setSettingsTab(t.id)}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150 ${
              active
                ? dark
                  ? "bg-[#2f302b] text-[#f5f0e7] shadow-sm"
                  : "bg-white text-[#24211b] shadow-sm"
                : `${muted} hover:text-current`
            }`}
          >
            <Icon size={14} />
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );

  const renderSpaceInspectorBody = () => {
    if (!secret || !profile) return null;
    return (
      <div className="space-y-3.5">
        {settingsTab === "info" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void refreshMessages(true);
                  showTempNotice("Syncing messages…", 1800);
                }}
                className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left transition-colors ${panel} ${
                  dark ? "hover:bg-[#2c2d29]" : "hover:bg-[#f7f2ea]"
                }`}
              >
                {online ? (
                  <Wifi size={17} className={`shrink-0 ${chatTheme.accentText}`} />
                ) : (
                  <WifiOff size={17} className="shrink-0 text-amber-500" />
                )}
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">Sync now</span>
                  <span className={`block truncate text-[11px] ${muted}`}>
                    {syncing ? "Syncing…" : online ? "Connected" : "Offline"}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => void lockSpace()}
                className={`flex items-center gap-2.5 rounded-2xl border p-3.5 text-left transition-colors ${panel} ${
                  dark ? "hover:bg-[#2c2d29]" : "hover:bg-[#f7f2ea]"
                }`}
              >
                <LockKeyhole size={17} className={`shrink-0 ${chatTheme.accentText}`} />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">Lock chat</span>
                  <span className={`block truncate text-[11px] ${muted}`}>
                    Back to journal
                  </span>
                </span>
              </button>
            </div>

            {notice && (
              <p className={`text-center text-xs ${muted}`}>{notice}</p>
            )}

            <InstallAppCard
              dark={dark}
              panelClass={panel}
              mutedClass={muted}
              accentBg={chatTheme.accentBg}
              onStatusNotice={(msg) => showTempNotice(msg, 2400)}
            />

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className={`text-xs ${muted}`}>Connected room</p>
                  <p className="mt-1 font-mono text-sm font-medium tracking-wider tabular-nums">
                    {fingerprint}
                  </p>
                  <p className={`mt-1.5 text-xs ${muted}`}>
                    {profile.role === "A"
                      ? "Device A · Creator"
                      : "Device B · Partner"}
                  </p>
                </div>
                <ShieldCheck size={20} className={`shrink-0 ${chatTheme.accentText}`} />
              </div>
              {roomStatus && (
                <div
                  className={`mt-3 flex items-center justify-between gap-2 rounded-2xl p-3 text-xs ${
                    dark ? "bg-[#171816]" : "bg-[#f3eee5]"
                  }`}
                >
                  <span>
                    {roomStatus.sealed
                      ? "Locked to 2 devices"
                      : "Open for partner"}
                  </span>
                  <button
                    type="button"
                    onClick={() => void toggleRoomSeal()}
                    className="whitespace-nowrap font-medium underline underline-offset-2"
                  >
                    {roomStatus.sealed ? "Allow re-link" : "Seal now"}
                  </button>
                </div>
              )}
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <p className="text-sm font-semibold">Invitation code</p>
              <p className={`mt-1 text-xs ${muted}`}>
                Keep this code private between the two of you.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCode(!showCode)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                    dark
                      ? "border-[#3c3d37] hover:bg-white/5"
                      : "border-[#dcd3c5] hover:bg-black/5"
                  }`}
                >
                  {showCode ? "Hide code" : "Reveal code"}
                </button>
                <button
                  type="button"
                  onClick={() => void copyCode()}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-white transition active:scale-95 ${chatTheme.accentBg}`}
                >
                  <Copy size={13} /> Copy
                </button>
              </div>
              {showCode && (
                <div
                  className={`mt-3 break-all rounded-2xl p-3 font-mono text-xs tracking-wide ${
                    dark ? "bg-[#171816]" : "bg-[#f3eee5]"
                  }`}
                >
                  {secret.code}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className={`flex w-full items-center gap-3 rounded-3xl border p-4 text-left text-red-500 transition-colors ${
                dark
                  ? "border-red-500/25 bg-red-950/15 hover:bg-red-950/30"
                  : "border-red-200 bg-red-50/60 hover:bg-red-50"
              }`}
            >
              <Trash2 size={18} className="shrink-0" />
              <span>
                <span className="block text-sm font-medium">
                  Remove local space
                </span>
                <span className="text-xs opacity-75">
                  Delete this device&apos;s local keys and history.
                </span>
              </span>
            </button>
          </div>
        )}

        {settingsTab === "themes" && (
          <div className="space-y-3.5">
            <div className={`rounded-3xl border p-4 ${panel}`}>
              <p className="text-sm font-semibold">Your profile</p>
              <p className={`mt-1 text-xs ${muted}`}>
                Your photo and bio sync privately with your partner.
              </p>
              <input
                ref={avatarFileInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const input = e.target;
                  const raw = input.files?.[0] || null;
                  if (!raw) {
                    input.value = "";
                    handleMediaPickerClose();
                    return;
                  }
                  let fileToUse: File = raw;
                  try {
                    const buf = await raw.arrayBuffer();
                    if (buf.byteLength > 0) {
                      fileToUse = new File([buf], raw.name || "avatar.jpg", {
                        type: raw.type || "image/jpeg",
                        lastModified: raw.lastModified || Date.now(),
                      });
                    }
                  } catch {
                    showTempNotice("Your phone blocked reading that photo.", 2800);
                    input.value = "";
                    handleMediaPickerClose();
                    return;
                  }
                  input.value = "";
                  void handleAvatarPick(fileToUse);
                }}
              />
              <div className="mt-3 flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    handleMediaPickerOpen();
                    avatarFileInputRef.current?.click();
                  }}
                  aria-label="Choose profile photo"
                  className={`relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 transition active:scale-95 ${
                    dark ? "ring-white/15" : "ring-black/10"
                  } ${chatTheme.avatarBg} ${chatTheme.avatarText}`}
                >
                  {myAvatar ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={myAvatar}
                      alt="Your profile photo"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Heart size={22} />
                  )}
                </button>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleMediaPickerOpen();
                        avatarFileInputRef.current?.click();
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                        dark
                          ? "border-[#3f403a] bg-white/[0.06] hover:bg-white/12"
                          : "border-[#dfd7c9] bg-[#f5f0e7] hover:bg-[#ebe3d4]"
                      }`}
                    >
                      {myAvatar ? "Change photo" : "Add photo"}
                    </button>
                    {myAvatar && profile && (
                      <button
                        type="button"
                        onClick={() => {
                          const role = profile.role;
                          updateRomanticMeta((prev) => {
                            const nextAvatars = { ...(prev.avatars || {}) };
                            delete nextAvatars[role];
                            return { ...prev, avatars: nextAvatars };
                          });
                          showTempNotice("Profile photo removed", 1500);
                        }}
                        className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-red-500 transition hover:bg-red-500/10"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={100}
                    value={myBioSynced}
                    onChange={(e) => {
                      if (!profile) return;
                      const role = profile.role;
                      const val = e.target.value;
                      updateRomanticMeta((prev) => ({
                        ...prev,
                        bios: {
                          ...(prev.bios || {}),
                          [role]: val,
                        },
                      }));
                    }}
                    placeholder="Short bio shown on your profile…"
                    className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                  />
                </div>
              </div>
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <p className="text-sm font-semibold">Custom nickname</p>
              <p className={`mt-1 text-xs ${muted}`}>
                Personalize how your partner appears across this device.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className={`mb-1 block text-[11px] font-medium ${muted}`}>
                    Partner nickname
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={prefs.partnerNickname || ""}
                    onChange={(e) =>
                      updatePushDisguise({ partnerNickname: e.target.value })
                    }
                    placeholder={partnerName || "e.g. My favorite person"}
                    className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                  />
                </div>
                <div>
                  <label className={`mb-1 block text-[11px] font-medium ${muted}`}>
                    Private note (this device only)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={prefs.myBio || ""}
                    onChange={(e) =>
                      updatePushDisguise({ myBio: e.target.value })
                    }
                    placeholder="Saved quietly on this device"
                    className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                  />
                </div>
              </div>
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Chat sound</p>
                  <p className={`mt-0.5 text-xs ${muted}`}>
                    Gentle tones for messages, gestures, and calls.
                  </p>
                </div>
                {renderToggleSwitch(
                  prefs.chatSoundEnabled !== false,
                  () => {
                    const next = prefs.chatSoundEnabled === false;
                    updatePushDisguise({ chatSoundEnabled: next });
                    if (next) {
                      playGentleSound(
                        prefs.notificationSound === "none"
                          ? "chime"
                          : prefs.notificationSound || "chime"
                      );
                    }
                  },
                  "Toggle chat sound"
                )}
              </div>

              {prefs.chatSoundEnabled !== false && (
                <div className="mt-3.5 space-y-3">
                  <div
                    className={`grid grid-cols-4 gap-1 rounded-xl p-1 ${
                      dark ? "bg-[#171816]" : "bg-[#f1ece3]"
                    }`}
                  >
                    {(
                      [
                        { id: "chime", label: "Chime" },
                        { id: "bell", label: "Bell" },
                        { id: "pop", label: "Pop" },
                        { id: "droplet", label: "Drop" },
                      ] as Array<{ id: NotificationSoundPreset; label: string }>
                    ).map((s) => {
                      const active =
                        (prefs.notificationSound === "none"
                          ? "chime"
                          : prefs.notificationSound || "chime") === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            updatePushDisguise({
                              notificationSound: s.id,
                              chatSoundEnabled: true,
                            });
                            playGentleSound(s.id);
                          }}
                          className={`whitespace-nowrap rounded-lg px-2 py-2 text-xs font-medium transition ${
                            active
                              ? dark
                                ? "bg-[#31322d] text-white shadow-sm"
                                : "bg-white text-[#24211b] shadow-sm"
                              : muted
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div>
                      <p className="text-xs font-medium">Send pop sound</p>
                      <p className={`text-[11px] ${muted}`}>
                        Soft click when your message sends
                      </p>
                    </div>
                    {renderToggleSwitch(
                      prefs.sendSoundEnabled !== false,
                      () =>
                        updatePushDisguise({
                          sendSoundEnabled: prefs.sendSoundEnabled === false,
                        }),
                      "Toggle send sound"
                    )}
                  </div>
                </div>
              )}

              <div
                className={`mt-3 flex items-center justify-between gap-3 border-t pt-3 ${
                  dark ? "border-white/10" : "border-black/10"
                }`}
              >
                <div>
                  <p className="text-xs font-medium">Haptic feedback</p>
                  <p className={`text-[11px] ${muted}`}>
                    Subtle vibration on supported phones
                  </p>
                </div>
                {renderToggleSwitch(
                  prefs.hapticsEnabled !== false,
                  () =>
                    updatePushDisguise({
                      hapticsEnabled: prefs.hapticsEnabled === false,
                    }),
                  "Toggle haptics"
                )}
              </div>
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Appearance</p>
                  <p className={`mt-0.5 text-xs ${muted}`}>
                    Switch light or dark mode and text size.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !dark;
                    setDark(next);
                    saveThemeDark(next);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    dark
                      ? "border-white/15 bg-white/10 text-white"
                      : "border-black/10 bg-[#f4eee4] text-[#24211b]"
                  }`}
                >
                  {dark ? <Sun size={14} /> : <Moon size={14} />}
                  <span>{dark ? "Dark" : "Light"}</span>
                </button>
              </div>
              <div
                className={`mt-3 grid grid-cols-3 gap-1 rounded-xl p-1 ${
                  dark ? "bg-[#171816]" : "bg-[#f1ece3]"
                }`}
              >
                {(
                  [
                    { id: "compact", label: "Compact" },
                    { id: "normal", label: "Default" },
                    { id: "cozy", label: "Cozy" },
                  ] as Array<{ id: ChatFontSize; label: string }>
                ).map((fs) => {
                  const active = (prefs.fontSize || "normal") === fs.id;
                  return (
                    <button
                      key={fs.id}
                      type="button"
                      onClick={() => updatePushDisguise({ fontSize: fs.id })}
                      className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                        active
                          ? dark
                            ? "bg-[#31322d] text-white shadow-sm"
                            : "bg-white text-[#24211b] shadow-sm"
                          : muted
                      }`}
                    >
                      {fs.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              className={`relative space-y-2.5 overflow-hidden rounded-3xl border p-4 ${panel}`}
            >
              <ChatWallpaper
                dark={dark}
                variant={prefs.chatWallpaper}
                customUrl={customWallpaperUrl}
                customOpacity={prefs.customWallpaperOpacity ?? 0.45}
                customBlur={prefs.customWallpaperBlur ?? 0}
              />
              <div className="relative z-10 space-y-2">
                <p className={`text-[11px] font-medium ${muted}`}>
                  Live preview
                </p>
                <div className="flex justify-start">
                  <span
                    className={`rounded-[18px] rounded-bl-md px-3.5 py-2 text-xs shadow-sm ${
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
                    className={`rounded-[18px] rounded-br-md px-3.5 py-2 text-xs shadow-sm ${
                      dark ? chatTheme.myBubbleDark : chatTheme.myBubbleLight
                    }`}
                  >
                    Always right here ❤️
                  </span>
                </div>
              </div>
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <p className="text-sm font-semibold">Chat wallpaper</p>
              <input
                ref={wallpaperFileInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={async (e) => {
                  const input = e.target;
                  const raw = input.files?.[0] || null;
                  if (!raw) {
                    input.value = "";
                    handleMediaPickerClose();
                    return;
                  }
                  let fileToUse: File = raw;
                  try {
                    const buf = await raw.arrayBuffer();
                    if (buf.byteLength > 0) {
                      fileToUse = new File([buf], raw.name || "wallpaper.jpg", {
                        type: raw.type || "image/jpeg",
                        lastModified: raw.lastModified || Date.now(),
                      });
                    }
                  } catch {
                    showTempNotice("Your phone blocked reading that photo.", 2800);
                    input.value = "";
                    handleMediaPickerClose();
                    return;
                  }
                  input.value = "";
                  void handleCustomWallpaperPick(fileToUse);
                }}
              />
              <div
                className={`mt-3 grid grid-cols-3 gap-1 rounded-xl p-1 sm:grid-cols-5 ${
                  dark ? "bg-[#171816]" : "bg-[#f1ece3]"
                }`}
              >
                {(
                  [
                    { id: "as-doodle", label: "Doodle" },
                    { id: "dots", label: "Dots" },
                    { id: "glow", label: "Glow" },
                    { id: "none", label: "Plain" },
                    { id: "custom", label: "Photo" },
                  ] as const
                ).map((w) => {
                  const active = (prefs.chatWallpaper || "as-doodle") === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => selectChatWallpaper(w.id)}
                      aria-pressed={active}
                      className={`rounded-lg px-2 py-2 text-xs font-medium transition ${
                        active
                          ? dark
                            ? "bg-[#31322d] text-white shadow-sm"
                            : "bg-white text-[#24211b] shadow-sm"
                          : muted
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleMediaPickerOpen();
                    wallpaperFileInputRef.current?.click();
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98] ${
                    dark
                      ? "border-[#3c3d37] bg-white/5 hover:bg-white/10"
                      : "border-[#dfd6c8] bg-[#f7f2ea] hover:bg-[#efe8dc]"
                  }`}
                >
                  <ImageIcon size={13} />
                  <span>{customWallpaperUrl ? "Change photo" : "Choose photo"}</span>
                </button>
                {customWallpaperUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveCustomWallpaper}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-red-500 transition hover:bg-red-500/10"
                  >
                    <Trash2 size={12} />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              {customWallpaperUrl && prefs.chatWallpaper === "custom" && (
                <div className="mt-3 space-y-2.5 pt-1">
                  <label className="block">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className={muted}>Photo brightness</span>
                      <span className="font-medium tabular-nums">
                        {Math.round((prefs.customWallpaperOpacity ?? 0.45) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={90}
                      step={5}
                      value={Math.round((prefs.customWallpaperOpacity ?? 0.45) * 100)}
                      onChange={(e) => {
                        const val = Number(e.target.value) / 100;
                        updatePushDisguise({ customWallpaperOpacity: val });
                      }}
                      className="h-1.5 w-full cursor-pointer accent-stone-600 dark:accent-stone-300"
                    />
                  </label>
                  <label className="block">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className={muted}>Soft blur</span>
                      <span className="font-medium tabular-nums">
                        {prefs.customWallpaperBlur ?? 0}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={1}
                      value={prefs.customWallpaperBlur ?? 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updatePushDisguise({ customWallpaperBlur: val });
                      }}
                      className="h-1.5 w-full cursor-pointer accent-stone-600 dark:accent-stone-300"
                    />
                  </label>
                </div>
              )}
              <p className={`mt-2 text-[11px] ${muted}`}>
                Wallpaper photo stays privately on this device only.
              </p>
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Color theme</p>
                <span className={`text-xs font-medium ${chatTheme.accentText}`}>
                  {chatTheme.name}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {CHAT_THEMES.map((t) => {
                  const selected = chatTheme.id === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => selectChatTheme(t.id)}
                      aria-pressed={selected}
                      className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-xs transition-all active:scale-[0.98] ${
                        selected
                          ? dark
                            ? "border-[#e6dccb] bg-white/10 font-semibold"
                            : "border-[#24211b] bg-[#f4eee4] font-semibold"
                          : dark
                          ? "border-[#363732] hover:bg-white/[0.04]"
                          : "border-[#e6ded2] hover:bg-[#f7f2ea]"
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

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <p className="text-sm font-semibold">Together since</p>
              <p className={`mt-0.5 text-xs ${muted}`}>
                Optional — displays your day count quietly in the header.
              </p>
              <input
                type="date"
                value={romanticMeta.togetherSince || ""}
                onChange={(e) =>
                  updateRomanticMeta((prev) => ({
                    ...prev,
                    togetherSince: e.target.value,
                    updatedAt: Date.now(),
                  }))
                }
                className={`mt-2.5 w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
              />
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Enter sends message</p>
                  <p className={`mt-0.5 text-xs ${muted}`}>
                    Off by default — Enter starts a new line. Ctrl/Cmd + Enter still sends.
                  </p>
                </div>
                {renderToggleSwitch(
                  Boolean(prefs.enterToSend),
                  () =>
                    updatePushDisguise({
                      enterToSend: !prefs.enterToSend,
                    }),
                  "Toggle Enter sends message"
                )}
              </div>
            </div>
          </div>
        )}

        {settingsTab === "privacy" && (
          <div className="space-y-3.5">
            <div className={`rounded-3xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Notifications</p>
                  <p className={`mt-0.5 text-xs ${muted}`}>
                    Never reveals text or sender details.
                  </p>
                </div>
                {renderToggleSwitch(
                  Boolean(prefs.notificationsEnabled),
                  () => void toggleNotifications(),
                  "Toggle notifications",
                  notifBusy
                )}
              </div>

              <div
                className={`mt-3 space-y-1.5 rounded-2xl p-3 text-[11px] leading-relaxed ${
                  dark ? "bg-[#171816]" : "bg-[#f3eee5]"
                }`}
              >
                <p className="flex items-center justify-between gap-2">
                  <span className={muted}>Open-tab alerts</span>
                  <span className="font-medium">
                    {notifPermission === "unsupported"
                      ? "Unsupported"
                      : notifPermission === "denied"
                      ? "Blocked"
                      : prefs.notificationsEnabled
                      ? "Active"
                      : "Off"}
                  </span>
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className={muted}>Web Push</span>
                  <span className="font-medium">
                    {pushConfig.pushConfigured
                      ? pushActive
                        ? "Subscribed"
                        : platformInfo.supportsPush
                        ? "Ready"
                        : "Unavailable"
                      : "No VAPID keys"}
                  </span>
                </p>
                {platformInfo.isIos && !platformInfo.isStandalone && (
                  <p className="pt-1 text-amber-600 dark:text-amber-400">
                    On iOS, add to Home Screen first (Share → Add to Home Screen).
                  </p>
                )}
              </div>

              {/* Lock screen notification cover preview */}
              <div className={`mt-4 border-t pt-3.5 ${dark ? "border-white/10" : "border-black/10"}`}>
                <p className="text-xs font-semibold">Lock-screen cover wording</p>
                <div
                  className={`mt-2 flex items-center gap-3 rounded-2xl border p-3 ${
                    dark
                      ? "border-[#363732] bg-[#181917]"
                      : "border-[#e6ded2] bg-white"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      dark ? "bg-[#2c2d29] text-[#d5cab6]" : "bg-[#efe9de] text-[#5a5345]"
                    }`}
                  >
                    <BookOpen size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">
                      {resolvePushCover(prefs).title}
                    </p>
                    <p className={`truncate text-[11px] ${muted}`}>
                      {resolvePushCover(prefs).body}
                    </p>
                  </div>
                  <span className={`shrink-0 text-[10px] ${muted}`}>now</span>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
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
                            ? "border border-[#3a3b35] bg-[#2c2d29]"
                            : "border border-[#dfd7c9] bg-[#f5f0e7]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                {prefs.pushDisguisePreset === "custom" && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2">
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

            <PermissionsCard
              dark={dark}
              panelClass={panel}
              mutedClass={muted}
              accentBg={chatTheme.accentBg}
              onNotificationsGranted={() => {
                setNotifPermission("granted");
              }}
              onStatusNotice={(msg) => showTempNotice(msg, 2600)}
              onPickerStart={handleMediaPickerOpen}
              onPickerEnd={handleMediaPickerClose}
            />

            <SecurityLockCard
              dark={dark}
              panelClass={panel}
              mutedClass={muted}
              accentBg={chatTheme.accentBg}
              shakeEnabled={shakeToLockEnabled}
              shakeSensitivity={shakeSensitivity}
              biometricEnabled={biometricEnabled}
              onShakeChange={(enabled) => {
                setShakeToLockEnabled(enabled);
                saveShakeToLockEnabled(enabled);
              }}
              onShakeSensitivityChange={(val) => {
                setShakeSensitivity(val);
                saveShakeSensitivity(val);
              }}
              onBiometricChange={(enabled) => {
                setBiometricEnabled(enabled);
              }}
              onStatusNotice={(msg) => showTempNotice(msg, 2800)}
            />

            <PhoneCheckCard
              dark={dark}
              panelClass={panel}
              mutedClass={muted}
              accentBg={chatTheme.accentBg}
            />

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Timer size={15} /> Disappearing messages
              </p>
              <p className={`mt-1 text-xs ${muted}`}>
                Auto-delete new messages on both phones after this time.
              </p>
              <div
                className={`mt-3 grid grid-cols-3 gap-1 rounded-xl p-1 ${
                  dark ? "bg-[#171816]" : "bg-[#f1ece3]"
                }`}
              >
                {[
                  { sec: 0, label: "Off" },
                  { sec: 86400, label: "24 hours" },
                  { sec: 604800, label: "7 days" },
                ].map((opt) => {
                  const active = (prefs.disappearAfterSec || 0) === opt.sec;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => selectDisappearTimer(opt.sec)}
                      className={`rounded-lg px-2 py-2 text-xs font-medium transition ${
                        active
                          ? dark
                            ? "bg-[#31322d] text-white shadow-sm"
                            : "bg-white text-[#24211b] shadow-sm"
                          : muted
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`rounded-3xl border p-4 ${panel}`}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Auto-lock on hide</p>
                  <p className={`mt-0.5 text-xs ${muted}`}>
                    Returns to journal when you switch apps.
                  </p>
                </div>
                {renderToggleSwitch(
                  Boolean(prefs.autoLockOnHide),
                  toggleAutoLockOnHide,
                  "Toggle auto-lock on hide"
                )}
              </div>
            </div>

            <div className={`space-y-4 rounded-3xl border p-4 ${panel}`}>
              <div>
                <p className="text-sm font-semibold">
                  PINs, Decoy Notes &amp; Fake AI
                </p>
                <p className={`mt-1 text-xs leading-relaxed ${muted}`}>
                  Gesture unlock: tap the sparkle icon 3 times, then hold the
                  top-left book icon for 1 second.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium">
                    Hard gesture unlock (no PIN)
                  </span>
                  {renderToggleSwitch(
                    Boolean(disguiseConfig.gestureUnlockEnabled),
                    () =>
                      updateDisguise({
                        gestureUnlockEnabled: !disguiseConfig.gestureUnlockEnabled,
                      }),
                    "Toggle gesture unlock"
                  )}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium">
                    Wrong PIN opens decoy notes
                  </span>
                  {renderToggleSwitch(
                    Boolean(disguiseConfig.anyWrongPinOpensDecoy),
                    () =>
                      updateDisguise({
                        anyWrongPinOpensDecoy: !disguiseConfig.anyWrongPinOpensDecoy,
                      }),
                    "Toggle decoy on wrong PIN"
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className={`mb-1 block text-[10px] font-medium ${muted}`}>
                    Real PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newRealPin}
                    onChange={(e) =>
                      setNewRealPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="••••"
                    className={`w-full rounded-xl border px-2 py-2 text-center font-mono text-sm tracking-widest outline-none ${field}`}
                  />
                </div>
                <div>
                  <label className={`mb-1 block text-[10px] font-medium ${muted}`}>
                    Decoy {disguiseConfig.decoyPinHash ? "· set" : ""}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newDecoyPin}
                    onChange={(e) =>
                      setNewDecoyPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="••••"
                    className={`w-full rounded-xl border px-2 py-2 text-center font-mono text-sm tracking-widest outline-none ${field}`}
                  />
                </div>
                <div>
                  <label className={`mb-1 block text-[10px] font-medium ${muted}`}>
                    Fake AI {disguiseConfig.fakeAiPinHash ? "· set" : ""}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newFakeAiPin}
                    onChange={(e) =>
                      setNewFakeAiPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    placeholder="••••"
                    className={`w-full rounded-xl border px-2 py-2 text-center font-mono text-sm tracking-widest outline-none ${field}`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void saveSecurityPins()}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium text-white ${chatTheme.accentBg}`}
                >
                  Save PIN changes
                </button>
                {disguiseConfig.decoyPinHash && (
                  <button
                    type="button"
                    onClick={() => updateDisguise({ decoyPinHash: "" })}
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      dark ? "border-[#3c3d37]" : "border-[#dcd3c5]"
                    } ${muted}`}
                  >
                    Clear Decoy
                  </button>
                )}
                {disguiseConfig.fakeAiPinHash && (
                  <button
                    type="button"
                    onClick={() => updateDisguise({ fakeAiPinHash: "" })}
                    className={`rounded-xl border px-3 py-2 text-xs ${
                      dark ? "border-[#3c3d37]" : "border-[#dcd3c5]"
                    } ${muted}`}
                  >
                    Clear AI
                  </button>
                )}
              </div>
              {pinSettingsStatus && (
                <p className={`text-xs ${muted}`}>{pinSettingsStatus}</p>
              )}

              <div
                className={`space-y-2.5 rounded-2xl p-3.5 ${
                  dark ? "bg-[#171816]" : "bg-[#f3eee5]"
                }`}
              >
                <p className="text-xs font-semibold tabular-nums">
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
                    className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                  />
                  <input
                    value={decoyBodyDraft}
                    onChange={(e) => setDecoyBodyDraft(e.target.value)}
                    placeholder="Decoy note text"
                    className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${field}`}
                  />
                  <button
                    type="button"
                    onClick={addDecoyNoteFromSettings}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                      dark
                        ? "border-[#3f403a] hover:bg-white/5"
                        : "border-[#c7bdac] hover:bg-black/5"
                    }`}
                  >
                    Add decoy note
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <main
      style={
        isFixedViewport &&
        viewportHeight &&
        (viewportOffsetTop > 0 ||
          (typeof window !== "undefined" &&
            window.innerHeight - viewportHeight > 40))
          ? { height: `${viewportHeight}px`, top: `${viewportOffsetTop}px` }
          : undefined
      }
      className={`${
        isFixedViewport
          ? "fixed inset-0 flex flex-col overflow-hidden overscroll-none"
          : "min-h-[100dvh]"
      } ${shell} ${
        dark ? "ls-ambient-dark" : "ls-ambient-light"
      } transition-colors duration-200`}
    >
      {activeCall && secret && profile && (
        <CallOverlay
          code={secret.code}
          myRole={profile.role}
          partnerLabel={partnerDisplay}
          partnerAvatar={partnerAvatar}
          mode={activeCall.mode}
          callType={activeCall.callType}
          callId={activeCall.callId}
          soundEnabled={prefs.chatSoundEnabled !== false}
          initialOffer={activeCall.initialOffer}
          incomingSignals={callSignals}
          incomingReaction={callReactionState}
          onSendReaction={(emoji) => {
            void broadcastEvent("heart-pulse", {
              sentAt: Date.now(),
              callReaction: emoji,
            });
          }}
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

      {previewImage &&
        (secret &&
        previewImage.mediaId &&
        lightboxItems.some((it) => it.media.mediaId === previewImage.mediaId) ? (
          <PhotoLightbox
            code={secret.code}
            items={lightboxItems}
            initialMediaId={previewImage.mediaId}
            initialUrl={previewImage.url}
            getCachedUrl={getCachedMediaUrl}
            onCacheUrl={cacheMediaUrl}
            onSave={(url, mime) => {
              void saveImageUrlToPhone(url, mime);
            }}
            onClose={() => setPreviewImage(null)}
          />
        ) : (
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
        ))}

      {confirmResetOpen && (
        <div
          onClick={() => setConfirmResetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Remove local space confirmation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-[380px] rounded-[28px] border p-6 shadow-2xl ${panel}`}
          >
            <h2 className="font-display text-xl font-medium">
              Remove local space?
            </h2>
            <p className={`mt-2 text-xs leading-relaxed ${muted}`}>
              This permanently clears your local encryption keys and saved message
              history from this device. Your partner&apos;s device is unaffected.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className={`rounded-xl px-4 py-2 text-xs font-medium ${muted}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void resetSpace()}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-red-700 active:scale-95"
              >
                Remove space
              </button>
            </div>
          </div>
        </div>
      )}

      {updateReady && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[60] flex justify-center px-3"
        >
          <div
            className={`ls-fade-up pointer-events-auto flex items-center gap-2 rounded-full border py-1.5 pl-3.5 pr-1.5 text-xs font-medium shadow-xl backdrop-blur-xl ${
              dark
                ? "border-white/15 bg-[#222320]/95 text-[#f5efe6]"
                : "border-[#dfd7c9] bg-[#fffdf9]/95 text-[#24211b]"
            }`}
          >
            <RefreshCw size={13} className="shrink-0 opacity-75" />
            <span>New update ready</span>
            <button
              type="button"
              onClick={() => {
                const reg = swRegistrationRef.current;
                if (reg?.waiting) {
                  reg.waiting.postMessage({ type: "SKIP_WAITING" });
                }
                if (typeof caches !== "undefined") {
                  void caches
                    .keys()
                    .then((keys) =>
                      Promise.all(
                        keys
                          .filter((k) => k.startsWith("little-space-shell-"))
                          .map((k) => caches.delete(k))
                      )
                    )
                    .finally(() => window.location.reload());
                } else {
                  window.location.reload();
                }
              }}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold text-white transition active:scale-95 ${chatTheme.accentBg}`}
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setUpdateReady(false)}
              aria-label="Dismiss update notice"
              className={`flex h-6 w-6 items-center justify-center rounded-full opacity-60 transition hover:opacity-100 ${muted}`}
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      {biometricLocked && secret && profile && (
        <BiometricGate
          dark={dark}
          accentBg={chatTheme.accentBg}
          onUnlocked={() => setBiometricLocked(false)}
          onLockBack={() => void lockSpace()}
          onUsePin={
            unlockSourceRef.current === "gesture" && vault
              ? () => {
                  void lockSpace().then(() => {
                    setUnlockPin("");
                    setError("");
                    setScreen("pin");
                  });
                }
              : undefined
          }
        />
      )}

      {whatsNewOpen && !biometricLocked && (
        <WhatsNewModal
          dark={dark}
          onAccept={() => {
            try {
              localStorage.setItem(WHATS_NEW_VERSION_KEY, "1");
            } catch {
              // ignore storage errors
            }
            setWhatsNewOpen(false);
            triggerHaptic(18);
            triggerHeartShower("Developer fee accepted");
            void sendTextMessage(
              "Read v2.1 & deal accepted! I owe you: a big hug, a kiss, a voice note & a cute picture"
            );
          }}
          onSnooze={() => {
            setWhatsNewOpen(false);
          }}
        />
      )}

      <div
        className={`flex w-full flex-col transition-[max-width] duration-200 ${
          isUnlockedWorkspace && screen === "chat"
            ? "min-h-0 flex-1 overflow-hidden max-w-none px-0 pb-0 pt-0"
            : isFixedViewport
            ? `mx-auto ${containerMaxWidth} min-h-0 flex-1 overflow-hidden px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-3.5`
            : `mx-auto ${containerMaxWidth} min-h-[100dvh] px-3 pb-6 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-5 sm:pb-8 sm:pt-7`
        }`}
      >
        {!isUnlockedWorkspace && (
          <header
            className={`flex shrink-0 items-center justify-between gap-4 ${
              isFixedViewport ? "mb-3" : "mb-6 sm:mb-8"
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
              className="flex select-none items-center gap-3 rounded-2xl text-left transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5a5345]/40"
              aria-label="Little Space home"
            >
              <span
                className={`flex h-10 w-10 items-center justify-center rounded-2xl border shadow-sm transition-colors ${
                  dark
                    ? "border-[#363732] bg-[#242521] text-[#e2d8c5]"
                    : "border-[#e3dbce] bg-[#fffdf9] text-[#5a5345]"
                }`}
              >
                <BookOpen size={18} />
              </span>
              <span className="font-display text-[19px] font-medium tracking-tight whitespace-nowrap">
                little space
              </span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !dark;
                  setDark(next);
                  saveThemeDark(next);
                }}
                className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full transition-colors ${
                  dark ? "hover:bg-white/10" : "hover:bg-black/5"
                }`}
                aria-label="Toggle theme"
              >
                {dark ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            </div>
          </header>
        )}

        {/* Innocent Editorial Journal Cover — shows NO chat, NO lock box, NO setup buttons */}
        {screen === "home" && (
          <JournalCover
            dark={dark}
            panelClass={panel}
            mutedClass={muted}
            notes={notes}
            onNotesChange={(val) => {
              setNotes(val);
              localStorage.setItem("ls-journal-note", val);
            }}
            onSparkleTap={handleSparkleGestureTap}
          />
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
          <section className="ls-fade-up my-auto space-y-6">
            <div className="text-center">
              <div
                className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-[22px] border shadow-sm ${
                  dark
                    ? "border-[#3a3b35] bg-[#242521] text-[#e2d8c5]"
                    : "border-[#e3dbce] bg-[#fffdf9] text-[#5a5345]"
                }`}
              >
                <KeyRound size={22} />
              </div>
              <h1 className="font-display text-3xl font-medium tracking-tight">
                A space for two.
              </h1>
              <p className={`mt-2 text-sm ${muted}`}>
                Create a private room or join with an invitation code.
              </p>
            </div>
            <div className={`rounded-[30px] border p-6 shadow-sm backdrop-blur-xl ${panel}`}>
              <div
                className={`mb-5 grid grid-cols-2 rounded-2xl p-1 ${
                  dark ? "bg-[#171816]" : "bg-[#f1ece3]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMode("create");
                    setError("");
                  }}
                  className={`rounded-xl py-2.5 text-sm font-medium transition-all ${
                    mode === "create"
                      ? dark
                        ? "bg-[#31322d] text-white shadow-sm"
                        : "bg-white text-[#24211b] shadow-sm"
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
                  className={`rounded-xl py-2.5 text-sm font-medium transition-all ${
                    mode === "join"
                      ? dark
                        ? "bg-[#31322d] text-white shadow-sm"
                        : "bg-white text-[#24211b] shadow-sm"
                      : muted
                  }`}
                >
                  Join space
                </button>
              </div>
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                Your name
              </label>
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={24}
                placeholder="How they see you"
                className={`mb-4 w-full rounded-2xl border px-4 py-3 text-sm outline-none transition focus:border-[#9d907a] ${field}`}
              />
              {mode === "join" && (
                <>
                  <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                    Invitation code
                  </label>
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Paste the code you received"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className={`mb-4 w-full rounded-2xl border px-4 py-3 font-mono text-sm outline-none transition focus:border-[#9d907a] ${field}`}
                  />
                </>
              )}
              <label className={`mb-1.5 block text-xs font-medium ${muted}`}>
                Quick 4-digit PIN (for this device)
              </label>
              <div className="relative">
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={setupPin}
                  onChange={(e) =>
                    setSetupPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="4 digits"
                  className={`w-full rounded-2xl border px-4 py-3.5 text-center font-mono text-xl tracking-[0.6em] tabular-nums outline-none transition focus:border-[#9d907a] ${field}`}
                />
              </div>
              <div className="mt-2.5 flex justify-center gap-2.5" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-8 rounded-full transition-colors ${
                      i < setupPin.length
                        ? dark
                          ? "bg-[#e2d8c5]"
                          : "bg-[#5a5345]"
                        : dark
                        ? "bg-white/10"
                        : "bg-black/10"
                    }`}
                  />
                ))}
              </div>
              <p className={`mt-4 text-xs leading-relaxed ${muted}`}>
                Only two devices can pair into this space. Tap the top-left book
                icon 3 times on the journal cover to unlock anytime.
              </p>
              {error && <p className="mt-3 text-xs font-medium text-red-500">{error}</p>}
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  mode === "create" ? void createSpace() : void joinSpace()
                }
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5a5345] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#4e473b] active:scale-[0.99] disabled:opacity-50"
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
                className={`mt-3 w-full py-1.5 text-center text-xs transition hover:text-current ${muted}`}
              >
                Back to journal
              </button>
            </div>
          </section>
        )}

        {screen === "invite" && secret && (
          <section className="ls-fade-up my-auto space-y-6">
            <div className="text-center">
              <div
                className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[24px] border shadow-sm ${
                  dark
                    ? "border-[#3a3b35] bg-[#242521] text-rose-300"
                    : "border-[#e3dbce] bg-[#fffdf9] text-rose-500"
                }`}
              >
                <Heart size={26} className="fill-rose-500/20" />
              </div>
              <h1 className="font-display text-3xl font-medium tracking-tight">
                Your space is ready.
              </h1>
              <p className={`mx-auto mt-2 max-w-[360px] text-sm leading-relaxed ${muted}`}>
                Send this invitation code privately. Once your partner joins,
                the room locks to just the two of you.
              </p>
            </div>
            <div className={`rounded-[30px] border p-6 shadow-sm backdrop-blur-xl ${panel}`}>
              <p className={`mb-2.5 text-center text-xs font-medium ${muted}`}>
                Private invitation code
              </p>
              <div
                className={`break-all rounded-2xl px-4 py-5 text-center font-mono text-[17px] tracking-wider tabular-nums ${
                  dark ? "bg-[#171816]" : "bg-[#f3eee5]"
                }`}
              >
                {secret.code}
              </div>
              <button
                type="button"
                onClick={() => void copyCode()}
                className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium transition-colors ${
                  dark
                    ? "border-[#3d3e38] hover:bg-white/5"
                    : "border-[#cfc6b7] hover:bg-[#f4eee4]"
                }`}
              >
                <Copy size={16} /> Copy invitation code
              </button>
              {notice && (
                <p className={`mt-2.5 text-center text-xs ${muted}`}>{notice}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setScreen("chat")}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#5a5345] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#4e473b] active:scale-[0.99]"
            >
              Continue to chat
              <ChevronRight size={17} />
            </button>
          </section>
        )}

        {/* Full-Height Private Chat Workspace — No Bottom Tab Bar */}
        {isUnlockedWorkspace && secret && profile && (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {screen === "chat" && (
              <section className="flex min-h-0 flex-1 gap-3 overflow-hidden">
                {/* Primary Full-Height Conversation */}
                <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                  {/* Seamless Docked Chat Header (blends into mobile status bar) */}
                  <header
                    style={{
                      backgroundColor: dark
                        ? chatTheme.headerDarkHex
                        : chatTheme.headerLightHex,
                    }}
                    className={`relative z-30 shrink-0 border-b pt-[max(0.5rem,env(safe-area-inset-top))] pb-1.5 backdrop-blur-xl ${
                      dark ? "border-white/10" : "border-black/[0.08]"
                    }`}
                  >
                    <div className="mx-auto flex w-full max-w-[920px] items-center justify-between gap-1.5 px-2.5 sm:px-5">
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setShowLoveInMenu(false);
                        setProfileTab("media");
                        setProfileLoveOpen(false);
                        setScreen("profile");
                      }}
                      aria-label="Open profile and shared media"
                      title="Open profile"
                      className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-1.5 py-1 text-left transition-colors ${
                        dark ? "hover:bg-white/5" : "hover:bg-black/[0.03]"
                      }`}
                    >
                      <div
                        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-sm ring-2 ${
                          dark ? "ring-white/10" : "ring-white"
                        } ${chatTheme.avatarBg} ${chatTheme.avatarText}`}
                      >
                        {partnerAvatar ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={partnerAvatar}
                            alt={partnerDisplay}
                            className="h-full w-full rounded-full object-cover"
                          />
                        ) : (
                          <Heart size={15} />
                        )}
                        {partnerOnline && (
                          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                        )}
                        {disappearBadge && (
                          <span
                            title="Disappearing messages on"
                            className={`absolute -bottom-0.5 -left-0.5 flex h-4 w-4 items-center justify-center rounded-full border shadow-sm ${
                              dark
                                ? "border-[#222320] bg-amber-500 text-black"
                                : "border-white bg-amber-500 text-white"
                            }`}
                          >
                            <Timer size={9} strokeWidth={2.5} />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-display text-[15px] font-medium leading-tight tracking-tight">
                            {partnerDisplay}
                          </p>
                          {disappearBadge && (
                            <span
                              title="Disappearing messages active"
                              className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold tabular-nums ${
                                dark
                                  ? "bg-amber-400/15 text-amber-300"
                                  : "bg-amber-500/12 text-amber-800"
                              }`}
                            >
                              <Timer size={9} />
                              {disappearBadge}
                            </span>
                          )}
                          {unreadCount > 0 && (
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white ${chatTheme.accentBg}`}
                            >
                              {unreadCount}
                            </span>
                          )}
                        </div>
                        <p className={`mt-0.5 flex items-center gap-1.5 text-[11px] leading-none ${muted}`}>
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              partnerTyping
                                ? "animate-pulse bg-emerald-500"
                                : partnerOnline
                                ? "bg-emerald-500"
                                : online
                                ? "bg-stone-400"
                                : "bg-amber-500"
                            }`}
                          />
                          <span className="truncate tabular-nums">
                            {partnerTyping
                              ? "typing…"
                              : partnerOnline
                              ? `Online${daysTogether ? ` · Day ${daysTogether}` : ""}`
                              : partnerLastSeen
                              ? (void lastSeenTick, formatLastSeen(partnerLastSeen))
                              : online
                              ? syncing
                                ? "syncing…"
                                : daysTogether
                                ? `Day ${daysTogether}`
                                : sharedMediaCount > 0
                                ? `${sharedMediaCount} media`
                                : "encrypted"
                              : "offline"}
                          </span>
                        </p>
                      </div>
                    </button>

                    {/* Clean Header Actions: Lock + 3-Dots Only */}
                    <div className="relative flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          setShowLoveInMenu(false);
                          void lockSpace();
                        }}
                        className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors active:scale-90 ${
                          dark
                            ? "bg-white/[0.06] hover:bg-white/15"
                            : "bg-black/[0.04] hover:bg-black/10"
                        }`}
                        aria-label="Quick lock chat"
                        title="Quick lock"
                      >
                        <LockKeyhole size={16} />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHeaderMenuOpen((v) => {
                            if (v) setShowLoveInMenu(false);
                            return !v;
                          });
                        }}
                        className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors active:scale-90 ${
                          headerMenuOpen
                            ? dark
                              ? "bg-white/15"
                              : "bg-black/10"
                            : dark
                            ? "hover:bg-white/10"
                            : "hover:bg-black/5"
                        }`}
                        aria-label="More options"
                        aria-expanded={headerMenuOpen}
                        title="More options"
                      >
                        <MoreVertical size={18} />
                      </button>

                      {headerMenuOpen && (
                        <>
                          <div
                            aria-hidden="true"
                            onClick={() => {
                              setHeaderMenuOpen(false);
                              setShowLoveInMenu(false);
                            }}
                            className="fixed inset-0 z-30"
                          />
                          <div
                            className={`ls-menu-pop absolute right-0 top-11 z-40 w-[238px] overflow-hidden rounded-2xl border p-1.5 shadow-xl backdrop-blur-xl ${panel}`}
                          >
                            <div className="grid grid-cols-2 gap-1 p-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setHeaderMenuOpen(false);
                                  setShowLoveInMenu(false);
                                  startCall("audio");
                                }}
                                className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-medium transition active:scale-95 ${
                                  dark ? "hover:bg-white/10" : "hover:bg-[#f2ece1]"
                                }`}
                              >
                                <Phone size={17} />
                                <span>Voice call</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setHeaderMenuOpen(false);
                                  setShowLoveInMenu(false);
                                  startCall("video");
                                }}
                                className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-medium transition active:scale-95 ${
                                  dark ? "hover:bg-white/10" : "hover:bg-[#f2ece1]"
                                }`}
                              >
                                <Video size={17} />
                                <span>Video call</span>
                              </button>
                            </div>

                            <div className={`my-1 h-px ${dark ? "bg-white/10" : "bg-black/8"}`} />

                            <button
                              type="button"
                              onClick={() => setShowLoveInMenu((v) => !v)}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                                showLoveInMenu
                                  ? "bg-rose-500/12 text-rose-500"
                                  : dark
                                  ? "hover:bg-white/10"
                                  : "hover:bg-[#f2ece1]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <Heart size={15} className="fill-rose-500/25 text-rose-500" />
                                <span>Send love</span>
                              </span>
                              <ChevronRight
                                size={14}
                                className={`opacity-60 transition-transform ${
                                  showLoveInMenu ? "rotate-90" : ""
                                }`}
                              />
                            </button>

                            {showLoveInMenu && (
                              <div className="mt-1 grid grid-cols-2 gap-1 px-0.5 pb-1">
                                {LOVE_GESTURES.map((g) => (
                                  <button
                                    key={g.id}
                                    type="button"
                                    onClick={() => void sendThinkingOfYou(g.id)}
                                    className={`flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-left text-[11px] font-medium transition active:scale-95 ${
                                      dark
                                        ? "bg-white/[0.04] hover:bg-white/10"
                                        : "bg-[#f6f1e8] hover:bg-[#ebe3d4]"
                                    }`}
                                  >
                                    <span className="text-sm leading-none">{g.emoji}</span>
                                    <span className="truncate">{g.label}</span>
                                  </button>
                                ))}
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                const next = prefs.chatSoundEnabled === false;
                                updatePushDisguise({ chatSoundEnabled: next });
                                showTempNotice(
                                  next ? "Chat sound ON" : "Chat sound muted",
                                  1400
                                );
                                if (next) {
                                  playGentleSound(
                                    prefs.notificationSound === "none"
                                      ? "chime"
                                      : prefs.notificationSound || "chime"
                                  );
                                }
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                                dark ? "hover:bg-white/10" : "hover:bg-[#f2ece1]"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                {prefs.chatSoundEnabled === false ? (
                                  <VolumeX size={15} className={muted} />
                                ) : (
                                  <Volume2 size={15} />
                                )}
                                <span>Chat sound</span>
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  prefs.chatSoundEnabled === false
                                    ? dark
                                      ? "bg-white/10 text-[#a49f94]"
                                      : "bg-black/[0.06] text-[#7d7567]"
                                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                }`}
                              >
                                {prefs.chatSoundEnabled === false ? "Off" : "On"}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setHeaderMenuOpen(false);
                                setShowLoveInMenu(false);
                                setProfileTab("search");
                                setScreen("profile");
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                                dark ? "hover:bg-white/10" : "hover:bg-[#f2ece1]"
                              }`}
                            >
                              <Search size={15} />
                              <span>Search & starred</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setHeaderMenuOpen(false);
                                setShowLoveInMenu(false);
                                setScreen("settings");
                              }}
                              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                                dark ? "hover:bg-white/10" : "hover:bg-[#f2ece1]"
                              }`}
                            >
                              <Settings2 size={15} />
                              <span>Settings</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                    </div>
                  </header>

                  {(romanticMeta.pinnedMessageId || warmBanner) && (
                    <div
                      className={`shrink-0 border-b ${
                        dark ? "border-white/10 bg-black/15" : "border-black/[0.06] bg-white/60"
                      } backdrop-blur-md`}
                    >
                      <div className="mx-auto flex w-full max-w-[920px] flex-col gap-1 px-3 py-1.5 sm:px-5">
                        {warmBanner && (
                          <div
                            role="status"
                            className={`ls-fade-up flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-1 text-center text-xs font-medium ${
                              dark
                                ? "bg-rose-950/50 text-rose-200"
                                : "bg-rose-50/90 text-rose-700"
                            }`}
                          >
                            <Heart size={12} className="fill-rose-500 text-rose-500" />
                            <span>{warmBanner}</span>
                          </div>
                        )}
                        {romanticMeta.pinnedMessageId &&
                          romanticMeta.pinnedMessagePreview && (
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <button
                                type="button"
                                onClick={() => {
                                  if (romanticMeta.pinnedMessageId) {
                                    jumpToMessage(romanticMeta.pinnedMessageId);
                                  }
                                }}
                                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                              >
                                <Pin size={11} className={`shrink-0 ${chatTheme.accentText}`} />
                                <span className="truncate font-medium">
                                  {romanticMeta.pinnedMessagePreview}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateRomanticMeta(
                                    (prev) => ({
                                      ...prev,
                                      pinnedMessageId: undefined,
                                      pinnedMessagePreview: undefined,
                                      updatedAt: Date.now(),
                                    }),
                                    "Unpinned"
                                  )
                                }
                                aria-label="Unpin message"
                                className={`shrink-0 opacity-60 hover:opacity-100 ${muted}`}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Full-Bleed Scrollable Messages Surface */}
                  <div
                    onClick={() => {
                      if (headerMenuOpen) {
                        setHeaderMenuOpen(false);
                        setShowLoveInMenu(false);
                      }
                    }}
                    className={`relative min-h-0 flex-1 overflow-hidden ${
                      dark ? "bg-black/15" : "bg-white/25"
                    }`}
                  >
                    <ChatWallpaper
                      dark={dark}
                      variant={prefs.chatWallpaper}
                      customUrl={customWallpaperUrl}
                      customOpacity={prefs.customWallpaperOpacity ?? 0.45}
                      customBlur={prefs.customWallpaperBlur ?? 0}
                    />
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
                            <Heart size={20} className="fill-rose-500" />
                          </span>
                        ))}
                      </div>
                    )}

                    {pullDistance > 8 && (
                      <div
                        aria-hidden="true"
                        style={{
                          transform: `translate(-50%, ${Math.min(48, pullDistance - 24)}px)`,
                          opacity: Math.min(1, pullDistance / 40),
                        }}
                        className={`pointer-events-none absolute left-1/2 top-2 z-30 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium shadow-md backdrop-blur-md transition-opacity ${
                          dark
                            ? "border-white/12 bg-[#252622]/90 text-[#f0ebe2]"
                            : "border-black/[0.08] bg-white/95 text-[#332e26]"
                        }`}
                      >
                        <RefreshCw
                          size={12}
                          style={{
                            transform: `rotate(${Math.min(360, pullDistance * 5)}deg)`,
                          }}
                          className={
                            syncing || pullDistance >= 52 ? "text-rose-500" : ""
                          }
                        />
                        <span>
                          {pullDistance >= 52 ? "Release to sync" : "Pull to sync"}
                        </span>
                      </div>
                    )}

                    <div
                      ref={chatScrollRef}
                      onScroll={handleChatScroll}
                      onTouchStart={(e) => {
                        const el = chatScrollRef.current;
                        if (el && el.scrollTop <= 1 && e.touches.length === 1) {
                          pullStartYRef.current = e.touches[0].clientY;
                          pullReadyHapticRef.current = false;
                        } else {
                          pullStartYRef.current = null;
                        }
                      }}
                      onTouchMove={(e) => {
                        const el = chatScrollRef.current;
                        if (
                          pullStartYRef.current === null ||
                          !el ||
                          e.touches.length !== 1
                        ) {
                          return;
                        }
                        if (el.scrollTop > 1) {
                          pullStartYRef.current = null;
                          setPullDistance(0);
                          return;
                        }
                        const dy = e.touches[0].clientY - pullStartYRef.current;
                        if (dy > 6) {
                          const damped = Math.min(82, (dy - 6) * 0.48);
                          setPullDistance(damped);
                          if (damped >= 52 && !pullReadyHapticRef.current) {
                            pullReadyHapticRef.current = true;
                            triggerHaptic(10);
                          }
                        } else {
                          setPullDistance(0);
                        }
                      }}
                      onTouchEnd={() => {
                        const shouldSync = pullDistance >= 52;
                        pullStartYRef.current = null;
                        pullReadyHapticRef.current = false;
                        setPullDistance(0);
                        if (shouldSync) {
                          void refreshMessages(true);
                          showTempNotice("Syncing messages…", 1600);
                        }
                      }}
                      onTouchCancel={() => {
                        pullStartYRef.current = null;
                        pullReadyHapticRef.current = false;
                        setPullDistance(0);
                      }}
                      className="ls-scroll relative z-10 h-full w-full overflow-y-auto overscroll-contain"
                      aria-live="polite"
                    >
                      <div className="mx-auto flex min-h-full w-full max-w-[920px] flex-col px-2.5 pb-3 pt-2.5 sm:px-5 sm:pt-3.5">
                      {messages.length === 0 && (
                        <div className="flex flex-1 min-h-[240px] flex-col items-center justify-center px-4 text-center">
                          <div
                            className={`mb-4 flex h-14 w-14 items-center justify-center rounded-[20px] border shadow-sm ${
                              dark
                                ? "border-[#3a3b35] bg-[#242521] text-[#d5cab6]"
                                : "border-[#e3dbce] bg-[#fffdf9] text-[#5a5345]"
                            }`}
                          >
                            <MessageCircle size={22} />
                          </div>
                          <h2 className="font-display text-xl font-medium tracking-tight">
                            Just the two of you.
                          </h2>
                          <p className={`mt-1.5 max-w-[260px] text-xs leading-relaxed ${muted}`}>
                            Send a message, photos, videos, voice notes, or call — encrypted end to end.
                          </p>
                          <div className="mt-4 flex flex-wrap justify-center gap-2">
                            {[
                              "Hey, thinking of you ❤️",
                              "How's your day?",
                              "Call when you're free?",
                            ].map((starter) => (
                              <button
                                key={starter}
                                type="button"
                                onClick={() => void sendTextMessage(starter)}
                                className={`rounded-2xl border px-3 py-1.5 text-xs font-medium shadow-sm transition active:scale-95 ${panel}`}
                              >
                                {starter}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {hasOlderMessages && (
                        <div className="flex justify-center py-2">
                          <button
                            type="button"
                            onClick={loadOlderMessages}
                            className={`rounded-xl border px-3.5 py-1.5 text-[11px] font-medium tabular-nums backdrop-blur-md transition ${panel}`}
                          >
                            Load older ({messages.length - visibleMessages.length} more)
                          </button>
                        </div>
                      )}

                      {visibleMessages.map((message, idx) => {
                        const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                        const next =
                          idx < visibleMessages.length - 1
                            ? visibleMessages[idx + 1]
                            : null;
                        const showDate =
                          !prev ||
                          new Date(prev.createdAt).toDateString() !==
                            new Date(message.createdAt).toDateString();
                        const groupedPrev =
                          Boolean(prev) &&
                          !showDate &&
                          prev?.msgType !== "call" &&
                          message.msgType !== "call" &&
                          prev?.sender === message.sender &&
                          message.createdAt - (prev?.createdAt || 0) < 5 * 60_000;
                        const nextShowDate =
                          !next ||
                          new Date(next.createdAt).toDateString() !==
                            new Date(message.createdAt).toDateString();
                        const groupedNext =
                          Boolean(next) &&
                          !nextShowDate &&
                          next?.msgType !== "call" &&
                          message.msgType !== "call" &&
                          next?.sender === message.sender &&
                          (next?.createdAt || 0) - message.createdAt < 5 * 60_000;

                        return (
                          <MessageBubble
                            key={message.id}
                            message={message}
                            showDate={showDate}
                            groupedPrev={groupedPrev}
                            groupedNext={groupedNext}
                            myRole={profile.role}
                            partnerDisplay={partnerDisplay}
                            code={secret.code}
                            dark={dark}
                            theme={chatTheme}
                            mutedClass={muted}
                            menuOpen={openMenuMessageId === message.id}
                            highlighted={highlightedMessageId === message.id}
                            isPinned={romanticMeta.pinnedMessageId === message.id}
                            fontSize={prefs.fontSize || "normal"}
                            uploadProgress={uploadProgressMap[message.id]}
                            cachedMediaUrl={
                              message.media
                                ? mediaUrlCacheRef.current.get(message.media.mediaId)
                                : undefined
                            }
                            onCacheMediaUrl={cacheMediaUrl}
                            onPreviewImage={handlePreviewImage}
                            onOpenViewOnce={openViewOncePhoto}
                            onMarkViewOncePlayed={markViewOnceConsumed}
                            onSaveImage={handleSaveBubbleImage}
                            onSaveVideo={handleSaveVideo}
                            onFileDownloaded={(name) =>
                              showTempNotice(`Saved ${name}`, 2000)
                            }
                            onReply={handleStartReply}
                            onJumpToMessage={jumpToMessage}
                            onEdit={handleStartEdit}
                            onRetry={retryMessage}
                            onReact={toggleReaction}
                            onPin={togglePinMessage}
                            onToggleStar={toggleStarMessage}
                            onUnsend={unsendMessage}
                            onToggleMenu={setOpenMenuMessageId}
                          />
                        );
                      })}

                      {partnerTyping && (
                        <div
                          className="mt-2 flex items-end justify-start"
                          aria-label={`${partnerDisplay} is typing`}
                        >
                          <div
                            className={`inline-flex items-center gap-1 rounded-[20px] rounded-bl-md px-4 py-3.5 shadow-sm ${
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
                      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
                        <button
                          type="button"
                          onClick={() => scrollToBottom(true)}
                          aria-label={
                            unreadCount > 0
                              ? "Jump to new messages"
                              : "Scroll to latest"
                          }
                          className={`pointer-events-auto flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium shadow-lg backdrop-blur-xl transition active:scale-95 ${
                            unreadCount > 0
                              ? `text-white ${chatTheme.accentBg}`
                              : dark
                              ? "border border-[#3f403a] bg-[#222320]/90 text-[#eee9df]"
                              : "border border-[#dfd7c9] bg-white/95 text-[#24211b]"
                          }`}
                        >
                          <ArrowDown size={13} />
                          <span className="tabular-nums">
                            {unreadCount > 0 ? `${unreadCount} new` : "Latest"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      backgroundColor: dark
                        ? chatTheme.headerDarkHex
                        : chatTheme.headerLightHex,
                    }}
                    className={`shrink-0 border-t pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-0.5 ${
                      dark ? "border-white/10" : "border-black/[0.07]"
                    }`}
                  >
                    <div className="mx-auto w-full max-w-[920px] px-2 sm:px-5">
                      {notice && (
                        <p className={`pt-1 text-center text-[11px] ${muted}`}>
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
                        enterToSend={Boolean(prefs.enterToSend)}
                        onCancelReply={() => setReplyingTo(null)}
                        onCancelEdit={() => setEditingMessage(null)}
                        onTyping={sendTypingSignal}
                        onSendText={(txt) => void sendTextMessage(txt)}
                        onSubmitEdit={(msg, txt) => void editMessage(msg, txt)}
                        onPickImages={(files, caption, viewOnce, hd) =>
                          void handleImagesPicked(files, caption, viewOnce, hd)
                        }
                        onPickVideo={(file, caption, meta) =>
                          void handleVideoPicked(file, caption, meta)
                        }
                        onPickFile={(file, caption) =>
                          void handleFilePicked(file, caption)
                        }
                        onSendAudio={(bytes, mime, dur, viewOnce) =>
                          void handleAudioRecorded(bytes, mime, dur, viewOnce)
                        }
                        onMediaPickerOpen={handleMediaPickerOpen}
                        onMediaPickerClose={handleMediaPickerClose}
                        onMicError={(msg) => showTempNotice(msg, 3200)}
                      />
                    </div>
                  </div>
                </div>
              </section>
            )}

            {screen === "profile" && (
              <div
                onTouchStart={(e) => {
                  if (e.touches.length === 1 && e.touches[0].clientX <= 36) {
                    edgeSwipeStartRef.current = {
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                    };
                  } else {
                    edgeSwipeStartRef.current = null;
                  }
                }}
                onTouchMove={(e) => {
                  const start = edgeSwipeStartRef.current;
                  if (!start || e.touches.length !== 1) return;
                  const dx = e.touches[0].clientX - start.x;
                  const dy = e.touches[0].clientY - start.y;
                  if (Math.abs(dy) > Math.abs(dx) * 1.2) {
                    edgeSwipeStartRef.current = null;
                    setEdgeSwipeDx(0);
                    return;
                  }
                  if (dx > 0) setEdgeSwipeDx(Math.min(120, dx));
                }}
                onTouchEnd={() => {
                  const shouldBack = edgeSwipeDx >= 72;
                  edgeSwipeStartRef.current = null;
                  setEdgeSwipeDx(0);
                  if (shouldBack) {
                    triggerHaptic(10);
                    setScreen("chat");
                  }
                }}
                onTouchCancel={() => {
                  edgeSwipeStartRef.current = null;
                  setEdgeSwipeDx(0);
                }}
                className="ls-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 pb-[max(2rem,env(safe-area-inset-bottom))]"
              >
                <section
                  style={
                    edgeSwipeDx > 0
                      ? { transform: `translateX(${edgeSwipeDx}px)` }
                      : undefined
                  }
                  className={`ls-screen-push mx-auto max-w-[680px] space-y-4 ${
                    edgeSwipeDx === 0 ? "transition-transform duration-150" : ""
                  }`}
                >
                  {/* Top Bar */}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setScreen("chat")}
                      aria-label="Back to chat"
                      className={`ls-press inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${panel}`}
                    >
                      <ArrowLeft size={16} />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void lockSpace()}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${panel}`}
                    >
                      <LockKeyhole size={14} />
                      <span>Lock</span>
                    </button>
                  </div>

                  {/* Hero Profile Card */}
                  <div
                    className={`flex flex-col items-center rounded-[28px] border px-6 py-7 text-center shadow-sm backdrop-blur-xl ${panel}`}
                  >
                    <div
                      className={`relative flex h-24 w-24 items-center justify-center rounded-full shadow-md ring-4 ${
                        dark ? "ring-white/10" : "ring-white"
                      } ${chatTheme.avatarBg} ${chatTheme.avatarText}`}
                    >
                      {partnerAvatar ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={partnerAvatar}
                          alt={partnerDisplay}
                          className="h-full w-full rounded-full object-cover"
                        />
                      ) : (
                        <Heart size={36} />
                      )}
                      {partnerOnline && (
                        <span
                          className={`absolute bottom-1 right-1 h-4 w-4 rounded-full border-[3px] bg-emerald-500 ${
                            dark ? "border-[#222320]" : "border-white"
                          }`}
                        />
                      )}
                      {disappearBadge && (
                        <span
                          title="Disappearing messages on"
                          className={`absolute bottom-0 left-0 flex h-7 w-7 items-center justify-center rounded-full border-[3px] bg-amber-500 text-white shadow-sm ${
                            dark ? "border-[#222320]" : "border-white"
                          }`}
                        >
                          <Timer size={13} strokeWidth={2.4} />
                        </span>
                      )}
                    </div>

                    <h1 className="mt-4 font-display text-2xl font-medium tracking-tight">
                      {partnerDisplay}
                    </h1>
                    <p className={`mt-1 text-xs tabular-nums ${muted}`}>
                      {partnerTyping
                        ? "typing…"
                        : partnerOnline
                        ? `Online${daysTogether ? ` · Day ${daysTogether}` : ""}`
                        : partnerLastSeen
                        ? (void lastSeenTick, formatLastSeen(partnerLastSeen))
                        : daysTogether
                        ? `Day ${daysTogether} together`
                        : "End-to-end encrypted"}
                    </p>
                    {partnerBio && (
                      <p className={`mt-2 max-w-[320px] text-xs leading-relaxed ${dark ? "text-[#d5cfc4]" : "text-[#51493c]"}`}>
                        {partnerBio}
                      </p>
                    )}
                    <p className={`mt-1.5 inline-flex items-center gap-1 text-[11px] ${muted}`}>
                      <ShieldCheck size={12} className="text-emerald-500" />
                      <span>Private encrypted space for two</span>
                    </p>

                    {/* Quick Actions */}
                    <div className="mt-5 grid w-full max-w-[400px] grid-cols-5 gap-2">
                      <button
                        type="button"
                        onClick={() => startCall("audio")}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border py-2.5 text-[11px] font-medium transition active:scale-95 ${
                          dark
                            ? "border-[#383934] bg-white/[0.04] hover:bg-white/10"
                            : "border-[#e5ddcf] bg-[#f8f4ed] hover:bg-[#efe8db]"
                        }`}
                      >
                        <Phone size={16} />
                        <span>Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startCall("video")}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border py-2.5 text-[11px] font-medium transition active:scale-95 ${
                          dark
                            ? "border-[#383934] bg-white/[0.04] hover:bg-white/10"
                            : "border-[#e5ddcf] bg-[#f8f4ed] hover:bg-[#efe8db]"
                        }`}
                      >
                        <Video size={16} />
                        <span>Video</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileLoveOpen((v) => !v)}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border py-2.5 text-[11px] font-medium transition active:scale-95 ${
                          profileLoveOpen
                            ? "border-rose-400/50 bg-rose-500/12 text-rose-500"
                            : dark
                            ? "border-[#383934] bg-white/[0.04] text-rose-400 hover:bg-white/10"
                            : "border-[#e5ddcf] bg-[#f8f4ed] text-rose-600 hover:bg-[#efe8db]"
                        }`}
                      >
                        <Heart size={16} className="fill-current opacity-85" />
                        <span>Love</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileTab("search")}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border py-2.5 text-[11px] font-medium transition active:scale-95 ${
                          profileTab === "search"
                            ? dark
                              ? "border-white/25 bg-white/12"
                              : "border-[#24211b]/25 bg-[#ebe3d6]"
                            : dark
                            ? "border-[#383934] bg-white/[0.04] hover:bg-white/10"
                            : "border-[#e5ddcf] bg-[#f8f4ed] hover:bg-[#efe8db]"
                        }`}
                      >
                        <Search size={16} />
                        <span>Search</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setScreen("settings")}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border py-2.5 text-[11px] font-medium transition active:scale-95 ${
                          dark
                            ? "border-[#383934] bg-white/[0.04] hover:bg-white/10"
                            : "border-[#e5ddcf] bg-[#f8f4ed] hover:bg-[#efe8db]"
                        }`}
                      >
                        <Settings2 size={16} />
                        <span>Settings</span>
                      </button>
                    </div>

                    {profileLoveOpen && (
                      <div className="mt-4 grid w-full max-w-[400px] grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {LOVE_GESTURES.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              void sendThinkingOfYou(g.id);
                              setScreen("chat");
                            }}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition active:scale-95 ${
                              dark
                                ? "border-[#383934] bg-white/[0.04] hover:bg-white/10"
                                : "border-[#e5ddcf] bg-[#f8f4ed] hover:bg-[#efe8db]"
                            }`}
                          >
                            <span>{g.emoji}</span>
                            <span className="truncate">{g.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Disappearing Messages Control */}
                  <div className={`rounded-3xl border p-4 ${panel}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold">
                        <Timer
                          size={15}
                          className={disappearBadge ? "text-amber-500" : muted}
                        />
                        <span>Disappearing messages</span>
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          disappearBadge
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : dark
                            ? "bg-white/8 text-[#a49f94]"
                            : "bg-black/[0.05] text-[#7d7567]"
                        }`}
                      >
                        {disappearBadge ? `On · ${disappearBadge}` : "Off"}
                      </span>
                    </div>
                    <div
                      className={`mt-3 grid grid-cols-3 gap-1 rounded-xl p-1 ${
                        dark ? "bg-[#171816]" : "bg-[#f1ece3]"
                      }`}
                    >
                      {[
                        { sec: 0, label: "Off" },
                        { sec: 86400, label: "24 hours" },
                        { sec: 604800, label: "7 days" },
                      ].map((opt) => {
                        const active = (prefs.disappearAfterSec || 0) === opt.sec;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => selectDisappearTimer(opt.sec)}
                            className={`rounded-lg px-2 py-2 text-xs font-medium transition ${
                              active
                                ? dark
                                  ? "bg-[#31322d] text-white shadow-sm"
                                  : "bg-white text-[#24211b] shadow-sm"
                                : muted
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Full-Page Media & Search Tabs */}
                  <div className="space-y-3">
                    <div
                      className={`inline-flex items-center gap-1 rounded-2xl border p-1 ${panel}`}
                    >
                      <button
                        type="button"
                        onClick={() => setProfileTab("media")}
                        className={`rounded-xl px-4 py-1.5 text-xs font-medium transition ${
                          profileTab === "media"
                            ? dark
                              ? "bg-white/15 text-white"
                              : "bg-[#f0e9dd] text-[#24211b]"
                            : muted
                        }`}
                      >
                        Shared media ({sharedMediaCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileTab("search")}
                        className={`rounded-xl px-4 py-1.5 text-xs font-medium transition ${
                          profileTab === "search"
                            ? dark
                              ? "bg-white/15 text-white"
                              : "bg-[#f0e9dd] text-[#24211b]"
                            : muted
                        }`}
                      >
                        Search & starred
                      </button>
                    </div>

                    {profileTab === "media" ? (
                      <GalleryView
                        messages={messages}
                        myRole={profile.role}
                        partnerDisplay={partnerDisplay}
                        code={secret.code}
                        dark={dark}
                        panelClass={panel}
                        mutedClass={muted}
                        cachedUrls={mediaUrlCacheRef.current}
                        onCacheMediaUrl={cacheMediaUrl}
                        onPreviewImage={handlePreviewImage}
                        onSaveVideo={handleSaveVideo}
                      />
                    ) : (
                      <SpaceSearchView
                        messages={messages}
                        myRole={profile.role}
                        partnerDisplay={partnerDisplay}
                        dark={dark}
                        panelClass={panel}
                        mutedClass={muted}
                        onJumpToMessage={(id) => {
                          setScreen("chat");
                          window.setTimeout(() => jumpToMessage(id), 80);
                        }}
                      />
                    )}
                  </div>
                </section>
              </div>
            )}

            {screen === "settings" && (
              <div
                onTouchStart={(e) => {
                  if (e.touches.length === 1 && e.touches[0].clientX <= 36) {
                    edgeSwipeStartRef.current = {
                      x: e.touches[0].clientX,
                      y: e.touches[0].clientY,
                    };
                  } else {
                    edgeSwipeStartRef.current = null;
                  }
                }}
                onTouchMove={(e) => {
                  const start = edgeSwipeStartRef.current;
                  if (!start || e.touches.length !== 1) return;
                  const dx = e.touches[0].clientX - start.x;
                  const dy = e.touches[0].clientY - start.y;
                  if (Math.abs(dy) > Math.abs(dx) * 1.2) {
                    edgeSwipeStartRef.current = null;
                    setEdgeSwipeDx(0);
                    return;
                  }
                  if (dx > 0) setEdgeSwipeDx(Math.min(120, dx));
                }}
                onTouchEnd={() => {
                  const shouldBack = edgeSwipeDx >= 72;
                  edgeSwipeStartRef.current = null;
                  setEdgeSwipeDx(0);
                  if (shouldBack) {
                    triggerHaptic(10);
                    setScreen("chat");
                  }
                }}
                onTouchCancel={() => {
                  edgeSwipeStartRef.current = null;
                  setEdgeSwipeDx(0);
                }}
                className="ls-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-0.5 pb-[max(1.75rem,env(safe-area-inset-bottom))]"
              >
                <section
                  style={
                    edgeSwipeDx > 0
                      ? { transform: `translateX(${edgeSwipeDx}px)` }
                      : undefined
                  }
                  className={`ls-screen-push mx-auto max-w-[680px] space-y-4 ${
                    edgeSwipeDx === 0 ? "transition-transform duration-150" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setScreen("chat")}
                        aria-label="Back to chat"
                        className={`ls-press flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${panel}`}
                      >
                        <ArrowLeft size={17} />
                      </button>
                      <div>
                        <h1 className="font-display text-2xl font-medium tracking-tight">
                          Settings
                        </h1>
                        <p className={`text-xs ${muted}`}>
                          Themes, sounds, privacy, and room controls.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void lockSpace()}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition-colors ${panel}`}
                    >
                      <LockKeyhole size={14} />
                      <span>Lock</span>
                    </button>
                  </div>

                  {renderSpaceTabs()}
                  {renderSpaceInspectorBody()}
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
