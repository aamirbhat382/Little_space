export type Role = "A" | "B";

export type MessageStatus = "sending" | "sent" | "delivered" | "read" | "failed";

export type MessageKind = "text" | "image" | "video" | "audio" | "file" | "call";

export interface ReplyRef {
  id: string;
  sender: Role;
  preview: string;
}

export interface MediaAttachment {
  mediaId: string;
  iv: string;
  mime: string;
  width?: number;
  height?: number;
  durationSec?: number;
  sizeBytes?: number;
  chunkIds?: string[];
  chunkIvs?: string[];
  viewOnce?: boolean;
  isRound?: boolean;
  fileName?: string;
}

export interface CallLogMeta {
  callType: "audio" | "video";
  outcome: "completed" | "missed" | "declined";
  durationSec?: number;
}

export interface Vault {
  salt: string;
  iv: string;
  data: string;
  iter?: number;
}

export interface GestureVault {
  iv: string;
  data: string;
}

export interface LocalProfile {
  role: Role;
  nickname: string;
  roomFingerprint: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  sender: Role;
  msgType: MessageKind;
  createdAt: number;
  editedAt?: number;
  viewedOnceAt?: number;
  expiresAt?: number;
  starred?: boolean;
  status: MessageStatus;
  replyTo?: ReplyRef;
  media?: MediaAttachment;
  callMeta?: CallLogMeta;
  reactions?: Partial<Record<Role, string>>;
}

export interface MoodStatus {
  emoji: string;
  label: string;
  updatedAt: number;
}

export interface BucketListItem {
  id: string;
  text: string;
  done: boolean;
  addedBy: Role;
  createdAt: number;
}

export interface SharedNoteItem {
  id: string;
  title: string;
  body: string;
  author: Role;
  updatedAt: number;
}

export interface DailyQuestionState {
  dateKey: string;
  questionIndex: number;
  answers: Partial<Record<Role, string>>;
}

export interface CapsuleNote {
  id: string;
  sender: Role;
  text: string;
  unlockAt: number;
  createdAt: number;
}

export interface ImportantDateItem {
  id: string;
  title: string;
  date: string;
}

export interface TimelineMilestone {
  id: string;
  title: string;
  date: string;
  note: string;
  author: Role;
  createdAt: number;
}

export interface RomanticMeta {
  togetherSince?: string;
  milestoneTitle?: string;
  milestoneDate?: string;
  pinnedNote?: string;
  pinnedMessageId?: string;
  pinnedMessagePreview?: string;
  moods?: Partial<Record<Role, MoodStatus>>;
  avatars?: Partial<Record<Role, string>>;
  bios?: Partial<Record<Role, string>>;
  bucketList?: BucketListItem[];
  sharedNotes?: SharedNoteItem[];
  dailyAnswers?: DailyQuestionState;
  capsuleNotes?: CapsuleNote[];
  importantDates?: ImportantDateItem[];
  milestones?: TimelineMilestone[];
  updatedAt: number;
}

export interface SecretData {
  code: string;
  role: Role;
  nickname: string;
}

export type PushDisguisePreset = "default" | "journal" | "notes" | "backup" | "custom";

export type NotificationSoundPreset = "chime" | "bell" | "pop" | "droplet" | "none";

export type ChatWallpaperPreset = "as-doodle" | "dots" | "glow" | "none" | "custom";

export type ChatFontSize = "compact" | "normal" | "cozy";

export interface RoomPrefs {
  notificationsEnabled: boolean;
  autoLockOnHide: boolean;
  chatTheme?: string;
  chatWallpaper?: ChatWallpaperPreset;
  customWallpaperOpacity?: number;
  customWallpaperBlur?: number;
  disappearAfterSec?: number;
  pushDisguisePreset?: PushDisguisePreset;
  pushCustomTitle?: string;
  pushCustomBody?: string;
  partnerNickname?: string;
  chatSoundEnabled?: boolean;
  sendSoundEnabled?: boolean;
  hapticsEnabled?: boolean;
  notificationSound?: NotificationSoundPreset;
  fontSize?: ChatFontSize;
  enterToSend?: boolean;
  myBio?: string;
}

export interface DecoyNote {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
}

export interface DisguiseConfig {
  decoyPinHash: string;
  fakeAiPinHash: string;
  anyWrongPinOpensDecoy: boolean;
  gestureUnlockEnabled: boolean;
}
