"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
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
  mode: "outgoing" | "incoming";
  callType: "audio" | "video";
  callId: string;
  initialOffer?: RTCSessionDescriptionInit;
  incomingSignals: CallSignalPayload[];
  onBroadcastSignal?: (
    signalType: "offer" | "answer" | "ice" | "hangup" | "reject" | "busy",
    data: Record<string, unknown>
  ) => void;
  onClose: (outcome: "completed" | "missed" | "declined", durationSec: number) => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export function CallOverlay({
  code,
  myRole,
  partnerLabel,
  mode,
  callType,
  callId,
  initialOffer,
  incomingSignals,
  onBroadcastSignal,
  onClose,
}: CallSessionProps) {
  const [phase, setPhase] = useState<"ringing" | "connecting" | "connected">(
    "ringing"
  );
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(callType === "audio");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorText, setErrorText] = useState("");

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

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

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
      audio: true,
      video: callType === "video" ? { facingMode: "user" } : false,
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

  // Soft incoming ringtone using Web Audio API
  useEffect(() => {
    if (mode !== "incoming" || phase !== "ringing") return;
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
  }, [mode, phase]);

  // Live duration timer while connected
  useEffect(() => {
    if (phase !== "connected") return;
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

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, "0");
  const ss = String(elapsedSec % 60).padStart(2, "0");

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden bg-[#171815] px-6 py-10 text-[#f5f2ec]">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Subtle ambient glow for audio calls */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(600px_480px_at_50%_36%,rgba(140,125,101,0.22),transparent_65%)]"
      />

      {callType === "video" && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
      )}

      <div className="relative z-10 mt-8 text-center">
        <div className="relative mx-auto mb-6 flex h-24 w-24 items-center justify-center">
          {(phase === "ringing" || phase === "connecting") && (
            <>
              <span className="ls-ripple absolute inset-0 rounded-full border border-white/25" />
              <span
                className="ls-ripple absolute inset-0 rounded-full border border-white/20"
                style={{ animationDelay: "1.1s" }}
              />
            </>
          )}
          <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-white/15 bg-white/10 shadow-xl backdrop-blur-md">
            {callType === "video" ? <Video size={30} /> : <Phone size={30} />}
          </div>
        </div>
        <h2 className="font-display text-3xl font-medium tracking-tight">
          {partnerLabel}
        </h2>
        <p className="mt-2 text-sm tabular-nums text-white/80">
          {errorText
            ? errorText
            : phase === "connected"
            ? `${mm}:${ss}`
            : mode === "incoming"
            ? `Incoming ${callType} call…`
            : phase === "connecting"
            ? "Connecting…"
            : "Ringing…"}
        </p>
        <p className="mt-1.5 text-[11px] text-white/50">
          End-to-end encrypted WebRTC call
        </p>
      </div>

      {callType === "video" && (
        <video
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          className="relative z-10 h-40 w-28 self-end rounded-2xl border border-white/20 bg-black/50 object-cover shadow-2xl"
        />
      )}

      <div className="relative z-10 flex items-center gap-4 rounded-full border border-white/15 bg-black/35 px-5 py-3.5 shadow-2xl backdrop-blur-xl">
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
