export type Role = "A" | "B";
export interface Vault { salt: string; iv: string; data: string; }
export interface LocalProfile { role: Role; nickname: string; roomFingerprint: string; }
export interface ChatMessage { id: string; text: string; sender: Role; createdAt: number; status: "pending" | "sent" | "delivered"; }
export interface SecretData { code: string; role: Role; nickname: string; }
