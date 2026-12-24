export const RECEIPT_CATEGORIES = [
  "Market",
  "Yeme-İçme",
  "Ulaşım",
  "Akaryakıt",
  "Kırtasiye",
  "Sağlık",
  "Teknoloji",
  "Diğer",
] as const;

export interface ExtractedReceipt {
  isletme: string;
  tarih: string;
  toplam: string;
  kdv: string;
  kategori: string;
}

export interface ReceiptRecord extends ExtractedReceipt {
  id: string;
  dosyaAdi: string;
  eklenmeTarihi: string;
  ornekMi?: boolean;
}
