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
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image"));
      el.src = objectUrl;
    });

    const scale = Math.min(
      1,
      maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    );
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not process image");
    }
    ctx.drawImage(img, 0, 0, width, height);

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
