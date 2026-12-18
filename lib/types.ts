export type Role = "A" | "B";

export type MessageStatus = "sending" | "sent" | "delivered" | "failed";

export interface Vault {
  salt: string;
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
  createdAt: number;
  status: MessageStatus;
}

export interface SecretData {
  code: string;
  role: Role;
  nickname: string;
}

export interface RoomPrefs {
  notificationsEnabled: boolean;
  autoLockOnHide: boolean;
}
