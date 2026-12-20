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
