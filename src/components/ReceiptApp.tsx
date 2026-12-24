"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  Download,
  EyeOff,
  FileSpreadsheet,
  Info,
  Loader2,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { downloadReceiptsCsv } from "@/lib/csv";
import { preprocessReceiptImage } from "@/lib/image-preprocess";
import { generateSampleReceiptFile } from "@/lib/sample-receipt";
import {
  RECEIPT_CATEGORIES,
  type ExtractedReceipt,
  type ReceiptRecord,
} from "@/types/receipt";

const STORAGE_KEY = "fisoku_kayitlar_v1";
const MAX_ORIGINAL_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

export default function ReceiptApp() {
  const [records, setRecords] = useState<ReceiptRecord[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ReceiptRecord[];
        if (Array.isArray(parsed)) {
          setRecords(parsed);
        }
      }
    } catch {
      // Bozuk localStorage verisi varsa sessizce sıfırla
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Kota aşımı durumunda sessiz geç
    }
  }, [records, hydrated]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const scrollToWorkspace = () => {
    workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const setPreviewFromFile = (file: File) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setPreviewName(file.name);
  };

  const processReceiptFile = async (file: File, options?: { isSample?: boolean }) => {
    setError(null);
    setStatusMessage(null);

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Lütfen JPEG, PNG, WEBP veya HEIC biçiminde bir görsel seçin.");
      return;
    }

    if (file.size === 0) {
      setError("Seçilen dosya boş görünüyor.");
      return;
    }

    if (file.size > MAX_ORIGINAL_FILE_SIZE_BYTES) {
      setError("Dosya boyutu çok büyük (en fazla 15 MB). Lütfen daha küçük bir görsel seçin.");
      return;
    }

    setIsLoading(true);

    try {
      const processedFile = options?.isSample
        ? file
        : await preprocessReceiptImage(file);

      if (processedFile.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
        setError("Görsel küçültüldükten sonra hâlâ 4 MB sınırını aşıyor. Lütfen kırparak tekrar deneyin.");
        return;
      }

      setPreviewFromFile(processedFile);

      const formData = new FormData();
      formData.append("file", processedFile);

      const response = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as Partial<ExtractedReceipt> & {
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error || "Fiş işlenemedi. Lütfen tekrar deneyin.");
        return;
      }

      const newRecord: ReceiptRecord = {
        id: crypto.randomUUID(),
        isletme: payload.isletme ?? "",
        tarih: payload.tarih ?? "",
        toplam: payload.toplam ?? "",
        kdv: payload.kdv ?? "",
        kategori: payload.kategori ?? "",
        dosyaAdi: file.name,
        eklenmeTarihi: new Date().toISOString(),
        ornekMi: options?.isSample,
      };

      setRecords((prev) => [newRecord, ...prev]);

      const emptyCount = [
        newRecord.isletme,
        newRecord.tarih,
        newRecord.toplam,
        newRecord.kdv,
        newRecord.kategori,
      ].filter((v) => !v).length;

      if (emptyCount > 0) {
        setStatusMessage(
          `Fiş eklendi. Okunamayan ${emptyCount} alan tahmin edilmeden boş bırakıldı; tablodan elle düzeltebilirsiniz.`
        );
      } else {
        setStatusMessage("Fiş başarıyla okundu ve tabloya eklendi. Gerekirse alanları düzenleyebilirsiniz.");
      }
    } catch {
      setError("Sunucuya bağlanılamadı. Lütfen bağlantınızı kontrol edip tekrar deneyin.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void processReceiptFile(file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processReceiptFile(file);
    }
  };

  const handleTrySample = async () => {
    setError(null);
    setStatusMessage(null);
    try {
      const sampleFile = await generateSampleReceiptFile();
      await processReceiptFile(sampleFile, { isSample: true });
    } catch {
      setError("Örnek fiş oluşturulamadı. Lütfen tekrar deneyin.");
    }
  };

  const updateField = (
    id: string,
    field: keyof ExtractedReceipt,
    value: string
  ) => {
    setRecords((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const deleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAllRecords = () => {
    setRecords([]);
    setStatusMessage("Tüm kayıtlar tarayıcı belleğinden temizlendi.");
  };

  return (
    <div className="min-h-screen bg-[#f7f9f8] text-slate-900">
      {/* Üst Çubuk */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
              <ScanLine className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight text-slate-900">
              FişOku
            </span>
          </div>
          <button
            type="button"
            onClick={scrollToWorkspace}
            className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 sm:text-sm"
          >
            Hemen dene
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Kısa Tanıtım Bölümü */}
        <section className="py-12 sm:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
              <Sparkles className="h-3.5 w-3.5" />
              Yapay zekâ destekli belge okuma
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.12]">
              Fişleri saniyeler içinde düzenli tabloya dönüştürün
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
              Fiş fotoğrafını yükleyin; işletme, tarih, toplam, KDV ve kategori
              alanları otomatik çıkarılsın. Eksik kalan alanlar tahmin edilmeden
              boş bırakılır, son kontrol her zaman sizdedir.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={scrollToWorkspace}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-teal-800 sm:w-auto"
              >
                Hemen dene
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  scrollToWorkspace();
                  void handleTrySample();
                }}
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                Örnek fiş dene
              </button>
            </div>
          </div>

          {/* 3 Temel Özellik */}
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <ScanLine className="h-4.5 w-4.5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                Beş temel alanı çıkarır
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Fiş görselinden işletme adı, tarih, toplam, KDV ve kategori
                bilgilerini tek seferde ayırır.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <EyeOff className="h-4.5 w-4.5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tahmin yok, kontrol sizde
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Okunamayan alanlar boş bırakılır. Tüm hücreleri tabloda anında
                düzeltip doğrulayabilirsiniz.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                <FileSpreadsheet className="h-4.5 w-4.5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tarayıcıda kalır, CSV iner
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Hesap veya veritabanı yoktur. Kayıtlarınız yalnızca bu tarayıcıda
                saklanır ve tek tıkla CSV olarak indirilir.
              </p>
            </div>
          </div>
        </section>

        {/* Çalışma Alanı */}
        <section
          ref={workspaceRef}
          id="calisma-alani"
          className="scroll-mt-20 pb-16"
        >
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-950 sm:text-xl">
                  Fiş yükle ve verileri kontrol et
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  JPEG, PNG, WEBP veya HEIC • En fazla 4 MB
                </p>
              </div>
              <button
                type="button"
                onClick={handleTrySample}
                disabled={isLoading}
                className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-medium text-teal-800 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                Örnek fiş dene
              </button>
            </div>

            {/* Gizlilik Bilgilendirmesi */}
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 sm:text-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                <strong>Veri bilgilendirmesi:</strong> Yüklediğiniz fiş görseli,
                metin çıkarımı için sunucu üzerinden{" "}
                <strong>Google Gemini API</strong>&apos;ye gönderilir. Kişisel
                veya hassas bilgi içeren fişleri paylaşmadan önce kontrol edin.
              </p>
            </div>

            {/* Yükleme Alanı + Önizleme */}
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => !isLoading && fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !isLoading) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex min-h-[190px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition md:col-span-2 ${
                  isDragging
                    ? "border-teal-600 bg-teal-50/70"
                    : "border-slate-300 bg-slate-50/70 hover:border-teal-500 hover:bg-teal-50/30"
                } ${isLoading ? "cursor-wait opacity-80" : ""}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {isLoading ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-teal-700" />
                    <p className="mt-3 text-sm font-medium text-slate-900">
                      Fiş okunuyor...
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Okunamayan alanlar boş bırakılacak.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-teal-700 shadow-sm ring-1 ring-slate-200">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-900">
                      Fiş fotoğrafı seçmek için tıklayın veya buraya sürükleyin
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Net, düz çekilmiş fotoğraflarda sonuç daha iyi olur.
                    </p>
                  </>
                )}
              </div>

              <div className="flex min-h-[190px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3">
                {previewUrl ? (
                  <>
                    <img
                      src={previewUrl}
                      alt={previewName || "Yüklenen fiş önizlemesi"}
                      className="max-h-48 w-auto rounded-lg object-contain shadow-sm"
                    />
                    <span className="mt-2 max-w-full truncate text-xs text-slate-500">
                      {previewName}
                    </span>
                  </>
                ) : (
                  <p className="text-center text-xs leading-relaxed text-slate-400">
                    Son yüklenen fişin önizlemesi burada görünür.
                  </p>
                )}
              </div>
            </div>

            {/* Durum / Hata Mesajları */}
            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {error}
              </div>
            )}
            {statusMessage && !error && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"
              >
                {statusMessage}
              </div>
            )}

            {/* Düzeltilebilir Tablo */}
            <div className="mt-8">
              <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Çıkarılan fişler ({records.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Hücrelere tıklayarak doğrudan düzenleme yapabilirsiniz.
                    Değişiklikler otomatik olarak tarayıcıda saklanır.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadReceiptsCsv(records)}
                    disabled={records.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
                  >
                    <Download className="h-4 w-4" />
                    CSV indir
                  </button>
                  {records.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllRecords}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-red-700 sm:text-sm"
                    >
                      <Trash2 className="h-4 w-4" />
                      Tümünü temizle
                    </button>
                  )}
                </div>
              </div>

              {records.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center text-sm text-slate-500">
                  Henüz fiş eklenmedi. Yukarıdan bir fotoğraf yükleyin veya{" "}
                  <button
                    type="button"
                    onClick={handleTrySample}
                    disabled={isLoading}
                    className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-800"
                  >
                    örnek fiş deneyin
                  </button>
                  .
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="min-w-[260px] px-3 py-3">İşletme</th>
                        <th className="px-3 py-3">Tarih</th>
                        <th className="px-3 py-3">Toplam</th>
                        <th className="px-3 py-3">KDV</th>
                        <th className="px-3 py-3">Kategori</th>
                        <th className="w-12 px-3 py-3 text-right">Sil</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {records.map((record) => (
                        <tr key={record.id} className="hover:bg-slate-50/60">
                          <td className="p-2">
                            <input
                              type="text"
                              aria-label="İşletme"
                              value={record.isletme}
                              placeholder="Okunamadı"
                              onChange={(e) =>
                                updateField(record.id, "isletme", e.target.value)
                              }
                              className="w-full min-w-[240px] rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-slate-900 placeholder:text-slate-300 focus:border-teal-500 focus:bg-white focus:outline-none"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              aria-label="Tarih"
                              value={record.tarih}
                              placeholder="GG.AA.YYYY"
                              onChange={(e) =>
                                updateField(record.id, "tarih", e.target.value)
                              }
                              className="w-32 rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-slate-900 placeholder:text-slate-300 focus:border-teal-500 focus:bg-white focus:outline-none"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              aria-label="Toplam"
                              value={record.toplam}
                              placeholder="Okunamadı"
                              onChange={(e) =>
                                updateField(record.id, "toplam", e.target.value)
                              }
                              className="w-28 rounded-lg border border-transparent bg-transparent px-2 py-1.5 font-medium text-slate-900 placeholder:text-slate-300 focus:border-teal-500 focus:bg-white focus:outline-none"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              aria-label="KDV"
                              value={record.kdv}
                              placeholder="Okunamadı"
                              onChange={(e) =>
                                updateField(record.id, "kdv", e.target.value)
                              }
                              className="w-28 rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-slate-900 placeholder:text-slate-300 focus:border-teal-500 focus:bg-white focus:outline-none"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              aria-label="Kategori"
                              value={record.kategori}
                              onChange={(e) =>
                                updateField(record.id, "kategori", e.target.value)
                              }
                              className="w-full min-w-[128px] rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none"
                            >
                              <option value="">Seçilmedi</option>
                              {RECEIPT_CATEGORIES.map((category) => (
                                <option key={category} value={category}>
                                  {category}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2 text-right">
                            <button
                              type="button"
                              aria-label="Satırı sil"
                              onClick={() => deleteRecord(record.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Alt Bilgi */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 sm:text-left">
          <p>FişOku • Yapay zekâ destekli fiş okuma aracı</p>
          <p>Veriler tarayıcınızda saklanır; görsel işleme için Google Gemini API kullanılır.</p>
        </div>
      </footer>
    </div>
  );
}
