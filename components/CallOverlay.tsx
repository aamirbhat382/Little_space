"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Heart,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneIncoming,
  PhoneOff,
  RefreshCw,
  Video,
} from "lucide-react";
import { sendCallSignal, type CallSignalPayload } from "@/lib/transport";
import type { Role } from "@/lib/types";

export interface IncomingCallOffer {
  callId: string;
  callType: "audio" | "video";
  sdp: RTCSessionDescriptionInit;
}

export interface CallSessionProps {
  code: string;
  myRole: Role;
  partnerLabel: string;
  partnerAvatar?: string | null;
  mode: "outgoing" | "incoming";
  callType: "audio" | "video";
  callId: string;
  soundEnabled?: boolean;
  initialOffer?: RTCSessionDescriptionInit;
  incomingSignals: CallSignalPayload[];
  incomingReaction?: { id: number; emoji: string } | null;
  onSendReaction?: (emoji: string) => void;
  onBroadcastSignal?: (
    signalType: "offer" | "answer" | "ice" | "hangup" | "reject" | "busy",
    data: Record<string, unknown>
  ) => void;
  onClose: (outcome: "completed" | "missed" | "declined", durationSec: number) => void;
}

const CALL_REACTIONS = ["❤️", "😘", "😂", "🥰", "🥹", "🔥"];

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

export function CallOverlay({
  code,
  myRole,
  partnerLabel,
  partnerAvatar = null,
  mode,
  callType,
  callId,
  soundEnabled = true,
  initialOffer,
  incomingSignals,
  incomingReaction = null,
  onSendReaction,
  onBroadcastSignal,
  onClose,
}: CallSessionProps) {
  const [phase, setPhase] = useState<
    "ringing" | "connecting" | "connected" | "reconnecting"
  >("ringing");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(callType === "audio");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [minimized, setMinimized] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [reactBarOpen, setReactBarOpen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorText, setErrorText] = useState("");
  const [callReactions, setCallReactions] = useState<
    Array<{ id: number; left: number; emoji: string; size: number }>
  >([]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const closedRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const phaseRef = useRef(phase);
  const heartSeqRef = useRef(1);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Keep video elements bound when restoring from minimized pill
  useEffect(() => {
    if (!minimized && callType === "video") {
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      if (remoteVideoRef.current && remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
    }
  }, [minimized, callType]);

  const emitSignal = useCallback(
    async (
      signalType: "offer" | "answer" | "ice" | "hangup" | "reject" | "busy",
      data: Record<string, unknown>
    ) => {
      const payload = { ...data, callId };
      onBroadcastSignal?.(signalType, payload);
      await sendCallSignal(code, myRole, signalType, payload).catch(
        () => undefined
      );
    },
    [callId, code, myRole, onBroadcastSignal]
  );

  const cleanupMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
  }, []);

  const finishCall = useCallback(
    (outcome: "completed" | "missed" | "declined") => {
      if (closedRef.current) return;
      closedRef.current = true;
      const duration = startedAtRef.current
        ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        : 0;
      cleanupMedia();
      onClose(outcome, duration);
    },
    [cleanupMedia, onClose]
  );

  const createPeer = useCallback(
    (stream: MediaStream) => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;

      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((t) => remoteStream.addTrack(t));
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void emitSignal("ice", { candidate: event.candidate.toJSON() });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          if (!startedAtRef.current) startedAtRef.current = Date.now();
          setPhase("connected");
        } else if (pc.connectionState === "disconnected") {
          setPhase("reconnecting");
          try {
            pc.restartIce?.();
          } catch {
            // Ignore unsupported restartIce
          }
        } else if (
          pc.connectionState === "failed" ||
          pc.connectionState === "closed"
        ) {
          finishCall(startedAtRef.current ? "completed" : "missed");
        }
      };

      return pc;
    },
    [emitSignal, finishCall]
  );

  const startLocalMedia = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video:
        callType === "video"
          ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }
          : false,
    });
    localStreamRef.current = stream;
    if (localVideoRef.current && callType === "video") {
      localVideoRef.current.srcObject = stream;
    }
    return stream;
  }, [callType]);

  // Outgoing call setup
  useEffect(() => {
    if (mode !== "outgoing") return;
    let cancelled = false;

    (async () => {
      try {
        const stream = await startLocalMedia();
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const pc = createPeer(stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await emitSignal("offer", {
          callType,
          sdp: pc.localDescription?.toJSON(),
        });
      } catch (err) {
        if (!cancelled) {
          setErrorText(
            err instanceof Error
              ? err.message
              : "Microphone or camera permission is required for calls."
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [callType, createPeer, emitSignal, mode, startLocalMedia]);

  // Soft incoming ringtone using Web Audio API (respects sound toggle)
  useEffect(() => {
    if (mode !== "incoming" || phase !== "ringing" || !soundEnabled) return;
    let ctx: AudioContext | null = null;
    let timer: number | null = null;

    const ringOnce = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        ctx = ctx || new AudioCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.18);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.46);
      } catch {
        // Autoplay policy may block sound before user tap
      }
    };

    ringOnce();
    timer = window.setInterval(ringOnce, 2000);
    return () => {
      if (timer !== null) window.clearInterval(timer);
      ctx?.close().catch(() => undefined);
    };
  }, [mode, phase, soundEnabled]);

  // Live duration timer while connected
  useEffect(() => {
    if (phase !== "connected" && phase !== "reconnecting") return;
    const id = window.setInterval(() => {
      if (startedAtRef.current) {
        setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Unanswered call timeout (45 seconds)
  useEffect(() => {
    if (phase !== "ringing") return;
    const timer = window.setTimeout(() => {
      if (mode === "outgoing") {
        void emitSignal("hangup", {});
      }
      finishCall("missed");
    }, 45000);
    return () => window.clearTimeout(timer);
  }, [emitSignal, finishCall, mode, phase]);

  // Process incoming WebRTC signals
  useEffect(() => {
    for (const sig of incomingSignals) {
      if (processedSignalIdsRef.current.has(sig.id)) continue;
      if (sig.data?.callId && sig.data.callId !== callId) continue;
      processedSignalIdsRef.current.add(sig.id);

      if (sig.signalType === "reject") {
        finishCall("declined");
        return;
      }
      if (sig.signalType === "hangup") {
        finishCall(startedAtRef.current ? "completed" : "missed");
        return;
      }

      const pc = pcRef.current;
      if (!pc) {
        if (sig.signalType === "ice" && sig.data?.candidate) {
          pendingIceRef.current.push(
            sig.data.candidate as RTCIceCandidateInit
          );
        }
        continue;
      }

      if (sig.signalType === "answer" && sig.data?.sdp) {
        setPhase("connecting");
        void pc
          .setRemoteDescription(
            new RTCSessionDescription(
              sig.data.sdp as RTCSessionDescriptionInit
            )
          )
          .then(async () => {
            for (const c of pendingIceRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => undefined);
            }
            pendingIceRef.current = [];
          })
          .catch(() => undefined);
      } else if (sig.signalType === "ice" && sig.data?.candidate) {
        const cand = sig.data.candidate as RTCIceCandidateInit;
        if (pc.remoteDescription) {
          void pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
        } else {
          pendingIceRef.current.push(cand);
        }
      }
    }
  }, [callId, finishCall, incomingSignals]);

  useEffect(() => {
    return () => cleanupMedia();
  }, [cleanupMedia]);

  async function acceptIncoming() {
    if (!initialOffer) return;
    setPhase("connecting");
    try {
      const stream = await startLocalMedia();
      const pc = createPeer(stream);
      await pc.setRemoteDescription(new RTCSessionDescription(initialOffer));
      for (const c of pendingIceRef.current) {
        await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => undefined);
      }
      pendingIceRef.current = [];
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await emitSignal("answer", { sdp: pc.localDescription?.toJSON() });
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : "Could not access microphone or camera."
      );
    }
  }

  function handleDeclineOrHangup() {
    if (mode === "incoming" && phaseRef.current === "ringing") {
      void emitSignal("reject", {});
      finishCall("declined");
    } else {
      void emitSignal("hangup", {});
      finishCall(startedAtRef.current ? "completed" : "missed");
    }
  }

  function toggleMute() {
    if (!localStreamRef.current) return;
    const next = !muted;
    localStreamRef.current
      .getAudioTracks()
      .forEach((t) => (t.enabled = !next));
    setMuted(next);
  }

  function toggleCamera() {
    if (!localStreamRef.current) return;
    const next = !cameraOff;
    localStreamRef.current
      .getVideoTracks()
      .forEach((t) => (t.enabled = !next));
    setCameraOff(next);
  }

  async function flipCamera() {
    if (callType !== "video" || !localStreamRef.current || !pcRef.current) return;
    const nextFacing = facingMode === "user" ? "environment" : "user";
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      const sender = pcRef.current
        .getSenders()
        .find((s) => s.track?.kind === "video");
      if (sender) {
        await sender.replaceTrack(newTrack);
      }

      const oldTracks = localStreamRef.current.getVideoTracks();
      oldTracks.forEach((t) => {
        localStreamRef.current?.removeTrack(t);
        t.stop();
      });
      localStreamRef.current.addTrack(newTrack);
      newTrack.enabled = !cameraOff;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setFacingMode(nextFacing);
    } catch {
      // Single-camera devices quietly ignore flip
    }
  }

  const spawnEmojiRain = useCallback((emoji: string) => {
    const batch = Array.from({ length: 6 }, (_, i) => ({
      id: heartSeqRef.current++,
      left: 16 + Math.random() * 68 + (i % 2 === 0 ? -4 : 4),
      emoji,
      size: 24 + (i % 3) * 8,
    }));
    setCallReactions((prev) => [...prev.slice(-14), ...batch]);
    window.setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setCallReactions((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 1900);
  }, []);

  useEffect(() => {
    if (incomingReaction?.emoji) {
      spawnEmojiRain(incomingReaction.emoji);
    }
  }, [incomingReaction, spawnEmojiRain]);

  function sendCallReaction(emoji: string) {
    spawnEmojiRain(emoji);
    setReactBarOpen(false);
    onSendReaction?.(emoji);
  }

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");
  const statusLine = errorText
    ? errorText
    : phase === "connected"
    ? `${mm}:${ss}`
    : phase === "reconnecting"
    ? `Reconnecting · ${mm}:${ss}`
    : mode === "incoming"
    ? `Incoming ${callType} call…`
    : phase === "connecting"
    ? "Connecting…"
    : "Ringing…";

  if (minimized) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        <div className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-[460px] items-center justify-between gap-2 rounded-full border border-white/15 bg-[#191a17]/95 px-4 py-2 text-white shadow-2xl backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                phase === "connected"
                  ? "bg-emerald-400"
                  : phase === "reconnecting"
                  ? "animate-pulse bg-amber-400"
                  : "animate-pulse bg-sky-400"
              }`}
            />
            <span className="truncate text-sm font-medium">{partnerLabel}</span>
            <span className="shrink-0 text-xs tabular-nums text-white/70">
              {phase === "connected" ? `${mm}:${ss}` : statusLine}
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"}
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                muted ? "bg-white text-[#171815]" : "bg-white/15 text-white"
              }`}
            >
              {muted ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
            <button
              type="button"
              onClick={() => setMinimized(false)}
              aria-label="Return to call"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white"
            >
              <Maximize2 size={14} />
            </button>
            <button
              type="button"
              onClick={handleDeclineOrHangup}
              aria-label="End call"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-white"
            >
              <PhoneOff size={14} />
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <div
      onClick={() => {
        if (callType === "video" && phase === "connected") {
          setControlsVisible((v) => !v);
        }
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden bg-[#151613] px-5 py-8 text-[#f5f2ec]"
    >
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Subtle ambient glow for audio calls */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(620px_480px_at_50%_38%,rgba(165,130,115,0.22),transparent_65%)]"
      />

      {callType === "video" && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 h-full w-full object-cover opacity-95"
        />
      )}

      {/* Floating emoji reaction rain overlay inside call */}
      {callReactions.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        >
          {callReactions.map((r) => (
            <span
              key={r.id}
              style={{ left: `${r.left}%`, fontSize: `${r.size}px` }}
              className="ls-float-heart absolute bottom-24 leading-none drop-shadow-lg"
            >
              {r.emoji}
            </span>
          ))}
        </div>
      )}

      {/* Top bar with minimize button */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 flex w-full max-w-[680px] items-center justify-between transition-opacity duration-200 ${
          controlsVisible || phase !== "connected" ? "opacity-100" : "opacity-0"
        }`}
      >
        <button
          type="button"
          onClick={() => setMinimized(true)}
          aria-label="Minimize call to chat"
          title="Keep chatting during call"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-md transition hover:bg-black/55"
        >
          <Minimize2 size={17} />
        </button>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-3 py-1 text-[11px] font-medium tabular-nums backdrop-blur-md">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              phase === "connected"
                ? "bg-emerald-400"
                : phase === "reconnecting"
                ? "animate-pulse bg-amber-400"
                : "animate-pulse bg-sky-400"
            }`}
          />
          <span>{phase === "connected" ? `Encrypted · ${mm}:${ss}` : "Encrypted call"}</span>
        </span>
        {callType === "video" && phase !== "ringing" ? (
          <button
            type="button"
            onClick={() => void flipCamera()}
            aria-label="Flip camera"
            title="Switch front/back camera"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white backdrop-blur-md transition hover:bg-black/55"
          >
            <RefreshCw size={17} />
          </button>
        ) : (
          <span className="w-10" />
        )}
      </div>

      {/* Center avatar / status */}
      <div
        className={`relative z-10 text-center transition-opacity duration-200 ${
          callType === "video" && phase === "connected"
            ? "pointer-events-none opacity-0"
            : "opacity-100"
        }`}
      >
        <div className="relative mx-auto mb-5 flex h-24 w-24 items-center justify-center">
          {(phase === "ringing" || phase === "connecting") && (
            <>
              <span className="ls-ripple absolute inset-0 rounded-full border border-white/25" />
              <span
                className="ls-ripple absolute inset-0 rounded-full border border-white/20"
                style={{ animationDelay: "1.1s" }}
              />
            </>
          )}
          <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-white/20 bg-white/10 shadow-xl backdrop-blur-md">
            {partnerAvatar ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={partnerAvatar}
                alt={partnerLabel}
                className="h-full w-full object-cover"
              />
            ) : callType === "video" ? (
              <Video size={32} />
            ) : (
              <Phone size={32} />
            )}
          </div>
        </div>
        <h2 className="font-display text-3xl font-medium tracking-tight">
          {partnerLabel}
        </h2>
        <p className="mt-2 text-sm tabular-nums text-white/85">{statusLine}</p>
      </div>

      {/* Local video preview PIP */}
      {callType === "video" && (
        <video
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          className={`relative z-10 h-36 w-24 self-end rounded-2xl border border-white/25 bg-black/60 object-cover shadow-2xl transition-opacity sm:h-44 sm:w-28 ${
            cameraOff ? "opacity-30" : "opacity-100"
          }`}
        />
      )}

      {/* Quick Reaction Bar */}
      {reactBarOpen && (controlsVisible || phase !== "connected") && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="ls-menu-pop relative z-20 mb-2 flex items-center gap-1 rounded-full border border-white/20 bg-black/65 px-2.5 py-1.5 shadow-2xl backdrop-blur-xl"
        >
          {CALL_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => sendCallReaction(emoji)}
              aria-label={`Send ${emoji} reaction`}
              className="flex h-10 w-10 items-center justify-center rounded-full text-2xl transition-transform hover:scale-125 active:scale-90"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Control bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-10 flex items-center gap-3 rounded-full border border-white/15 bg-black/45 px-5 py-3 shadow-2xl backdrop-blur-xl transition-opacity duration-200 ${
          controlsVisible || phase !== "connected" ? "opacity-100" : "opacity-0"
        }`}
      >
        {mode === "incoming" && phase === "ringing" ? (
          <>
            <button
              type="button"
              onClick={handleDeclineOrHangup}
              aria-label="Decline call"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition hover:bg-red-500 active:scale-95"
            >
              <PhoneOff size={22} />
            </button>
            <button
              type="button"
              onClick={() => void acceptIncoming()}
              aria-label="Accept call"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition hover:bg-emerald-500 active:scale-95"
            >
              <PhoneIncoming size={22} />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"}
              className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 ${
                muted
                  ? "bg-white text-[#171815]"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {muted ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
            {callType === "video" && (
              <button
                type="button"
                onClick={toggleCamera}
                aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 ${
                  cameraOff
                    ? "bg-white text-[#171815]"
                    : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                {cameraOff ? <CameraOff size={20} /> : <Camera size={20} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setReactBarOpen((v) => !v)}
              aria-label="Quick react during call"
              className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-90 ${
                reactBarOpen
                  ? "bg-rose-500 text-white"
                  : "bg-rose-500/25 text-rose-300 hover:bg-rose-500/40"
              }`}
            >
              <Heart size={20} className={reactBarOpen ? "fill-white" : "fill-rose-400"} />
            </button>
            <button
              type="button"
              onClick={handleDeclineOrHangup}
              aria-label="End call"
              className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition hover:bg-red-500 active:scale-95"
            >
              <PhoneOff size={22} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
