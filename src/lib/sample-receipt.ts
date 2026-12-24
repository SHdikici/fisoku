// Kurgusal bir Türk market fişini tarayıcıda yüksek çözünürlüklü PNG olarak üretir.
export async function generateSampleReceiptFile(): Promise<File> {
  const width = 560;
  const height = 820;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Tarayıcı canvas desteğini başlatamadı.");
  }

  // Kâğıt arka plan
  ctx.fillStyle = "#fcfbf7";
  ctx.fillRect(0, 0, width, height);

  // Hafif çerçeve
  ctx.strokeStyle = "#d6d3cb";
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  const centerX = width / 2;
  let y = 78;

  ctx.fillStyle = "#1c1917";
  ctx.textAlign = "center";
  ctx.font = "bold 28px monospace";
  ctx.fillText("KUZEY MARKET GIDA A.S.", centerX, y);

  y += 32;
  ctx.font = "18px monospace";
  ctx.fillText("ORNEK SUBE - KADIKOY / ISTANBUL", centerX, y);

  y += 26;
  ctx.font = "16px monospace";
  ctx.fillText("KURGU VERI - GERCEK FIS DEGILDIR", centerX, y);

  y += 30;
  ctx.textAlign = "left";
  ctx.font = "18px monospace";
  ctx.fillText("------------------------------------------", 42, y);

  y += 34;
  ctx.fillText("TARIH : 18.12.2026", 46, y);
  ctx.textAlign = "right";
  ctx.fillText("SAAT : 14:22", width - 46, y);

  y += 28;
  ctx.textAlign = "left";
  ctx.fillText("FIS NO: 0148", 46, y);

  y += 26;
  ctx.fillText("------------------------------------------", 42, y);

  const items: Array<[string, string, string]> = [
    ["SUT 1L (%1)", "1 x 42,00", "42,00"],
    ["ZEYTINYAGI 1L (%1)", "1 x 285,00", "285,00"],
    ["FILTRE KAHVE 250G (%10)", "1 x 145,00", "145,00"],
    ["KAGIT HAVLU (%20)", "1 x 96,00", "96,00"],
    ["EKMEK (%1)", "2 x 12,50", "25,00"],
  ];

  y += 34;
  for (const [name, qty, price] of items) {
    ctx.textAlign = "left";
    ctx.font = "18px monospace";
    ctx.fillText(name, 46, y);
    y += 24;
    ctx.fillStyle = "#57534e";
    ctx.fillText(`  ${qty}`, 46, y);
    ctx.textAlign = "right";
    ctx.fillStyle = "#1c1917";
    ctx.fillText(`${price} TL`, width - 46, y);
    y += 38;
  }

  ctx.textAlign = "left";
  ctx.fillText("------------------------------------------", 42, y);

  y += 38;
  ctx.font = "bold 20px monospace";
  ctx.fillText("TOPKDV", 46, y);
  ctx.textAlign = "right";
  ctx.fillText("32,67 TL", width - 46, y);

  y += 40;
  ctx.textAlign = "left";
  ctx.font = "bold 28px monospace";
  ctx.fillText("TOPLAM", 46, y);
  ctx.textAlign = "right";
  ctx.fillText("593,00 TL", width - 46, y);

  y += 34;
  ctx.textAlign = "left";
  ctx.font = "18px monospace";
  ctx.fillText("------------------------------------------", 42, y);

  y += 36;
  ctx.fillText("ODEME: KREDI KARTI", 46, y);
  ctx.textAlign = "right";
  ctx.fillText("593,00 TL", width - 46, y);

  y += 60;
  ctx.textAlign = "center";
  ctx.font = "17px monospace";
  ctx.fillStyle = "#44403c";
  ctx.fillText("BIZI TERCIH ETTIGINIZ ICIN", centerX, y);
  y += 24;
  ctx.fillText("TESEKKUR EDERIZ", centerX, y);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error("Örnek fiş görseli oluşturulamadı."));
    }, "image/png");
  });

  return new File([blob], "ornek-fis-kuzey-market.png", { type: "image/png" });
}
