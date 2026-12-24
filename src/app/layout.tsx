import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FişOku — Yapay Zekâ Destekli Fiş Okuma",
  description:
    "Fiş fotoğrafından işletme, tarih, toplam, KDV ve kategori alanlarını çıkaran sade Türkçe web aracı.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
