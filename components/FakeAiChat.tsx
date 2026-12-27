"use client";

import { useRef, useState } from "react";
import { Bot, LockKeyhole, RotateCcw, Send } from "lucide-react";

interface AiMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
}

const INITIAL_THREAD: AiMessage[] = [
  {
    id: "ai-1",
    role: "user",
    text: "Help me organize a simple evening routine.",
    createdAt: Date.now() - 3600000,
  },
  {
    id: "ai-2",
    role: "assistant",
    text: "Here is a calm 3-step evening routine:\n1. Write down 3 small things you finished today.\n2. Set out what you need for tomorrow morning.\n3. Put screens aside 20 minutes before sleep.",
    createdAt: Date.now() - 3590000,
  },
];

const QUICK_PROMPTS = [
  "Plan my day",
  "3 focus tips",
  "Draft a polite note",
];

function generateAssistantReply(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes("plan") || lower.includes("schedule") || lower.includes("day")) {
    return "Here is a light structure for your day:\n• Morning: Pick 1 main priority before checking messages.\n• Afternoon: Take a 10-minute walk or stretch break.\n• Evening: Review tomorrow's top task and unwind.";
  }
  if (lower.includes("focus") || lower.includes("study") || lower.includes("tip")) {
    return "Three practical focus tips:\n1. Work in 25-minute blocks with a 5-minute pause.\n2. Keep only one tab or notebook open at a time.\n3. Start with the smallest 2-minute step to build momentum.";
  }
  if (lower.includes("email") || lower.includes("note") || lower.includes("draft") || lower.includes("polite")) {
    return "Here is a clean, polite draft:\n\n\"Hi — thank you for checking in. I'm currently wrapping up a few things and will follow up with the details shortly. Appreciate your patience!\"";
  }
  if (lower.includes("summarize") || lower.includes("summary")) {
    return "Share the points you'd like condensed, and I can turn them into 3 short bullet takeaways for your notes.";
  }
  return `Got it. Here's a quick way to break down "${prompt.slice(0, 48)}${prompt.length > 48 ? "…" : ""}":\n• Clarify the main goal in one sentence.\n• List the next concrete step you can finish in 10 minutes.\n• Keep any extra ideas saved in Today's page for later.`;
}

interface FakeAiChatProps {
  dark: boolean;
  onLock: () => void;
}

export function FakeAiChat({ dark, onLock }: FakeAiChatProps) {
  const [messages, setMessages] = useState<AiMessage[]>(INITIAL_THREAD);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const panel = dark
    ? "bg-[#222320]/90 border-[#343530]"
    : "bg-[#fffdf9]/90 border-[#e4dbce]";
  const muted = dark ? "text-[#a49f94]" : "text-[#7d7567]";

  function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;

    const userMsg: AiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
      createdAt: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setThinking(true);

    window.setTimeout(() => {
      const reply: AiMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: generateAssistantReply(trimmed),
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, reply]);
      setThinking(false);
      window.requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: "smooth",
        });
      });
    }, 550);
  }

  return (
    <section className="ls-fade-up mx-auto flex min-h-0 w-full max-w-[760px] flex-1 flex-col">
      <div
        className={`mb-3 flex items-center justify-between rounded-[22px] border px-4 py-3 shadow-sm backdrop-blur-xl ${panel}`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-full ${
              dark ? "bg-[#35332d] text-[#e2d8c5]" : "bg-[#eae2d4] text-[#5a5345]"
            }`}
          >
            <Bot size={19} />
          </div>
          <div>
            <p className="font-display text-[15px] font-medium tracking-tight">
              Quiet Assistant
            </p>
            <p className={`text-[11px] ${muted}`}>
              {thinking ? "Writing reply…" : "Local study & writing helper"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMessages(INITIAL_THREAD)}
            aria-label="Reset conversation"
            className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full transition-colors ${muted} ${
              dark ? "hover:bg-[#31322e]" : "hover:bg-[#efe9de]"
            }`}
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-label="Close assistant"
            className={`flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full transition-colors ${muted} ${
              dark ? "hover:bg-[#31322e]" : "hover:bg-[#efe9de]"
            }`}
          >
            <LockKeyhole size={16} />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="ls-scroll min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pb-3 pr-1"
      >
        {messages.map((m) => {
          const isUser = m.role === "user";
          return (
            <div
              key={m.id}
              className={`ls-msg-in flex ${isUser ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[82%] rounded-[22px] px-4 py-3 text-[14px] leading-relaxed shadow-[0_1px_3px_rgba(0,0,0,0.06)] ${
                  isUser
                    ? "rounded-br-md bg-gradient-to-br from-[#615a4b] to-[#4f483b] text-white"
                    : dark
                    ? "rounded-bl-md border border-[#383933] bg-[#292a26] text-[#f1ece3]"
                    : "rounded-bl-md border border-[#e6ded2] bg-[#fffdf9] text-[#24211b]"
                }`}
              >
                <p className="whitespace-pre-wrap">{m.text}</p>
              </div>
            </div>
          );
        })}
        {thinking && (
          <div className="flex justify-start">
            <div
              className={`inline-flex items-center gap-1 rounded-[22px] rounded-bl-md px-4 py-3.5 ${
                dark
                  ? "border border-[#383933] bg-[#292a26]"
                  : "border border-[#e6ded2] bg-[#fffdf9]"
              }`}
              aria-label="Writing reply"
            >
              <span className="ls-typing-dot h-2 w-2 rounded-full bg-current opacity-60" />
              <span
                className="ls-typing-dot h-2 w-2 rounded-full bg-current opacity-60"
                style={{ animationDelay: "160ms" }}
              />
              <span
                className="ls-typing-dot h-2 w-2 rounded-full bg-current opacity-60"
                style={{ animationDelay: "320ms" }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="mb-2.5 flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => ask(q)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${panel} ${
              dark ? "hover:bg-[#2d2e29]" : "hover:bg-[#f4eee4]"
            }`}
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(draft);
        }}
        className={`flex items-center gap-2 rounded-[24px] border p-1.5 pl-4 shadow-sm backdrop-blur-xl ${panel}`}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask for a summary, plan, or draft…"
          className={`min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none ${
            dark ? "placeholder:text-[#847f76]" : "placeholder:text-[#9c9385]"
          }`}
        />
        <button
          type="submit"
          disabled={!draft.trim() || thinking}
          aria-label="Send prompt"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#5a5345] text-white transition active:scale-95 disabled:opacity-40"
        >
          <Send size={17} />
        </button>
      </form>
    </section>
  );
}
