const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.85;

function toJpegFileName(originalName: string): string {
  const base = originalName.replace(/\.[^/.]+$/, "") || "fis";
  return `${base}.jpg`;
}

async function decodeWithOrientation(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // imageOrientation desteklenmiyorsa veya decode başarısızsa <img> ile dene
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Görsel tarayıcıda açılamadı."));
      el.src = objectUrl;
    });

    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Görseli tarayıcıda EXIF yönünü koruyarak en fazla 1600px boyutuna küçültür
 * ve JPEG formatına çevirir. HEIC gibi tarayıcıda çözülemeyen formatlarda
 * orijinal dosyayı olduğu gibi döndürür.
 */
export async function preprocessReceiptImage(file: File): Promise<File> {
  // Zaten örnek PNG gibi küçük bir PNG ise yeniden sıkıştırmadan sadece büyük/farklı olanları dönüştür
  const isHeic = file.type === "image/heic" || file.type === "image/heif";
  if (isHeic) {
    // Çoğu masaüstü tarayıcı HEIC çözemez; deneyip hata alırsa orijinali gönder
    try {
      const decoded = await decodeWithOrientation(file);
      decoded.cleanup();
    } catch {
      return file;
    }
  }

  try {
    const decoded = await decodeWithOrientation(file);
    try {
      const { width, height } = decoded;
      if (width <= 0 || height <= 0) {
        return file;
      }

      const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * scale));
      const targetHeight = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      // Şeffaf PNG arka planlarını beyaza boya
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      decoded.draw(ctx, targetWidth, targetHeight);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), "image/jpeg", JPEG_QUALITY);
      });

      if (!blob || blob.size === 0) {
        return file;
      }

      return new File([blob], toJpegFileName(file.name), {
        type: "image/jpeg",
      });
    } finally {
      decoded.cleanup();
    }
  } catch {
    // Tarayıcı decode edemezse orijinal dosyayı gönder, sunucu kontrol etsin
    return file;
  }
}
