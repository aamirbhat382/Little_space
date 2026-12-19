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
    ? "bg-[#2b2c29] border-[#41413c]"
    : "bg-[#fffdf8] border-[#e9e2d7]";
  const muted = dark ? "text-[#aaa79e]" : "text-[#898477]";
  const field = dark
    ? "bg-[#353631] border-[#4a4b44] text-white placeholder:text-[#99968c]"
    : "bg-[#f7f4ee] border-[#e8e1d6] text-[#292821] placeholder:text-[#a19a8d]";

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
    <section className="flex flex-1 flex-col pb-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Saved notes</h1>
          <p className={`text-xs ${muted}`}>Personal reminders on this device</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-[#625b4d] px-3 py-2 text-xs font-medium text-white"
          >
            <Plus size={14} /> New
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-label="Close notes"
            className={`rounded-xl border p-2 ${panel}`}
          >
            <LockKeyhole size={16} />
          </button>
        </div>
      </div>

      {adding && (
        <div className={`mb-4 space-y-2.5 rounded-2xl border p-4 ${panel}`}>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            className={`w-full rounded-xl border px-3 py-2 text-sm outline-none ${field}`}
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            placeholder="Write a quick reminder…"
            className={`w-full resize-none rounded-xl border px-3 py-2 text-sm outline-none ${field}`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className={`rounded-lg px-3 py-1.5 text-xs ${muted}`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="rounded-lg bg-[#625b4d] px-3.5 py-1.5 text-xs font-medium text-white"
            >
              Save note
            </button>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {notes.length === 0 && (
          <div className={`rounded-2xl border p-8 text-center ${panel}`}>
            <StickyNote size={22} className={`mx-auto mb-2 ${muted}`} />
            <p className={`text-sm ${muted}`}>No saved notes yet.</p>
          </div>
        )}
        {notes.map((note) => (
          <article key={note.id} className={`rounded-2xl border p-4 ${panel}`}>
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-semibold">{note.title}</h2>
              <button
                type="button"
                onClick={() => handleDelete(note.id)}
                aria-label={`Delete ${note.title}`}
                className={`rounded p-1 opacity-60 hover:opacity-100 ${muted}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
            {note.body && (
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed opacity-85">
                {note.body}
              </p>
            )}
            <p className={`mt-2 text-[10px] ${muted}`}>
              Updated{" "}
              {new Date(note.updatedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
