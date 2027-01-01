export interface CompressedImage {
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

const MAX_RAW_PASSTHROUGH_BYTES = 1.4 * 1024 * 1024; // Keep crisp PNG screenshots / small photos untouched
const MAX_COMPRESSED_BYTES = 3.3 * 1024 * 1024; // Safely under 4 MB /api/media encrypted cap
const MAX_SAFE_FALLBACK_BYTES = 3.3 * 1024 * 1024;
const MAX_CANVAS_PIXELS = 4_000_000; // Prevents mobile GPU canvas OOM black frames

function isCanvasAllBlack(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): boolean {
  try {
    const cols = 6;
    const rows = 6;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = Math.min(width - 1, Math.floor(((x + 0.5) / cols) * width));
        const py = Math.min(height - 1, Math.floor(((y + 0.5) / rows) * height));
        const data = ctx.getImageData(px, py, 1, 1).data;
        if (data[3] > 0 && (data[0] > 4 || data[1] > 4 || data[2] > 4)) {
          return false;
        }
      }
    }
    return true;
  } catch {
    // If readback is blocked, assume OK rather than throwing
    return false;
  }
}

function inferImageMime(file: File): string {
  if (file.type && file.type.startsWith("image/")) return file.type;
  const lower = (file.name || "").toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".heic")) return "image/heic";
  if (lower.endsWith(".heif")) return "image/heif";
  return "image/jpeg";
}

function computeSafeDimensions(
  natW: number,
  natH: number,
  maxDimension: number
): { width: number; height: number } {
  let scale = Math.min(1, maxDimension / Math.max(natW, natH));
  if (natW * scale * natH * scale > MAX_CANVAS_PIXELS) {
    scale = Math.min(scale, Math.sqrt(MAX_CANVAS_PIXELS / (natW * natH)));
  }
  return {
    width: Math.max(1, Math.round(natW * scale)),
    height: Math.max(1, Math.round(natH * scale)),
  };
}

async function renderSourceToJpeg(
  source: CanvasImageSource,
  natW: number,
  natH: number,
  maxDimension: number,
  quality: number
): Promise<CompressedImage | null> {
  const attempts: Array<{ dim: number; q: number }> = [
    { dim: maxDimension, q: quality },
    { dim: Math.min(maxDimension, 1280), q: Math.min(quality, 0.72) },
    { dim: Math.min(maxDimension, 960), q: 0.58 },
  ];

  for (const step of attempts) {
    const { width, height } = computeSafeDimensions(natW, natH, step.dim);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    try {
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) return null;

      // Fill solid white first so transparent PNG screenshots never turn pure black in JPEG
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(source, 0, 0, width, height);

      if (isCanvasAllBlack(ctx, width, height)) {
        return null;
      }

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", step.q)
      );
      if (!blob || blob.size === 0) return null;

      if (blob.size <= MAX_COMPRESSED_BYTES || step === attempts[attempts.length - 1]) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return {
          bytes,
          mime: "image/jpeg",
          width,
          height,
        };
      }
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  return null;
}

async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read dimensions"));
      el.src = url;
    });
    return { width: img.naturalWidth || 0, height: img.naturalHeight || 0 };
  } catch {
    return { width: 0, height: 0 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressImageForEncryption(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<CompressedImage> {
  const safeMime = inferImageMime(file);
  const isDirectlyRenderable =
    safeMime === "image/png" ||
    safeMime === "image/jpeg" ||
    safeMime === "image/webp" ||
    safeMime === "image/gif";

  // Keep PNG screenshots & already-compact photos completely untouched to avoid canvas black-frame bugs
  if (
    isDirectlyRenderable &&
    maxDimension >= 1280 &&
    file.size > 0 &&
    file.size <= MAX_RAW_PASSTHROUGH_BYTES
  ) {
    const dims = await readImageDimensions(file);
    return {
      bytes: new Uint8Array(await file.arrayBuffer()),
      mime: safeMime,
      width: dims.width,
      height: dims.height,
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    // 1. Try HTMLImageElement with explicit decode() so mobile browsers finish rasterizing before drawImage
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.decoding = "sync";
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not read image"));
        el.src = objectUrl;
      });
      if (typeof img.decode === "function") {
        await img.decode().catch(() => undefined);
      }
      const natW = img.naturalWidth || 1;
      const natH = img.naturalHeight || 1;
      const rendered = await renderSourceToJpeg(img, natW, natH, maxDimension, quality);
      if (rendered) return rendered;
    } catch {
      // Fall through to ImageBitmap attempt
    }

    // 2. Fallback: createImageBitmap (handles some formats / large screenshots better on Android/iOS)
    if (typeof createImageBitmap === "function") {
      let bmp: ImageBitmap | null = null;
      try {
        bmp = await createImageBitmap(file);
        const rendered = await renderSourceToJpeg(
          bmp,
          bmp.width || 1,
          bmp.height || 1,
          maxDimension,
          quality
        );
        if (rendered) return rendered;
      } catch {
        // Fall through to raw passthrough
      } finally {
        bmp?.close();
      }
    }

    // 3. Last-resort safe passthrough (only for formats all phones can render; never silently ship undecodable HEIC/HEIF)
    if (
      isDirectlyRenderable &&
      file.size > 0 &&
      file.size <= MAX_SAFE_FALLBACK_BYTES
    ) {
      return {
        bytes: new Uint8Array(await file.arrayBuffer()),
        mime: safeMime,
        width: 0,
        height: 0,
      };
    }

    if (safeMime === "image/heic" || safeMime === "image/heif") {
      throw new Error(
        "This iPhone HEIC photo couldn't be converted — try sharing as JPG or taking a screenshot."
      );
    }

    throw new Error("Could not process image — try a smaller photo or screenshot");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export interface VideoMetadataInfo {
  durationSec: number;
  width: number;
  height: number;
}

export function readVideoMetadata(file: File): Promise<VideoMetadataInfo> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve({ durationSec: 0, width: 0, height: 0 });
    }, 4500);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const durationSec = Number.isFinite(video.duration)
        ? Math.max(0, Math.round(video.duration))
        : 0;
      const width = video.videoWidth || 0;
      const height = video.videoHeight || 0;
      cleanup();
      resolve({ durationSec, width, height });
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve({ durationSec: 0, width: 0, height: 0 });
    };

    video.src = url;
  });
}

export function formatMediaSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
