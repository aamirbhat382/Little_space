export interface CompressedImage {
  bytes: Uint8Array;
  mime: string;
  width: number;
  height: number;
}

export async function compressImageForEncryption(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<CompressedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    let source: CanvasImageSource;
    let natW = 0;
    let natH = 0;

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not read image"));
        el.src = objectUrl;
      });
      source = img;
      natW = img.naturalWidth || 1;
      natH = img.naturalHeight || 1;
    } catch (imgErr) {
      if (typeof createImageBitmap === "function") {
        try {
          const bmp = await createImageBitmap(file);
          source = bmp;
          natW = bmp.width || 1;
          natH = bmp.height || 1;
        } catch {
          if (file.size <= 2.5 * 1024 * 1024) {
            return {
              bytes: new Uint8Array(await file.arrayBuffer()),
              mime: file.type || "image/jpeg",
              width: 0,
              height: 0,
            };
          }
          throw imgErr;
        }
      } else if (file.size <= 2.5 * 1024 * 1024) {
        return {
          bytes: new Uint8Array(await file.arrayBuffer()),
          mime: file.type || "image/jpeg",
          width: 0,
          height: 0,
        };
      } else {
        throw imgErr;
      }
    }

    const scale = Math.min(1, maxDimension / Math.max(natW, natH));
    const width = Math.max(1, Math.round(natW * scale));
    const height = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not process image");
    }
    ctx.drawImage(source, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) {
      throw new Error("Could not encode image");
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    return {
      bytes,
      mime: "image/jpeg",
      width,
      height,
    };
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
