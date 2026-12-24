import { GoogleGenAI, Type } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { RECEIPT_CATEGORIES } from "@/types/receipt";

export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

// Basit bellek içi istek sınırlama (IP başına 60 saniyede en fazla 10 istek)
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const requestLog = new Map<string, number[]>();

const RETRY_DELAYS_MS = [700, 1500];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getClientKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (requestLog.get(clientKey) ?? []).filter((ts) => ts > windowStart);

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
    requestLog.set(clientKey, timestamps);
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  requestLog.set(clientKey, timestamps);

  if (requestLog.size > 500) {
    for (const [key, list] of requestLog.entries()) {
      const fresh = list.filter((ts) => ts > windowStart);
      if (fresh.length === 0) {
        requestLog.delete(key);
      } else {
        requestLog.set(key, fresh);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

function cleanString(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.trim();
}

function getErrorInfo(error: unknown): { status?: number; message: string } {
  if (error && typeof error === "object") {
    const err = error as { status?: number; message?: string };
    return {
      status: typeof err.status === "number" ? err.status : undefined,
      message: typeof err.message === "string" ? err.message : String(error),
    };
  }
  return { message: String(error) };
}

function isTransientError(error: unknown): boolean {
  const { status, message } = getErrorInfo(error);
  return (
    status === 503 ||
    status === 500 ||
    message.includes("UNAVAILABLE") ||
    message.includes("high demand")
  );
}

function classifyGeminiError(error: unknown): { status: number; userMessage: string } {
  const { status, message } = getErrorInfo(error);
  const upper = message.toUpperCase();

  if (status === 429 || upper.includes("RESOURCE_EXHAUSTED") || upper.includes("QUOTA")) {
    return {
      status: 429,
      userMessage:
        "Gemini API kotası veya istek sınırı aşıldı. Lütfen biraz bekleyip tekrar deneyin.",
    };
  }

  if (status === 503 || upper.includes("UNAVAILABLE") || upper.includes("HIGH DEMAND")) {
    return {
      status: 503,
      userMessage:
        "Gemini modeli şu an yoğun (503). Bu geçici bir durumdur; birkaç saniye sonra tekrar deneyin.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    upper.includes("API_KEY_INVALID") ||
    upper.includes("PERMISSION_DENIED")
  ) {
    return {
      status: 401,
      userMessage:
        "Gemini API anahtarı geçersiz veya yetkisiz. Lütfen .env.local dosyasını kontrol edin.",
    };
  }

  if (
    status === 400 ||
    upper.includes("INVALID_ARGUMENT") ||
    upper.includes("UNABLE TO PROCESS") ||
    upper.includes("IMAGE")
  ) {
    return {
      status: 422,
      userMessage:
        "Görsel okunamadı veya geçersiz görünüyor. Daha net bir JPEG/PNG fiş fotoğrafı yükleyin.",
    };
  }

  return {
    status: 502,
    userMessage: `Gemini API hatası nedeniyle fiş işlenemedi${status ? ` (HTTP ${status})` : ""}. Lütfen tekrar deneyin.`,
  };
}

export async function POST(request: NextRequest) {
  const clientKey = getClientKey(request);
  const limit = checkRateLimit(clientKey);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Çok fazla istek gönderildi. Lütfen ${limit.retryAfterSec} saniye sonra tekrar deneyin.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "Sunucu yapılandırması eksik: GEMINI_API_KEY .env.local dosyasında tanımlı değil.",
      },
      { status: 500 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Geçersiz istek gövdesi. Lütfen bir fiş görseli yükleyin." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Lütfen işlenecek bir fiş görseli seçin." },
      { status: 400 }
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { error: "Seçilen dosya boş görünüyor." },
      { status: 400 }
    );
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      {
        error: "Dosya boyutu 4 MB sınırını aşıyor. Daha küçük bir görsel yükleyin.",
      },
      { status: 413 }
    );
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return NextResponse.json(
      {
        error: "Desteklenmeyen dosya türü. JPEG, PNG, WEBP veya HEIC görsel yükleyin.",
      },
      { status: 400 }
    );
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString("base64");
    const ai = new GoogleGenAI({ apiKey });

    let response;
    let lastError: unknown;

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: "gemini-3.5-flash-lite",
          contents: [
            {
              inlineData: {
                mimeType: file.type,
                data: base64Data,
              },
            },
            {
              text: [
                "Bu görseldeki alışveriş fişinden yalnızca net olarak okunabilen bilgileri çıkar.",
                "KESİN KURAL: Okunamayan, kesik, bulanık, görünmeyen veya emin olmadığın her alanı mutlaka boş string (\"\") olarak bırak.",
                "Asla tahmin etme, uydurma veya KDV oranından geriye doğru hesaplama yapma.",
                "Alanlar:",
                "- isletme: Fişteki işletme/mağaza adı.",
                "- tarih: Fiş tarihi (mümkünse GG.AA.YYYY biçiminde).",
                "- toplam: Genel toplam tutarı (örneğin 348,50 TL; okunamıyorsa \"\").",
                "- kdv: Fişte açıkça yazan toplam KDV tutarı (örneğin 31,68 TL; fişte yoksa veya okunamıyorsa \"\").",
                `- kategori: Yalnızca şu listeden biri: ${RECEIPT_CATEGORIES.join(", ")}. İşletme/ürünlerden açıkça anlaşılamıyorsa \"\".`,
              ].join("\n"),
            },
          ],
          config: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isletme: { type: Type.STRING },
                tarih: { type: Type.STRING },
                toplam: { type: Type.STRING },
                kdv: { type: Type.STRING },
                kategori: { type: Type.STRING },
              },
              required: ["isletme", "tarih", "toplam", "kdv", "kategori"],
            },
          },
        });
        break;
      } catch (err) {
        lastError = err;
        const canRetry = attempt < RETRY_DELAYS_MS.length && isTransientError(err);
        if (canRetry) {
          console.warn(
            `Gemini geçici hata (deneme ${attempt + 1}/${RETRY_DELAYS_MS.length + 1}), tekrar deneniyor...`,
            getErrorInfo(err).status
          );
          await sleep(RETRY_DELAYS_MS[attempt]);
          continue;
        }
        throw lastError;
      }
    }

    const rawText = response?.text?.trim() ?? "";
    if (!rawText) {
      return NextResponse.json(
        {
          error:
            "Görsel okunamadı (model boş yanıt döndürdü). Daha net bir fiş fotoğrafı yükleyin.",
        },
        { status: 422 }
      );
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      console.error("JSON ayrıştırma hatası:", rawText);
      return NextResponse.json(
        {
          error:
            "Görselden yapılandırılmış veri çıkarılamadı. Daha net bir fiş fotoğrafı ile tekrar deneyin.",
        },
        { status: 422 }
      );
    }

    const rawKategori = cleanString(parsed.kategori);
    const validKategori = RECEIPT_CATEGORIES.includes(
      rawKategori as (typeof RECEIPT_CATEGORIES)[number]
    )
      ? rawKategori
      : "";

    return NextResponse.json({
      isletme: cleanString(parsed.isletme),
      tarih: cleanString(parsed.tarih),
      toplam: cleanString(parsed.toplam),
      kdv: cleanString(parsed.kdv),
      kategori: validKategori,
    });
  } catch (error) {
    console.error("Fiş işleme hatası:", error);
    const classified = classifyGeminiError(error);
    return NextResponse.json(
      { error: classified.userMessage },
      { status: classified.status }
    );
  }
}
