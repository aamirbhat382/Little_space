"use client";

import { useState } from "react";
import { LockKeyhole, Plus, StickyNote, Trash2 } from "lucide-react";
import { loadDecoyNotes, saveDecoyNotes } from "@/lib/storage";
import type { DecoyNote } from "@/lib/types";

interface DecoyNotesProps {
  dark: boolean;
  onLock: () => void;
}

export function DecoyNotes({ dark, onLock }: DecoyNotesProps) {
  const [notes, setNotes] = useState<DecoyNote[]>(() => loadDecoyNotes());
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const panel = dark
    ? "bg-[#222320]/95 border-[#343530]"
    : "bg-[#fffdf9]/95 border-[#e4dbce]";
  const muted = dark ? "text-[#a49f94]" : "text-[#7d7567]";
  const field = dark
    ? "bg-[#2c2d29] border-[#3d3e38] text-[#f0ebe2] placeholder:text-[#7f7b72]"
    : "bg-[#f5f0e7] border-[#e2d9cb] text-[#24211b] placeholder:text-[#9c9385]";

  function handleAdd() {
    if (!title.trim() && !body.trim()) return;
    const next: DecoyNote[] = [
      {
        id: `note-${Date.now()}`,
        title: title.trim() || "Untitled note",
        body: body.trim(),
        updatedAt: Date.now(),
      },
      ...notes,
    ];
    setNotes(next);
    saveDecoyNotes(next);
    setTitle("");
    setBody("");
    setAdding(false);
  }

  function handleDelete(id: string) {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    saveDecoyNotes(next);
  }

  return (
    <section className="ls-fade-up flex flex-1 flex-col pb-8">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight">
            Saved notes
          </h1>
          <p className={`mt-1 text-xs ${muted}`}>
            <span>Personal reminders</span>
            <span className="mx-1.5 opacity-50" aria-hidden="true">·</span>
            <span className="tabular-nums">{notes.length} {notes.length === 1 ? "note" : "notes"}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#5a5345] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4e473b] active:scale-[0.98]"
          >
            <Plus size={14} /> New note
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-label="Close notes"
            className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition-colors ${panel}`}
          >
            <LockKeyhole size={16} />
          </button>
        </div>
      </div>

      {adding && (
        <div className={`ls-fade-up mb-5 space-y-3 rounded-3xl border p-5 shadow-sm ${panel}`}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            className={`w-full rounded-xl border px-4 py-2.5 text-sm outline-none focus:border-[#9d907a] ${field}`}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="Write a quick reminder…"
            className={`w-full resize-none rounded-xl border px-4 py-2.5 text-sm leading-relaxed outline-none focus:border-[#9d907a] ${field}`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className={`rounded-xl px-4 py-2 text-xs font-medium ${muted}`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="rounded-xl bg-[#5a5345] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#4e473b]"
            >
              Save note
            </button>
          </div>
        </div>
      )}

      {notes.length === 0 ? (
        <div className={`rounded-3xl border p-12 text-center ${panel}`}>
          <StickyNote size={24} className={`mx-auto mb-3 opacity-70 ${muted}`} />
          <p className={`text-sm font-medium ${dark ? "text-[#ddd7cc]" : "text-[#474137]"}`}>
            No saved notes yet
          </p>
          <p className={`mt-1 text-xs ${muted}`}>
            Tap New note to keep a quick reminder on this device.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {notes.map((note) => (
            <article
              key={note.id}
              className={`flex flex-col justify-between rounded-3xl border p-5 transition-colors ${panel}`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-lg font-medium leading-snug tracking-tight">
                    {note.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleDelete(note.id)}
                    aria-label={`Delete ${note.title}`}
                    className={`rounded-lg p-1.5 opacity-55 transition hover:bg-red-500/10 hover:text-red-500 hover:opacity-100 ${muted}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                {note.body && (
                  <p className="mt-2 whitespace-pre-wrap text-[14px] leading-relaxed opacity-85">
                    {note.body}
                  </p>
                )}
              </div>
              <p className={`mt-4 border-t pt-3 text-[11px] tabular-nums ${dark ? "border-[#32332e]" : "border-[#ece4d8]"} ${muted}`}>
                Updated{" "}
                {new Date(note.updatedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
