"use client";

import { useMemo, useState } from "react";
import {
  CalendarHeart,
  Clock,
  LockKeyhole,
  Plus,
  Shuffle,
  Star,
  Trash2,
  Unlock,
} from "lucide-react";
import { EncryptedImage } from "@/components/EncryptedImage";
import type { ChatTheme } from "@/lib/chat-themes";
import { triggerHaptic } from "@/lib/couple-prompts";
import type {
  CapsuleNote,
  ChatMessage,
  MediaAttachment,
  Role,
  RomanticMeta,
  TimelineMilestone,
} from "@/lib/types";

function formatDisplayDate(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatUnlockCountdown(unlockAt: number, nowMs: number): string {
  const diff = unlockAt - nowMs;
  if (diff <= 0) return "Ready to open";
  const hours = Math.ceil(diff / 3_600_000);
  if (hours < 24) return `Opens in ${hours} ${hours === 1 ? "hour" : "hours"}`;
  const days = Math.ceil(diff / 86_400_000);
  return `Opens in ${days} ${days === 1 ? "day" : "days"}`;
}

interface MemoriesViewProps {
  meta: RomanticMeta;
  messages: ChatMessage[];
  myRole: Role;
  partnerDisplay: string;
  code: string;
  dark: boolean;
  theme: ChatTheme;
  panelClass: string;
  mutedClass: string;
  fieldClass: string;
  cachedUrls: Map<string, string>;
  onCacheMediaUrl: (mediaId: string, url: string) => void;
  onPreviewImage: (url: string, attachment?: MediaAttachment) => void;
  onJumpToMessage: (messageId: string) => void;
  onUpdateMeta: (updater: (prev: RomanticMeta) => RomanticMeta, noticeText?: string) => void;
}

export function MemoriesView({
  meta,
  messages,
  myRole,
  partnerDisplay,
  code,
  dark,
  theme,
  panelClass,
  mutedClass,
  fieldClass,
  cachedUrls,
  onCacheMediaUrl,
  onPreviewImage,
  onJumpToMessage,
  onUpdateMeta,
}: MemoriesViewProps) {
  const [randomIdx, setRandomIdx] = useState(0);
  const [msTitle, setMsTitle] = useState("");
  const [msDate, setMsDate] = useState("");
  const [msNote, setMsNote] = useState("");
  const [addingMilestone, setAddingMilestone] = useState(false);

  const [capsuleText, setCapsuleText] = useState("");
  const [capsuleDate, setCapsuleDate] = useState("");
  const [addingCapsule, setAddingCapsule] = useState(false);
  const [openedCapsules, setOpenedCapsules] = useState<Set<string>>(new Set());

  const nowMs = useMemo(() => Date.now(), [messages.length, meta.updatedAt]);

  const memoryPool = useMemo(() => {
    return messages.filter(
      (m) =>
        m.starred ||
        (m.msgType === "image" && Boolean(m.media) && !m.media?.viewOnce)
    );
  }, [messages]);

  const spotlight = useMemo(() => {
    if (memoryPool.length === 0) return null;
    return memoryPool[randomIdx % memoryPool.length];
  }, [memoryPool, randomIdx]);

  const onThisDay = useMemo(() => {
    const today = new Date();
    const m = today.getMonth();
    const d = today.getDate();
    return messages
      .filter((msg) => {
        const dt = new Date(msg.createdAt);
        const isSameDay = dt.getDate() === d;
        const isEarlier =
          dt.getFullYear() < today.getFullYear() ||
          (dt.getFullYear() === today.getFullYear() && dt.getMonth() < m);
        return isSameDay && isEarlier && (msg.text || msg.msgType === "image");
      })
      .slice(-4)
      .reverse();
  }, [messages]);

  const starredMoments = useMemo(
    () => messages.filter((m) => m.starred).slice(-12).reverse(),
    [messages]
  );

  const milestones = useMemo(
    () =>
      [...(meta.milestones || [])].sort((a, b) => b.date.localeCompare(a.date)),
    [meta.milestones]
  );

  const capsules = useMemo(
    () =>
      [...(meta.capsuleNotes || [])].sort((a, b) => a.unlockAt - b.unlockAt),
    [meta.capsuleNotes]
  );

  function pickAnotherMemory() {
    if (memoryPool.length <= 1) return;
    triggerHaptic(8);
    setRandomIdx((i) => (i + 1 + Math.floor(Math.random() * Math.max(1, memoryPool.length - 1))) % memoryPool.length);
  }

  function addMilestone() {
    if (!msTitle.trim() || !msDate.trim()) return;
    const item: TimelineMilestone = {
      id: `m-${Date.now()}`,
      title: msTitle.trim().slice(0, 60),
      date: msDate.trim(),
      note: msNote.trim().slice(0, 240),
      author: myRole,
      createdAt: Date.now(),
    };
    onUpdateMeta(
      (prev) => ({
        ...prev,
        milestones: [item, ...(prev.milestones || [])].slice(0, 30),
        updatedAt: Date.now(),
      }),
      "Milestone added"
    );
    setMsTitle("");
    setMsDate("");
    setMsNote("");
    setAddingMilestone(false);
  }

  function removeMilestone(id: string) {
    onUpdateMeta((prev) => ({
      ...prev,
      milestones: (prev.milestones || []).filter((m) => m.id !== id),
      updatedAt: Date.now(),
    }));
  }

  function addCapsule() {
    const text = capsuleText.trim();
    if (!text || !capsuleDate) return;
    const [y, m, d] = capsuleDate.split("-").map(Number);
    const unlockAt = new Date(y, m - 1, d, 0, 0, 0).getTime();
    if (Number.isNaN(unlockAt)) return;
    const capsule: CapsuleNote = {
      id: `c-${Date.now()}`,
      sender: myRole,
      text: text.slice(0, 400),
      unlockAt,
      createdAt: Date.now(),
    };
    onUpdateMeta(
      (prev) => ({
        ...prev,
        capsuleNotes: [capsule, ...(prev.capsuleNotes || [])].slice(0, 20),
        updatedAt: Date.now(),
      }),
      "Time-locked note sealed"
    );
    setCapsuleText("");
    setCapsuleDate("");
    setAddingCapsule(false);
  }

  function removeCapsule(id: string) {
    onUpdateMeta((prev) => ({
      ...prev,
      capsuleNotes: (prev.capsuleNotes || []).filter((c) => c.id !== id),
      updatedAt: Date.now(),
    }));
  }

  const subtleSurface = dark ? "bg-white/[0.04]" : "bg-[#f3eee5]/80";

  return (
    <div className="ls-fade-up space-y-5 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">
            Memories
          </h1>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            Saved moments, time-locked notes, and the chapters you&apos;re keeping.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAddingCapsule((v) => !v)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
              dark
                ? "border-[#3c3d37] hover:bg-white/[0.06]"
                : "border-[#d8cfc0] hover:bg-black/[0.03]"
            }`}
          >
            <Clock size={14} />
            <span>Seal a note</span>
          </button>
          <button
            type="button"
            onClick={() => setAddingMilestone((v) => !v)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-medium text-white transition active:scale-95 ${theme.accentBg}`}
          >
            <Plus size={14} />
            <span>Add milestone</span>
          </button>
        </div>
      </div>

      {/* Add Time-Locked Note Drawer */}
      {addingCapsule && (
        <div className={`ls-fade-up rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <h2 className="font-display text-base font-medium">
            Seal a surprise message
          </h2>
          <p className={`mt-1 text-xs ${mutedClass}`}>
            Your partner sees a sealed countdown until the unlock date arrives.
          </p>
          <div className="mt-3.5 space-y-2.5">
            <textarea
              rows={3}
              maxLength={400}
              value={capsuleText}
              onChange={(e) => setCapsuleText(e.target.value)}
              placeholder="Write something for them to open later…"
              className={`w-full resize-none rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed outline-none ${fieldClass}`}
            />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={capsuleDate}
                onChange={(e) => setCapsuleDate(e.target.value)}
                className={`rounded-xl border px-3 py-2 text-xs outline-none ${fieldClass}`}
              />
              <button
                type="button"
                onClick={addCapsule}
                disabled={!capsuleText.trim() || !capsuleDate}
                className={`rounded-xl px-4 py-2 text-xs font-medium text-white transition active:scale-95 disabled:opacity-40 ${theme.accentBg}`}
              >
                Seal note
              </button>
              <button
                type="button"
                onClick={() => setAddingCapsule(false)}
                className={`px-3 py-2 text-xs ${mutedClass}`}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Milestone Drawer */}
      {addingMilestone && (
        <div className={`ls-fade-up rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <h2 className="font-display text-base font-medium">
            Add a timeline milestone
          </h2>
          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              maxLength={60}
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="e.g. Our first late-night walk"
              className={`rounded-xl border px-3.5 py-2 text-xs outline-none ${fieldClass}`}
            />
            <input
              type="date"
              value={msDate}
              onChange={(e) => setMsDate(e.target.value)}
              className={`rounded-xl border px-3 py-2 text-xs outline-none ${fieldClass}`}
            />
            <textarea
              rows={2}
              maxLength={240}
              value={msNote}
              onChange={(e) => setMsNote(e.target.value)}
              placeholder="A line or two about why it mattered (optional)"
              className={`sm:col-span-2 resize-none rounded-xl border px-3.5 py-2 text-xs leading-relaxed outline-none ${fieldClass}`}
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddingMilestone(false)}
              className={`px-3 py-2 text-xs ${mutedClass}`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={addMilestone}
              disabled={!msTitle.trim() || !msDate.trim()}
              className={`rounded-xl px-4 py-2 text-xs font-medium text-white transition active:scale-95 disabled:opacity-40 ${theme.accentBg}`}
            >
              Save milestone
            </button>
          </div>
        </div>
      )}

      {/* Random Memory Spotlight */}
      <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className={`text-xs font-medium ${mutedClass}`}>Random memory</p>
            <h2 className="mt-0.5 font-display text-lg font-medium tracking-tight">
              A moment worth revisiting
            </h2>
          </div>
          {memoryPool.length > 1 && (
            <button
              type="button"
              onClick={pickAnotherMemory}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium transition active:scale-95 ${subtleSurface}`}
            >
              <Shuffle size={13} />
              <span>Another</span>
            </button>
          )}
        </div>

        {spotlight ? (
          <div className={`mt-4 flex flex-col gap-4 rounded-2xl p-4 sm:flex-row sm:items-center ${subtleSurface}`}>
            {spotlight.msgType === "image" && spotlight.media && (
              <div className="w-full shrink-0 overflow-hidden rounded-2xl sm:w-44">
                <EncryptedImage
                  code={code}
                  attachment={spotlight.media}
                  cachedUrl={cachedUrls.get(spotlight.media.mediaId)}
                  deleteAfterLocalSave={spotlight.sender !== myRole}
                  onCacheUrl={onCacheMediaUrl}
                  onPreview={onPreviewImage}
                  dark={dark}
                  square
                />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2">
              <p className={`text-xs tabular-nums ${mutedClass}`}>
                {spotlight.sender === myRole ? "You" : partnerDisplay}
                <span className="mx-1.5 opacity-50" aria-hidden="true">·</span>
                {new Date(spotlight.createdAt).toLocaleDateString(undefined, {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
              {spotlight.text && (
                <p className="font-display text-lg leading-snug">
                  &ldquo;{spotlight.text}&rdquo;
                </p>
              )}
              <button
                type="button"
                onClick={() => onJumpToMessage(spotlight.id)}
                className={`text-xs font-medium underline underline-offset-4 transition hover:opacity-80 ${theme.accentText}`}
              >
                Jump to message in chat
              </button>
            </div>
          </div>
        ) : (
          <p className={`mt-4 rounded-2xl px-4 py-6 text-center text-xs ${subtleSurface} ${mutedClass}`}>
            Star a favorite message or share a photo in chat, and it will appear here anytime you want to look back.
          </p>
        )}
      </div>

      {/* Time-Locked Capsules */}
      {capsules.length > 0 && (
        <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <h2 className="font-display text-lg font-medium tracking-tight">
            Time-locked surprise notes
          </h2>
          <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {capsules.map((c) => {
              const unlocked = c.unlockAt <= nowMs;
              const revealed = unlocked && openedCapsules.has(c.id);
              const isSender = c.sender === myRole;
              return (
                <div
                  key={c.id}
                  className={`rounded-2xl border p-4 ${
                    unlocked
                      ? dark
                        ? "border-amber-400/30 bg-amber-500/10"
                        : "border-amber-600/20 bg-amber-50/70"
                      : dark
                      ? "border-white/10 bg-white/[0.03]"
                      : "border-black/[0.06] bg-[#f3eee5]/70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={`flex items-center gap-1.5 text-xs font-medium ${mutedClass}`}>
                      {unlocked ? (
                        <Unlock size={13} className="text-amber-600 dark:text-amber-400" />
                      ) : (
                        <LockKeyhole size={13} />
                      )}
                      <span>
                        {isSender ? "From you" : `From ${partnerDisplay}`} ·{" "}
                        {formatUnlockCountdown(c.unlockAt, nowMs)}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => removeCapsule(c.id)}
                      aria-label="Delete capsule note"
                      className={`opacity-45 hover:text-red-500 hover:opacity-100 ${mutedClass}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  {revealed || isSender ? (
                    <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed">
                      {c.text}
                    </p>
                  ) : unlocked ? (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        setOpenedCapsules((prev) => new Set(prev).add(c.id));
                      }}
                      className={`mt-3 rounded-xl px-4 py-2 text-xs font-medium text-white transition active:scale-95 ${theme.accentBg}`}
                    >
                      Open surprise note
                    </button>
                  ) : (
                    <p className={`mt-2.5 text-xs italic ${mutedClass}`}>
                      Sealed until{" "}
                      {new Date(c.unlockAt).toLocaleDateString(undefined, {
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      })}
                      .
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Timeline & Starred Moments */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <div className="flex items-center gap-2">
            <CalendarHeart size={16} className="text-rose-500" />
            <h2 className="font-display text-lg font-medium tracking-tight">
              Relationship timeline
            </h2>
          </div>

          {milestones.length === 0 ? (
            <p className={`mt-4 rounded-2xl px-4 py-6 text-center text-xs ${subtleSurface} ${mutedClass}`}>
              Add your first meaningful date above to begin building your shared timeline.
            </p>
          ) : (
            <ol className="mt-4 space-y-3">
              {milestones.map((ms) => (
                <li
                  key={ms.id}
                  className={`flex items-start justify-between gap-3 rounded-2xl p-3.5 ${subtleSurface}`}
                >
                  <div className="min-w-0">
                    <p className={`text-[11px] font-medium tabular-nums ${mutedClass}`}>
                      {formatDisplayDate(ms.date)}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold">{ms.title}</p>
                    {ms.note && (
                      <p className={`mt-1 text-xs leading-relaxed ${mutedClass}`}>
                        {ms.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMilestone(ms.id)}
                    aria-label="Remove milestone"
                    className={`shrink-0 opacity-45 hover:text-red-500 hover:opacity-100 ${mutedClass}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <div className="flex items-center gap-2">
            <Star size={16} className="fill-amber-400 text-amber-400" />
            <h2 className="font-display text-lg font-medium tracking-tight">
              {onThisDay.length > 0 ? "On this day & starred" : "Starred moments"}
            </h2>
          </div>

          {onThisDay.length > 0 && (
            <div className="mt-3.5 space-y-2">
              {onThisDay.map((m) => (
                <button
                  key={`otd-${m.id}`}
                  type="button"
                  onClick={() => onJumpToMessage(m.id)}
                  className={`w-full rounded-2xl border p-3 text-left transition ${
                    dark
                      ? "border-amber-400/20 bg-amber-500/5 hover:bg-amber-500/10"
                      : "border-amber-600/15 bg-amber-50/50 hover:bg-amber-50"
                  }`}
                >
                  <p className={`text-[10px] font-medium tabular-nums ${mutedClass}`}>
                    On this day ·{" "}
                    {new Date(m.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed">
                    {m.text || "Shared photo"}
                  </p>
                </button>
              ))}
            </div>
          )}

          {starredMoments.length === 0 ? (
            <p className={`mt-4 rounded-2xl px-4 py-6 text-center text-xs ${subtleSurface} ${mutedClass}`}>
              Tap the menu on any message in chat and choose Star to keep it here forever.
            </p>
          ) : (
            <div className="mt-3.5 max-h-[300px] space-y-2 overflow-y-auto pr-0.5 ls-scroll">
              {starredMoments.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onJumpToMessage(m.id)}
                  className={`w-full rounded-2xl p-3 text-left transition ${subtleSurface} hover:opacity-90`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold">
                      {m.sender === myRole ? "You" : partnerDisplay}
                    </span>
                    <span className={`tabular-nums ${mutedClass}`}>
                      {new Date(m.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed opacity-90">
                    {m.text || (m.msgType === "image" ? "Photo" : "Voice note")}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
