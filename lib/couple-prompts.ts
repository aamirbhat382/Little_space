import type { NotificationSoundPreset } from "./types";

export const MOOD_OPTIONS: Array<{ emoji: string; label: string }> = [
  { emoji: "😌", label: "Calm" },
  { emoji: "🥰", label: "Missing you" },
  { emoji: "😊", label: "Happy" },
  { emoji: "☕", label: "Cozy" },
  { emoji: "😴", label: "Sleepy" },
  { emoji: "💭", label: "Thoughtful" },
  { emoji: "✨", label: "Grateful" },
  { emoji: "🤗", label: "Need a hug" },
];

export const DAILY_QUESTIONS: string[] = [
  "What small moment this week made you think of me?",
  "If we had a completely free Sunday tomorrow, how should we spend it?",
  "What is one song that feels like us right now?",
  "What tiny habit of mine secretly makes you smile?",
  "Where is the next place you want to watch a sunset together?",
  "What meal should we cook or order together next time?",
  "What is something I did recently that you really appreciated?",
  "Which old photo or memory of us still makes you laugh?",
  "What is one quiet comfort we should make time for this month?",
  "If you could teleport us anywhere for an hour tonight, where would it be?",
  "What book, movie, or show do you want to experience with me next?",
  "What feels most comforting about our conversations?",
  "What is a small goal we could cheer each other on for this week?",
  "What kind of date night are you quietly craving lately?",
  "What is your favorite time of day to talk to me?",
  "What is one thing you are looking forward to with me?",
];

export const GENTLE_COMPLIMENTS: string[] = [
  "You make ordinary days feel noticeably softer.",
  "I still feel lucky that my favorite notification is you.",
  "You have a way of making the whole room calmer just by being in it.",
  "I notice the small thoughtful things you do—even when I forget to say it out loud.",
  "Talking to you is still the easiest part of my day.",
  "You deserve slow mornings, good coffee, and zero stress today.",
  "Thank you for always listening with so much patience.",
  "I love the way your mind lights up about the little things you care about.",
];

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getDailyQuestionIndex(dateKey: string): number {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return hash % DAILY_QUESTIONS.length;
}

export function triggerHaptic(ms = 10): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported haptic calls
    }
  }
}

export const LOVE_GESTURES: Array<{
  id: "thinking" | "hug" | "kiss" | "miss" | "proud" | "love";
  emoji: string;
  label: string;
  sentNotice: string;
  receivedNotice: (from: string) => string;
}> = [
  {
    id: "thinking",
    emoji: "💭",
    label: "Thinking of you",
    sentNotice: "Sent a warm thought",
    receivedNotice: (from) => `${from} is thinking of you`,
  },
  {
    id: "hug",
    emoji: "🤗",
    label: "Warm hug",
    sentNotice: "Sent a warm hug",
    receivedNotice: (from) => `${from} sent you a warm hug`,
  },
  {
    id: "kiss",
    emoji: "😘",
    label: "Quick kiss",
    sentNotice: "Sent a quick kiss",
    receivedNotice: (from) => `${from} sent you a quick kiss`,
  },
  {
    id: "miss",
    emoji: "🌙",
    label: "Missing you",
    sentNotice: "Sent “missing you”",
    receivedNotice: (from) => `${from} is missing you`,
  },
  {
    id: "proud",
    emoji: "✨",
    label: "Proud of you",
    sentNotice: "Sent “proud of you”",
    receivedNotice: (from) => `${from} is proud of you`,
  },
  {
    id: "love",
    emoji: "❤️",
    label: "Love you",
    sentNotice: "Sent “love you”",
    receivedNotice: (from) => `${from} loves you`,
  },
];

export function playSendPop(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.06);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 250);
  } catch {
    // Ignore audio context blocks
  }
}

export function playGentleSound(preset: NotificationSoundPreset = "chime"): void {
  if (preset === "none" || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (preset === "bell") {
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(587.33, now + 0.35);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.56);
    } else if (preset === "pop") {
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.075);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (preset === "droplet") {
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.12);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      const notes = [523.25, 659.25];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.09);
        noteGain.gain.setValueAtTime(0.0001, now + i * 0.09);
        noteGain.gain.linearRampToValueAtTime(0.055, now + i * 0.09 + 0.015);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.34);
        osc.connect(noteGain);
        noteGain.connect(ctx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.36);
      });
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 900);
  } catch {
    // Ignore audio context blocks
  }
}

export function sanitizeRomanticMeta<T extends Record<string, unknown>>(
  raw: T | undefined
): Record<string, unknown> {
  if (!raw || typeof raw !== "object") return { updatedAt: 0 };
  return raw;
}
