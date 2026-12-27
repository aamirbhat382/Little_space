export interface VideoCompressResult {
  file: File;
  compressed: boolean;
  width: number;
  height: number;
  durationSec: number;
}

function pickVideoMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const m of candidates) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

export function canCompressVideoInBrowser(): boolean {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return false;
  }
  const canvas = document.createElement("canvas");
  return typeof canvas.captureStream === "function" && Boolean(pickVideoMime());
}

/**
 * Compresses a video client-side using HTMLVideoElement + Canvas captureStream + MediaRecorder.
 * Falls back safely to the original file if unsupported, cancelled, or if output is larger.
 */
export async function compressVideoClientSide(
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<VideoCompressResult> {
  const fallback = (): VideoCompressResult => ({
    file,
    compressed: false,
    width: 0,
    height: 0,
    durationSec: 0,
  });

  if (!canCompressVideoInBrowser()) return fallback();
  const mime = pickVideoMime();
  if (!mime) return fallback();

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  const cleanup = () => {
    try {
      video.pause();
      video.removeAttribute("src");
      video.load();
    } catch {
      // Ignore
    }
    URL.revokeObjectURL(url);
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const t = window.setTimeout(() => reject(new Error("timeout")), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(t);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(t);
        reject(new Error("load failed"));
      };
    });

    const natW = video.videoWidth || 640;
    const natH = video.videoHeight || 360;
    const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
    if (durationSec <= 0 || durationSec > 360) {
      cleanup();
      return {
        file,
        compressed: false,
        width: natW,
        height: natH,
        durationSec: Math.round(durationSec),
      };
    }

    const maxDim = 720;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const width = Math.max(2, Math.round((natW * scale) / 2) * 2);
    const height = Math.max(2, Math.round((natH * scale) / 2) * 2);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      cleanup();
      return fallback();
    }

    const stream = canvas.captureStream(24);

    // Attach audio tracks from video captureStream when supported
    const captureVideo = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    const mediaSourceStream =
      captureVideo.captureStream?.() || captureVideo.mozCaptureStream?.();
    if (mediaSourceStream) {
      mediaSourceStream.getAudioTracks().forEach((track) => {
        stream.addTrack(track);
      });
    }

    // Target ~1.25 Mbps so a 60–90s clip fits effortlessly under 12–16 MB
    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 1_250_000,
      audioBitsPerSecond: 64_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const done = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mime;
        resolve(new Blob(chunks, { type: finalMime }));
      };
      recorder.onerror = () => reject(new Error("recorder error"));
    });

    let rafId = 0;
    let stopped = false;

    const abortHandler = () => {
      stopped = true;
      cancelAnimationFrame(rafId);
      if (recorder.state !== "inactive") recorder.stop();
    };
    signal?.addEventListener("abort", abortHandler, { once: true });

    const drawLoop = () => {
      if (stopped || video.paused || video.ended) return;
      ctx.drawImage(video, 0, 0, width, height);
      onProgress?.(Math.min(99, Math.round((video.currentTime / durationSec) * 100)));
      rafId = requestAnimationFrame(drawLoop);
    };

    recorder.start(250);
    // Unmute only when capturing audio track inside the browser stream
    video.muted = !mediaSourceStream || mediaSourceStream.getAudioTracks().length === 0;
    if (!video.muted) video.volume = 0.001;
    await video.play();
    drawLoop();

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
      if (signal?.aborted) resolve();
      signal?.addEventListener("abort", () => resolve(), { once: true });
    });

    stopped = true;
    cancelAnimationFrame(rafId);
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((t) => t.stop());

    if (signal?.aborted) {
      cleanup();
      return fallback();
    }

    const blob = await done;
    cleanup();
    onProgress?.(100);

    if (blob.size <= 0 || blob.size >= file.size) {
      return {
        file,
        compressed: false,
        width: natW,
        height: natH,
        durationSec: Math.round(durationSec),
      };
    }

    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    const outFile = new File([blob], `compressed-${Date.now()}.${ext}`, {
      type: blob.type || mime,
    });

    return {
      file: outFile,
      compressed: true,
      width,
      height,
      durationSec: Math.round(durationSec),
    };
  } catch {
    cleanup();
    return fallback();
  }
}

export async function compressAvatarDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image"));
      el.src = objectUrl;
    });
    const natW = img.naturalWidth || 1;
    const natH = img.naturalHeight || 1;
    const side = Math.min(natW, natH);
    const sx = Math.max(0, Math.round((natW - side) / 2));
    const sy = Math.max(0, Math.round((natH - side) / 2));

    const size = 192;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.78)
    );
    if (!blob) throw new Error("Could not encode avatar");
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read avatar"));
      reader.readAsDataURL(blob);
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
