import type { ReceiptRecord } from "@/types/receipt";

function escapeCsvCell(value: string): string {
  const safe = value ?? "";
  if (/[",;\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function downloadReceiptsCsv(records: ReceiptRecord[]): void {
  const headers = ["İşletme", "Tarih", "Toplam", "KDV", "Kategori", "Dosya Adı"];
  const rows = records.map((r) => [
    r.isletme,
    r.tarih,
    r.toplam,
    r.kdv,
    r.kategori,
    r.dosyaAdi,
  ]);

  const csvBody = [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(";"))
    .join("\r\n");

  // Excel'de Türkçe karakterlerin düzgün görünmesi için UTF-8 BOM
  const blob = new Blob(["\uFEFF" + csvBody], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "fisoku-kayitlar.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
