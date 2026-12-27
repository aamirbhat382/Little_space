"use client";

import { useMemo, useState } from "react";
import {
  CalendarHeart,
  Check,
  Heart,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ChatTheme } from "@/lib/chat-themes";
import {
  DAILY_QUESTIONS,
  GENTLE_COMPLIMENTS,
  MOOD_OPTIONS,
  getDailyQuestionIndex,
  getTodayKey,
  triggerHaptic,
} from "@/lib/couple-prompts";
import type {
  BucketListItem,
  ImportantDateItem,
  Role,
  RomanticMeta,
  SharedNoteItem,
} from "@/lib/types";

function parseLocalDate(dateStr?: string): Date | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function countdownLabel(dateStr?: string): string | null {
  const target = parseLocalDate(dateStr);
  if (!target) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1) return `in ${diff} days`;
  return `${Math.abs(diff)} days ago`;
}

function formatShortDate(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  if (!dt) return dateStr;
  return dt.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

interface OurSpaceViewProps {
  meta: RomanticMeta;
  myRole: Role;
  partnerDisplay: string;
  daysTogether: number | null;
  milestoneCountdown: string | null;
  dark: boolean;
  theme: ChatTheme;
  panelClass: string;
  mutedClass: string;
  fieldClass: string;
  onUpdateMeta: (updater: (prev: RomanticMeta) => RomanticMeta, noticeText?: string) => void;
  onSendGesture: (gesture: "thinking" | "hug" | "kiss") => void;
}

export function OurSpaceView({
  meta,
  myRole,
  partnerDisplay,
  daysTogether,
  milestoneCountdown,
  dark,
  theme,
  panelClass,
  mutedClass,
  fieldClass,
  onUpdateMeta,
  onSendGesture,
}: OurSpaceViewProps) {
  const partnerRole: Role = myRole === "A" ? "B" : "A";
  const todayKey = useMemo(() => getTodayKey(), []);
  const questionIdx = useMemo(() => getDailyQuestionIndex(todayKey), [todayKey]);
  const todayQuestion = DAILY_QUESTIONS[questionIdx];

  const [editingHero, setEditingHero] = useState(false);
  const [sinceDraft, setSinceDraft] = useState("");
  const [msTitleDraft, setMsTitleDraft] = useState("");
  const [msDateDraft, setMsDateDraft] = useState("");
  const [pinnedDraft, setPinnedDraft] = useState("");

  const [bucketDraft, setBucketDraft] = useState("");
  const [noteTitleDraft, setNoteTitleDraft] = useState("");
  const [noteBodyDraft, setNoteBodyDraft] = useState("");
  const [answerDraft, setAnswerDraft] = useState("");
  const [dateTitleDraft, setDateTitleDraft] = useState("");
  const [dateValueDraft, setDateValueDraft] = useState("");
  const [complimentIdx, setComplimentIdx] = useState(0);

  const myMood = meta.moods?.[myRole];
  const partnerMood = meta.moods?.[partnerRole];
  const bucketList = meta.bucketList || [];
  const doneCount = bucketList.filter((item) => item.done).length;
  const sharedNotes = meta.sharedNotes || [];
  const importantDates = meta.importantDates || [];

  const activeDaily =
    meta.dailyAnswers?.dateKey === todayKey ? meta.dailyAnswers : undefined;
  const myAnswer = activeDaily?.answers?.[myRole] || "";
  const partnerAnswer = activeDaily?.answers?.[partnerRole] || "";

  function openHeroEditor() {
    setSinceDraft(meta.togetherSince || "");
    setMsTitleDraft(meta.milestoneTitle || "");
    setMsDateDraft(meta.milestoneDate || "");
    setPinnedDraft(meta.pinnedNote || "");
    setEditingHero((v) => !v);
  }

  function saveHeroDetails() {
    onUpdateMeta(
      (prev) => ({
        ...prev,
        togetherSince: sinceDraft.trim(),
        milestoneTitle: msTitleDraft.trim().slice(0, 48),
        milestoneDate: msDateDraft.trim(),
        pinnedNote: pinnedDraft.trim().slice(0, 140),
        updatedAt: Date.now(),
      }),
      "Updated & shared"
    );
    setEditingHero(false);
  }

  function selectMood(emoji: string, label: string) {
    triggerHaptic(8);
    onUpdateMeta(
      (prev) => ({
        ...prev,
        moods: {
          ...(prev.moods || {}),
          [myRole]: { emoji, label, updatedAt: Date.now() },
        },
        updatedAt: Date.now(),
      }),
      `Mood set to ${label}`
    );
  }

  function submitDailyAnswer() {
    const trimmed = answerDraft.trim();
    if (!trimmed) return;
    triggerHaptic(10);
    onUpdateMeta(
      (prev) => {
        const existing =
          prev.dailyAnswers?.dateKey === todayKey
            ? prev.dailyAnswers.answers
            : {};
        return {
          ...prev,
          dailyAnswers: {
            dateKey: todayKey,
            questionIndex: questionIdx,
            answers: {
              ...existing,
              [myRole]: trimmed.slice(0, 280),
            },
          },
          updatedAt: Date.now(),
        };
      },
      "Answer saved & shared"
    );
    setAnswerDraft("");
  }

  function addBucketItem() {
    const trimmed = bucketDraft.trim();
    if (!trimmed) return;
    const nextItem: BucketListItem = {
      id: `b-${Date.now()}`,
      text: trimmed.slice(0, 140),
      done: false,
      addedBy: myRole,
      createdAt: Date.now(),
    };
    onUpdateMeta(
      (prev) => ({
        ...prev,
        bucketList: [nextItem, ...(prev.bucketList || [])].slice(0, 60),
        updatedAt: Date.now(),
      }),
      "Added to bucket list"
    );
    setBucketDraft("");
  }

  function toggleBucketItem(id: string) {
    triggerHaptic(8);
    onUpdateMeta((prev) => ({
      ...prev,
      bucketList: (prev.bucketList || []).map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
      updatedAt: Date.now(),
    }));
  }

  function removeBucketItem(id: string) {
    onUpdateMeta((prev) => ({
      ...prev,
      bucketList: (prev.bucketList || []).filter((item) => item.id !== id),
      updatedAt: Date.now(),
    }));
  }

  function addSharedNote() {
    const body = noteBodyDraft.trim();
    if (!body) return;
    const note: SharedNoteItem = {
      id: `n-${Date.now()}`,
      title: noteTitleDraft.trim().slice(0, 60),
      body: body.slice(0, 500),
      author: myRole,
      updatedAt: Date.now(),
    };
    onUpdateMeta(
      (prev) => ({
        ...prev,
        sharedNotes: [note, ...(prev.sharedNotes || [])].slice(0, 30),
        updatedAt: Date.now(),
      }),
      "Love note pinned"
    );
    setNoteTitleDraft("");
    setNoteBodyDraft("");
  }

  function removeSharedNote(id: string) {
    onUpdateMeta((prev) => ({
      ...prev,
      sharedNotes: (prev.sharedNotes || []).filter((n) => n.id !== id),
      updatedAt: Date.now(),
    }));
  }

  function useComplimentPrompt() {
    const next = GENTLE_COMPLIMENTS[complimentIdx % GENTLE_COMPLIMENTS.length];
    setComplimentIdx((i) => i + 1);
    setNoteBodyDraft(next);
  }

  function addImportantDate() {
    const title = dateTitleDraft.trim();
    const date = dateValueDraft.trim();
    if (!title || !date) return;
    const item: ImportantDateItem = {
      id: `d-${Date.now()}`,
      title: title.slice(0, 48),
      date,
    };
    onUpdateMeta(
      (prev) => ({
        ...prev,
        importantDates: [...(prev.importantDates || []), item]
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(0, 15),
        updatedAt: Date.now(),
      }),
      "Date saved"
    );
    setDateTitleDraft("");
    setDateValueDraft("");
  }

  function removeImportantDate(id: string) {
    onUpdateMeta((prev) => ({
      ...prev,
      importantDates: (prev.importantDates || []).filter((d) => d.id !== id),
      updatedAt: Date.now(),
    }));
  }

  const subtleSurface = dark ? "bg-white/[0.04]" : "bg-[#f3eee5]/80";

  return (
    <div className="ls-fade-up space-y-5 pb-6">
      {/* Hero overview band */}
      <div className={`rounded-[28px] border p-5 shadow-sm backdrop-blur-xl sm:p-7 ${panelClass}`}>
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="min-w-0 space-y-2">
            <p className={`text-xs font-medium tracking-wide ${mutedClass}`}>
              Our space
              {meta.milestoneTitle && milestoneCountdown ? (
                <>
                  <span className="mx-2 opacity-50" aria-hidden="true">·</span>
                  <span>
                    {meta.milestoneTitle} {milestoneCountdown}
                  </span>
                </>
              ) : null}
            </p>
            <h1 className="font-display text-[clamp(2rem,4vw,2.75rem)] font-medium leading-tight tracking-tight tabular-nums">
              {daysTogether ? `Day ${daysTogether} together` : "Just the two of us"}
            </h1>
            {meta.pinnedNote ? (
              <p className={`max-w-[520px] text-sm italic leading-relaxed ${mutedClass}`}>
                &ldquo;{meta.pinnedNote}&rdquo;
              </p>
            ) : (
              <p className={`max-w-[520px] text-sm leading-relaxed ${mutedClass}`}>
                Set your start date, next countdown, and a quiet note to greet each other here.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openHeroEditor}
              className={`whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                dark
                  ? "border-[#3c3d37] hover:bg-white/[0.06]"
                  : "border-[#d8cfc0] hover:bg-black/[0.03]"
              }`}
            >
              {editingHero ? "Close" : "Edit details"}
            </button>
          </div>
        </div>

        {/* Gentle quick gestures */}
        <div
          className={`mt-5 flex flex-wrap items-center gap-2 border-t pt-4 ${
            dark ? "border-white/[0.08]" : "border-black/[0.06]"
          }`}
        >
          <span className={`mr-1 text-xs ${mutedClass}`}>Send a moment:</span>
          {(
            [
              { id: "thinking", label: "Thinking of you" },
              { id: "hug", label: "Virtual hug" },
              { id: "kiss", label: "Quick kiss" },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                triggerHaptic(14);
                onSendGesture(g.id);
              }}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-medium transition active:scale-95 ${
                g.id === "thinking"
                  ? `${theme.accentBg} text-white`
                  : `${subtleSurface} hover:opacity-90`
              }`}
            >
              <Heart
                size={12}
                className={g.id === "thinking" ? "fill-white/30" : "text-rose-500"}
              />
              <span>{g.label}</span>
            </button>
          ))}
        </div>

        {editingHero && (
          <div
            className={`mt-5 grid grid-cols-1 gap-3 border-t pt-5 sm:grid-cols-2 ${
              dark ? "border-white/[0.08]" : "border-black/[0.06]"
            }`}
          >
            <div>
              <label className={`mb-1 block text-[11px] font-medium ${mutedClass}`}>
                Together since
              </label>
              <input
                type="date"
                value={sinceDraft}
                onChange={(e) => setSinceDraft(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${fieldClass}`}
              />
            </div>
            <div>
              <label className={`mb-1 block text-[11px] font-medium ${mutedClass}`}>
                Home greeting note
              </label>
              <input
                type="text"
                maxLength={140}
                value={pinnedDraft}
                onChange={(e) => setPinnedDraft(e.target.value)}
                placeholder="Counting down till Sunday"
                className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${fieldClass}`}
              />
            </div>
            <div>
              <label className={`mb-1 block text-[11px] font-medium ${mutedClass}`}>
                Next countdown title
              </label>
              <input
                type="text"
                maxLength={48}
                value={msTitleDraft}
                onChange={(e) => setMsTitleDraft(e.target.value)}
                placeholder="e.g. Weekend getaway"
                className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${fieldClass}`}
              />
            </div>
            <div>
              <label className={`mb-1 block text-[11px] font-medium ${mutedClass}`}>
                Countdown date
              </label>
              <input
                type="date"
                value={msDateDraft}
                onChange={(e) => setMsDateDraft(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${fieldClass}`}
              />
            </div>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingHero(false)}
                className={`rounded-xl px-4 py-2 text-xs font-medium ${mutedClass}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveHeroDetails}
                className={`rounded-xl px-4 py-2 text-xs font-medium text-white transition active:scale-95 ${theme.accentBg}`}
              >
                Save &amp; share
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Balanced 2-column feature grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Mood check-ins */}
        <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <h2 className="font-display text-lg font-medium tracking-tight">
            How we&apos;re feeling
          </h2>
          <div className="mt-3.5 grid grid-cols-2 gap-3">
            <div className={`rounded-2xl p-3.5 ${subtleSurface}`}>
              <p className={`text-[11px] font-medium ${mutedClass}`}>You</p>
              <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                <span className="text-lg">{myMood?.emoji || "·"}</span>
                <span className="truncate">{myMood?.label || "Pick a mood"}</span>
              </p>
            </div>
            <div className={`rounded-2xl p-3.5 ${subtleSurface}`}>
              <p className={`truncate text-[11px] font-medium ${mutedClass}`}>
                {partnerDisplay}
              </p>
              <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                <span className="text-lg">{partnerMood?.emoji || "·"}</span>
                <span className="truncate">
                  {partnerMood?.label || "No check-in yet"}
                </span>
              </p>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-4 gap-1.5">
            {MOOD_OPTIONS.map((opt) => {
              const selected = myMood?.label === opt.label;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => selectMood(opt.emoji, opt.label)}
                  aria-pressed={selected}
                  className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl px-1.5 py-2 text-[11px] transition-all active:scale-95 ${
                    selected
                      ? `${theme.accentBg} text-white shadow-sm`
                      : dark
                      ? "bg-white/[0.04] hover:bg-white/[0.08]"
                      : "bg-black/[0.03] hover:bg-black/[0.06]"
                  }`}
                >
                  <span className="text-base leading-none">{opt.emoji}</span>
                  <span className="mt-1 truncate max-w-full text-[10px]">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Today's couple question */}
        <div className={`flex flex-col justify-between rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <div>
            <p className={`text-xs font-medium ${mutedClass}`}>
              Today&apos;s question
            </p>
            <h2 className="mt-1.5 font-display text-lg font-medium leading-snug tracking-tight">
              {todayQuestion}
            </h2>

            <div className="mt-4 space-y-2.5 text-xs">
              {myAnswer && (
                <div className={`rounded-2xl p-3.5 ${subtleSurface}`}>
                  <p className={`text-[10px] font-medium ${mutedClass}`}>Your answer</p>
                  <p className="mt-1 leading-relaxed">{myAnswer}</p>
                </div>
              )}
              {partnerAnswer ? (
                <div
                  className={`rounded-2xl border p-3.5 ${
                    dark
                      ? "border-white/10 bg-white/[0.03]"
                      : "border-black/[0.06] bg-white/80"
                  }`}
                >
                  <p className={`text-[10px] font-medium ${mutedClass}`}>
                    {partnerDisplay}
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {myAnswer ? partnerAnswer : "Answered! Write yours to reveal it."}
                  </p>
                </div>
              ) : (
                <p className={`text-xs ${mutedClass}`}>
                  Waiting for {partnerDisplay}&apos;s answer today.
                </p>
              )}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitDailyAnswer();
            }}
            className="mt-4 flex gap-2"
          >
            <input
              type="text"
              maxLength={280}
              value={answerDraft}
              onChange={(e) => setAnswerDraft(e.target.value)}
              placeholder={myAnswer ? "Update your answer…" : "Write your answer…"}
              className={`min-w-0 flex-1 rounded-xl border px-3.5 py-2.5 text-xs outline-none ${fieldClass}`}
            />
            <button
              type="submit"
              disabled={!answerDraft.trim()}
              className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-medium text-white transition active:scale-95 disabled:opacity-40 ${theme.accentBg}`}
            >
              Share
            </button>
          </form>
        </div>

        {/* Shared Bucket List */}
        <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-lg font-medium tracking-tight">
              Shared bucket list
            </h2>
            {bucketList.length > 0 && (
              <span className={`text-xs tabular-nums ${mutedClass}`}>
                {doneCount} of {bucketList.length} done
              </span>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addBucketItem();
            }}
            className="mt-3.5 flex gap-2"
          >
            <input
              type="text"
              maxLength={140}
              value={bucketDraft}
              onChange={(e) => setBucketDraft(e.target.value)}
              placeholder="Watch sunrise on a rooftop…"
              className={`min-w-0 flex-1 rounded-xl border px-3.5 py-2.5 text-xs outline-none ${fieldClass}`}
            />
            <button
              type="submit"
              disabled={!bucketDraft.trim()}
              aria-label="Add bucket list item"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition active:scale-95 disabled:opacity-40 ${theme.accentBg}`}
            >
              <Plus size={16} />
            </button>
          </form>

          <div className="mt-3.5 max-h-[280px] space-y-1.5 overflow-y-auto pr-0.5 ls-scroll">
            {bucketList.length === 0 ? (
              <p className={`py-6 text-center text-xs ${mutedClass}`}>
                Add places to visit, late-night drives, or small things to try together.
              </p>
            ) : (
              bucketList.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-2.5 rounded-2xl px-3 py-2.5 transition-colors ${subtleSurface}`}
                >
                  <button
                    type="button"
                    onClick={() => toggleBucketItem(item.id)}
                    aria-label={item.done ? "Mark incomplete" : "Mark complete"}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      item.done
                        ? `border-transparent text-white ${theme.accentBg}`
                        : dark
                        ? "border-white/25"
                        : "border-black/20"
                    }`}
                  >
                    {item.done && <Check size={12} />}
                  </button>
                  <span
                    className={`min-w-0 flex-1 text-xs leading-snug ${
                      item.done ? "line-through opacity-55" : ""
                    }`}
                  >
                    {item.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeBucketItem(item.id)}
                    aria-label="Remove item"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg opacity-50 transition hover:text-red-500 hover:opacity-100 ${mutedClass}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Little Love Notes */}
        <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-medium tracking-tight">
              Shared notes
            </h2>
            <button
              type="button"
              onClick={useComplimentPrompt}
              className={`inline-flex items-center gap-1 text-xs font-medium transition hover:opacity-80 ${theme.accentText}`}
            >
              <Sparkles size={13} />
              <span>Kind line</span>
            </button>
          </div>

          <div className="mt-3.5 space-y-2">
            <input
              type="text"
              maxLength={60}
              value={noteTitleDraft}
              onChange={(e) => setNoteTitleDraft(e.target.value)}
              placeholder="Title (optional)"
              className={`w-full rounded-xl border px-3.5 py-2 text-xs outline-none ${fieldClass}`}
            />
            <div className="flex gap-2">
              <textarea
                rows={2}
                maxLength={500}
                value={noteBodyDraft}
                onChange={(e) => setNoteBodyDraft(e.target.value)}
                placeholder="Leave a little note for them to find…"
                className={`min-w-0 flex-1 resize-none rounded-xl border px-3.5 py-2 text-xs leading-relaxed outline-none ${fieldClass}`}
              />
              <button
                type="button"
                onClick={addSharedNote}
                disabled={!noteBodyDraft.trim()}
                className={`self-end rounded-xl px-4 py-2.5 text-xs font-medium text-white transition active:scale-95 disabled:opacity-40 ${theme.accentBg}`}
              >
                Post
              </button>
            </div>
          </div>

          <div className="mt-3.5 max-h-[240px] space-y-2 overflow-y-auto pr-0.5 ls-scroll">
            {sharedNotes.length === 0 ? (
              <p className={`py-6 text-center text-xs ${mutedClass}`}>
                Quiet notes, grocery lists, or little reminders synced privately.
              </p>
            ) : (
              sharedNotes.map((note) => (
                <div
                  key={note.id}
                  className={`rounded-2xl p-3.5 ${subtleSurface}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {note.title && (
                        <p className="truncate text-xs font-semibold">
                          {note.title}
                        </p>
                      )}
                      <p className="mt-0.5 whitespace-pre-wrap text-xs leading-relaxed opacity-90">
                        {note.body}
                      </p>
                      <p className={`mt-1.5 text-[10px] ${mutedClass}`}>
                        {note.author === myRole ? "You" : partnerDisplay}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSharedNote(note.id)}
                      aria-label="Delete note"
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg opacity-45 transition hover:text-red-500 hover:opacity-100 ${mutedClass}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Important Dates */}
      <div className={`rounded-[26px] border p-5 shadow-sm backdrop-blur-xl ${panelClass}`}>
        <div className="flex items-center gap-2">
          <CalendarHeart size={17} className="text-rose-500" />
          <h2 className="font-display text-lg font-medium tracking-tight">
            Important dates
          </h2>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            addImportantDate();
          }}
          className="mt-3.5 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            maxLength={48}
            value={dateTitleDraft}
            onChange={(e) => setDateTitleDraft(e.target.value)}
            placeholder="Anniversary, birthday, trip…"
            className={`min-w-0 flex-1 rounded-xl border px-3.5 py-2 text-xs outline-none ${fieldClass}`}
          />
          <input
            type="date"
            value={dateValueDraft}
            onChange={(e) => setDateValueDraft(e.target.value)}
            className={`rounded-xl border px-3 py-2 text-xs outline-none ${fieldClass}`}
          />
          <button
            type="submit"
            disabled={!dateTitleDraft.trim() || !dateValueDraft}
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-medium text-white transition active:scale-95 disabled:opacity-40 ${theme.accentBg}`}
          >
            Add date
          </button>
        </form>

        {importantDates.length > 0 ? (
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {importantDates.map((d) => (
              <div
                key={d.id}
                className={`flex items-center justify-between gap-2 rounded-2xl px-3.5 py-3 ${subtleSurface}`}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{d.title}</p>
                  <p className={`mt-0.5 text-[11px] tabular-nums ${mutedClass}`}>
                    {formatShortDate(d.date)} · {countdownLabel(d.date)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeImportantDate(d.id)}
                  aria-label="Remove date"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg opacity-45 transition hover:text-red-500 hover:opacity-100 ${mutedClass}`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className={`mt-3 text-xs ${mutedClass}`}>
            Keep anniversaries, birthdays, and upcoming plans in one place.
          </p>
        )}
      </div>
    </div>
  );
}
