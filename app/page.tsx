"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, BookOpen, Check, CheckCheck, ChevronRight, CircleHelp, Copy, Heart, KeyRound, Lock, LockKeyhole, MessageCircle, Moon, MoreHorizontal, Plus, Send, Settings, ShieldCheck, Sparkles, Sun, Trash2, Wifi, WifiOff, X } from "lucide-react";
import { randomCode, roomFingerprint, unwrapVault, wrapVault } from "@/lib/crypto";
import { clearVault, getVault, loadMessages, saveMessages, saveProfile, setVault } from "@/lib/storage";
import { acknowledgePacket, receivePackets, sendPacket } from "@/lib/transport";
import type { ChatMessage, LocalProfile, Role, SecretData, Vault } from "@/lib/types";

type Screen = "home" | "setup" | "invite" | "chat" | "settings";

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [vault, setVaultState] = useState<Vault | null>(null);
  const [secret, setSecret] = useState<SecretData | null>(null);
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [phrase, setPhrase] = useState("");
  const [setupPhrase, setSetupPhrase] = useState("");
  const [nickname, setNickname] = useState("Me");
  const [joinCode, setJoinCode] = useState("");
  const [mode, setMode] = useState<"create" | "join">("create");
  const [inviteVisible, setInviteVisible] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState("A little space for thoughts, moments and things worth remembering.");
  const [dark, setDark] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getVault().then(setVaultState).catch(() => setError("This browser could not open local storage."));
    const savedNotes = localStorage.getItem("ls-journal-note"); if (savedNotes) setNotes(savedNotes);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  const fingerprint = useMemo(() => profile?.roomFingerprint || "", [profile]);

  async function unlock(value: string) {
    if (!vault) return;
    setError("");
    try {
      const raw = await unwrapVault(value, vault);
      const data = JSON.parse(raw) as SecretData;
      const fp = await roomFingerprint(data.code);
      const nextProfile: LocalProfile = { role: data.role, nickname: data.nickname, roomFingerprint: fp };
      setSecret(data); setProfile(nextProfile); setPhrase("");
      await saveProfile(nextProfile);
      const history = await loadMessages(fp, data.code); setMessages(history);
      setScreen("chat");
    } catch { setError("No matching note found."); }
  }

  async function createSpace() {
    if (setupPhrase.trim().length < 14) { setError("Use at least 14 characters or several random words."); return; }
    setBusy(true); setError("");
    try {
      const code = randomCode();
      const data: SecretData = { code, role: "A", nickname: nickname.trim() || "Me" };
      const encrypted = await wrapVault(setupPhrase, JSON.stringify(data));
      await setVault(encrypted); setVaultState(encrypted);
      const fp = await roomFingerprint(code);
      const p: LocalProfile = { role: "A", nickname: data.nickname, roomFingerprint: fp };
      setSecret(data); setProfile(p); await saveProfile(p); setMessages([]); setSetupPhrase(""); setScreen("invite");
    } catch { setError("Could not create your private space."); }
    finally { setBusy(false); }
  }

  async function joinSpace() {
    const code = joinCode.trim();
    if (!/^[A-Za-z0-9_-]{30,40}$/.test(code)) { setError("Check the invitation code and try again."); return; }
    if (setupPhrase.trim().length < 14) { setError("Use at least 14 characters or several random words."); return; }
    setBusy(true); setError("");
    try {
      const data: SecretData = { code, role: "B", nickname: nickname.trim() || "Me" };
      const encrypted = await wrapVault(setupPhrase, JSON.stringify(data));
      await setVault(encrypted); setVaultState(encrypted);
      const fp = await roomFingerprint(code);
      const p: LocalProfile = { role: "B", nickname: data.nickname, roomFingerprint: fp };
      setSecret(data); setProfile(p); await saveProfile(p); setMessages([]); setSetupPhrase(""); setScreen("chat");
    } catch { setError("Could not join this private space."); }
    finally { setBusy(false); }
  }

  async function refreshMessages() {
    if (!secret || !profile) return;
    try {
      const incoming = await receivePackets(secret.code, profile.role);
      setOnline(true);
      if (incoming.length) {
        const ids = new Set(messages.map((m) => m.id));
        const fresh = incoming.filter((item) => !ids.has(item.message.id));
        const merged = [...messages, ...fresh.map((item) => item.message)].sort((a,b) => a.createdAt-b.createdAt);
        await saveMessages(profile.roomFingerprint, secret.code, merged);
        setMessages(merged);
        await Promise.all(incoming.map((item) => acknowledgePacket(secret.code, profile.role, item.url)));
      }
    } catch { setOnline(false); }
  }

  useEffect(() => {
    if (!secret || !profile || screen !== "chat") return;
    void refreshMessages();
    const timer = window.setInterval(() => void refreshMessages(), 10000);
    return () => window.clearInterval(timer);
  }, [secret, profile, screen, messages]);

  async function send() {
    if (!secret || !profile || !draft.trim() || busy) return;
    const text = draft.trim(); const id = crypto.randomUUID();
    const message: ChatMessage = { id, text, sender: profile.role, createdAt: Date.now(), status: "pending" };
    const next = [...messages, message]; setMessages(next); setDraft("");
    await saveMessages(profile.roomFingerprint, secret.code, next);
    try {
      await sendPacket(secret.code, profile.role, text, id, message.createdAt);
      const updated = next.map((m) => m.id === id ? { ...m, status: "sent" as const } : m);
      setMessages(updated); await saveMessages(profile.roomFingerprint, secret.code, updated);
      setNotice("Message sent"); window.setTimeout(() => setNotice(""), 1800);
    } catch {
      setOnline(false); setNotice("Not sent yet — check your connection and retry."); window.setTimeout(() => setNotice(""), 3000);
    }
  }

  async function retryMessage(message: ChatMessage) {
    if (!secret || !profile) return;
    try {
      await sendPacket(secret.code, profile.role, message.text, message.id, message.createdAt);
      const updated = messages.map((m) => m.id === message.id ? { ...m, status: "sent" as const } : m);
      setMessages(updated); await saveMessages(profile.roomFingerprint, secret.code, updated);
    } catch { setNotice("Still waiting for a connection."); }
  }

  async function lockSpace() {
    setSecret(null); setProfile(null); setMessages([]); setScreen("home"); setPhrase(""); setError("");
  }

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && screen === "chat") void lockSpace();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [screen]);
  async function resetSpace() {
    if (!confirm("Remove this space and its local message history from this device? This cannot be undone.")) return;
    await clearVault(); localStorage.removeItem("ls-profile"); setVaultState(null); setSecret(null); setProfile(null); setMessages([]); setScreen("setup");
  }
  async function copyCode() {
    if (!secret) return;
    await navigator.clipboard.writeText(secret.code); setNotice("Invitation code copied"); window.setTimeout(() => setNotice(""), 1800);
  }

  const shell = dark ? "bg-[#20211f] text-[#eee9df]" : "bg-[#f5f2ec] text-[#292821]";
  const panel = dark ? "bg-[#2b2c29] border-[#41413c]" : "bg-[#fffdf8] border-[#e9e2d7]";
  const muted = dark ? "text-[#aaa79e]" : "text-[#898477]";
  const field = dark ? "bg-[#353631] border-[#4a4b44] text-white placeholder:text-[#99968c]" : "bg-[#f7f4ee] border-[#e8e1d6] text-[#292821] placeholder:text-[#a19a8d]";

  return <main className={`min-h-[100dvh] ${shell} transition-colors`}>
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col px-5 pb-8 pt-7">
      <header className="mb-8 flex items-center justify-between">
        <button onClick={() => screen === "chat" ? void lockSpace() : setScreen("home")} className="flex items-center gap-2 rounded-full" aria-label="Little Space home">
          <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${dark ? "bg-[#444239]" : "bg-[#e9e1d4]"}`}><BookOpen size={19}/></span>
          <span className="text-left"><span className="block text-[15px] font-semibold tracking-tight">little space</span><span className={`block text-[10px] tracking-[.16em] uppercase ${muted}`}>a quiet corner</span></span>
        </button>
        <div className="flex items-center gap-1">
          <button onClick={() => setDark(!dark)} className={`rounded-full p-2.5 ${dark ? "hover:bg-[#373832]" : "hover:bg-[#eae5dc]"}`} aria-label="Toggle theme">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
          {secret && <button onClick={() => setScreen("settings")} className={`rounded-full p-2.5 ${dark ? "hover:bg-[#373832]" : "hover:bg-[#eae5dc]"}`} aria-label="Settings"><MoreHorizontal size={20}/></button>}
        </div>
      </header>

      {screen === "setup" && <section className="my-auto space-y-5">
        <div className="text-center"><div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] ${dark ? "bg-[#444239]" : "bg-[#e9e1d4]"}`}><KeyRound size={27}/></div><h1 className="text-3xl font-semibold tracking-tight">A space for two.</h1><p className={`mt-2 text-sm ${muted}`}>Create a private space or join one with an invitation code.</p></div>
        <div className={`rounded-3xl border p-5 ${panel}`}>
          <div className={`mb-4 grid grid-cols-2 rounded-xl p-1 ${dark ? "bg-[#20211f]" : "bg-[#f2eee6]"}`}><button onClick={() => {setMode("create");setError("");}} className={`rounded-lg py-2 text-sm ${mode === "create" ? (dark ? "bg-[#45453e]" : "bg-white shadow-sm") : muted}`}>Create space</button><button onClick={() => {setMode("join");setError("");}} className={`rounded-lg py-2 text-sm ${mode === "join" ? (dark ? "bg-[#45453e]" : "bg-white shadow-sm") : muted}`}>Join space</button></div>
          <label className={`mb-1 block text-xs font-medium ${muted}`}>Your display name</label><input value={nickname} onChange={e=>setNickname(e.target.value)} maxLength={24} placeholder="What should they call you?" className={`mb-4 w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}/>
          {mode === "join" && <><label className={`mb-1 block text-xs font-medium ${muted}`}>Invitation code</label><input value={joinCode} onChange={e=>setJoinCode(e.target.value)} placeholder="Paste the code you received" autoCapitalize="none" autoCorrect="off" className={`mb-4 w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}/></>}
          <label className={`mb-1 block text-xs font-medium ${muted}`}>Your private unlock phrase</label><input type="password" value={setupPhrase} onChange={e=>setSetupPhrase(e.target.value)} placeholder="14+ characters or several words" autoComplete="new-password" className={`w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}/>
          <p className={`mt-2 text-[11px] leading-relaxed ${muted}`}>Use a strong phrase that is hard to guess. This phrase locks this device's local keys. It is not shared with the other person. Keep it safe: if you forget it, this device cannot unlock its saved space.</p>
          {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
          <button disabled={busy} onClick={() => mode === "create" ? void createSpace() : void joinSpace()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#625b4d] px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Please wait…" : mode === "create" ? "Create my space" : "Join private space"}<ChevronRight size={17}/></button>
        </div>
        <p className={`text-center text-[11px] ${muted}`}>No phone number · No account · Your messages are encrypted</p>
      </section>}

      {screen === "home" && <section className="flex flex-1 flex-col">
        <div className="mb-7 mt-3"><p className={`mb-2 text-xs uppercase tracking-[.2em] ${muted}`}>Your journal · {new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</p><h1 className="text-[34px] font-semibold leading-[1.12] tracking-[-.04em]">A little room<br/>to breathe.</h1><p className={`mt-3 max-w-[310px] text-sm leading-relaxed ${muted}`}>Collect your thoughts, keep small moments, and make space for what matters.</p></div>
        <div className={`rounded-[26px] border p-5 shadow-sm ${panel}`}><div className="mb-4 flex items-center justify-between"><span className={`text-[11px] font-semibold uppercase tracking-[.17em] ${muted}`}>Today's page</span><Sparkles size={16} className={muted}/></div><textarea value={notes} onChange={e=>{setNotes(e.target.value);localStorage.setItem("ls-journal-note",e.target.value);}} rows={6} className={`w-full resize-none bg-transparent text-[15px] leading-7 outline-none ${dark ? "text-[#eee9df]" : "text-[#514c42]"}`} placeholder="Write a little something…"/><div className={`mt-3 flex items-center justify-between border-t pt-3 ${dark ? "border-[#41413c]" : "border-[#eee8de]"}`}><span className={`text-[10px] ${muted}`}>A note just for this device</span><span className={`text-[10px] ${muted}`}>Saved here</span></div></div>
        <div className="mt-auto pt-8">
          {vault ? <div className={`rounded-2xl border p-4 ${panel}`}><div className="mb-3 flex items-center gap-2"><Lock size={15} className={muted}/><span className={`text-xs font-medium ${muted}`}>Open your private space</span></div><form onSubmit={e=>{e.preventDefault();void unlock(phrase);}} className="flex gap-2"><input type="password" value={phrase} onChange={e=>setPhrase(e.target.value)} placeholder="Search your notes…" autoComplete="current-password" className={`min-w-0 flex-1 rounded-xl border px-3 py-3 text-sm outline-none focus:border-[#a99a81] ${field}`}/><button aria-label="Open" className="rounded-xl bg-[#625b4d] px-4 text-white"><ArrowUpRight size={19}/></button></form>{error && <p className="mt-2 text-xs text-red-500">{error}</p>}</div> : <button onClick={()=>{setScreen("setup");setError("");}} className="flex w-full items-center justify-between rounded-2xl bg-[#625b4d] px-5 py-4 text-left text-white"><span><span className="block text-sm font-semibold">Create your private space</span><span className="mt-1 block text-xs text-white/70">A place only your paired devices can read.</span></span><ChevronRight size={19}/></button>}
          <p className={`mt-4 text-center text-[10px] ${muted}`}>Little Space · Keep the small things close.</p>
        </div>
      </section>}

      {screen === "invite" && secret && <section className="my-auto space-y-5"><div className="text-center"><div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[22px] ${dark ? "bg-[#444239]" : "bg-[#e9e1d4]"}`}><Heart size={27}/></div><h1 className="text-3xl font-semibold tracking-tight">Your space is ready.</h1><p className={`mt-2 text-sm ${muted}`}>Share this invitation code with the person you want to join.</p></div><div className={`rounded-3xl border p-5 ${panel}`}><p className={`mb-2 text-center text-[10px] uppercase tracking-[.18em] ${muted}`}>Private invitation code</p><div className={`break-all rounded-xl px-3 py-4 text-center font-mono text-[17px] tracking-wider ${dark ? "bg-[#20211f]" : "bg-[#f3efe7]"}`}>{secret.code}</div><button onClick={()=>void copyCode()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#b9ad99] px-4 py-3 text-sm"><Copy size={16}/> Copy invitation code</button><p className={`mt-3 text-[11px] leading-relaxed ${muted}`}>This code is the shared encryption secret. Send it privately, not in a public group. Anyone who obtains it may be able to join or read future messages.</p></div><button onClick={()=>setScreen("chat")} className="w-full rounded-xl bg-[#625b4d] px-4 py-3.5 text-sm font-semibold text-white">Continue to chat <ChevronRight className="ml-1 inline" size={17}/></button></section>}

      {screen === "chat" && secret && profile && <section className="flex min-h-[calc(100dvh-112px)] flex-1 flex-col">
        <div className={`mb-4 flex items-center justify-between rounded-2xl border px-4 py-3 ${panel}`}><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e7dfd1] text-[#625b4d]"><Heart size={18}/></div><div><p className="text-sm font-semibold">Our little space</p><p className={`mt-0.5 flex items-center gap-1 text-[10px] ${muted}`}><span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-green-500" : "bg-amber-500"}`}/>{online ? "Queue reachable · checking for messages" : "Waiting for connection"}</p></div></div><button onClick={()=>void refreshMessages()} className={`rounded-full p-2 ${muted}`} aria-label="Refresh messages"><Wifi size={17}/></button></div>
        <div className="mb-3 flex items-center justify-center gap-2"><span className={`rounded-full px-3 py-1 text-[10px] ${dark ? "bg-[#30312d] text-[#aaa79e]" : "bg-[#ebe6dc] text-[#898477]"}`}>Encrypted room · Room {fingerprint}</span></div>
        <div className="flex-1 space-y-3 overflow-y-auto pb-4" aria-live="polite">
          {messages.length === 0 && <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center"><div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ${dark ? "bg-[#30312d]" : "bg-[#ebe6dc]"}`}><MessageCircle size={22} className={muted}/></div><p className="text-sm font-medium">A quiet beginning.</p><p className={`mt-1 max-w-[230px] text-xs leading-relaxed ${muted}`}>When either of you sends a message, it will appear here.</p></div>}
          {messages.map(message => { const mine = message.sender === profile.role; return <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}><div className={`max-w-[83%] rounded-2xl px-4 py-3 ${mine ? "rounded-br-md bg-[#625b4d] text-white" : (dark ? "rounded-bl-md bg-[#353631]" : "rounded-bl-md bg-white border border-[#ebe5da]")}`}><p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">{message.text}</p><div className={`mt-1.5 flex items-center justify-end gap-1 text-[9px] ${mine ? "text-white/65" : muted}`}><span>{new Date(message.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</span>{mine && (message.status === "pending" ? <button onClick={()=>void retryMessage(message)} className="underline">retry</button> : message.status === "delivered" ? <CheckCheck size={12}/> : <Check size={12}/>)}</div></div></div>; })}
        </div>
        {notice && <p className={`mb-2 text-center text-xs ${muted}`}>{notice}</p>}
        <form onSubmit={e=>{e.preventDefault();void send();}} className={`sticky bottom-2 flex items-end gap-2 rounded-2xl border p-2 ${panel}`}><textarea value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();void send();}}} rows={1} maxLength={3000} placeholder="Write a message…" className={`max-h-28 min-h-[42px] flex-1 resize-y bg-transparent px-3 py-2.5 text-sm outline-none ${dark ? "placeholder:text-[#99968c]" : "placeholder:text-[#a19a8d]"}`}/><button type="submit" disabled={!draft.trim()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#625b4d] text-white disabled:opacity-40" aria-label="Send message"><Send size={17}/></button></form>
        <p className={`mt-2 text-center text-[9px] ${muted}`}>Messages are encrypted before leaving this device. Keep this app open to receive messages.</p>
      </section>}

      {screen === "settings" && secret && profile && <section className="space-y-4"><button onClick={()=>setScreen("chat")} className={`mb-2 flex items-center gap-2 text-sm ${muted}`}><ArrowLeft size={16}/> Back to chat</button><h1 className="text-3xl font-semibold tracking-tight">Your space</h1><div className={`rounded-2xl border p-4 ${panel}`}><p className={`text-xs ${muted}`}>Connected room</p><p className="mt-1 font-mono text-sm">{fingerprint}</p><p className={`mt-2 text-xs ${muted}`}>Your device: {profile.role === "A" ? "Creator" : "Joined device"}</p></div><div className={`rounded-2xl border p-4 ${panel}`}><p className="text-sm font-semibold">Invitation code</p><p className={`mt-1 text-xs ${muted}`}>Keep this code private. Anyone with it may be able to access the shared room.</p><button onClick={()=>setShowCode(!showCode)} className="mt-3 rounded-lg border px-3 py-2 text-xs">{showCode ? "Hide code" : "Reveal invitation code"}</button>{showCode && <div className="mt-3 break-all rounded-lg bg-black/5 p-3 font-mono text-xs">{secret.code}</div>}<button onClick={()=>void copyCode()} className="mt-2 flex items-center gap-2 text-xs underline"><Copy size={13}/> Copy code</button></div><button onClick={()=>void lockSpace()} className={`flex w-full items-center gap-3 rounded-2xl border p-4 text-left ${panel}`}><LockKeyhole size={18}/><span><span className="block text-sm font-medium">Lock this device</span><span className={`text-xs ${muted}`}>Return to the journal screen.</span></span></button><button onClick={()=>void resetSpace()} className="flex w-full items-center gap-3 rounded-2xl border border-red-200 p-4 text-left text-red-600"><Trash2 size={18}/><span><span className="block text-sm font-medium">Remove local space</span><span className="text-xs text-red-400">Delete this device's local keys and history.</span></span></button><p className={`text-[11px] leading-relaxed ${muted}`}>Removing this device does not erase the other person's copy or already queued messages. It also cannot revoke a code already shared; create a new room if the invitation secret is exposed.</p></section>}
    </div>
  </main>;
}
