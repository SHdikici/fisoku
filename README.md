# FişOku

**FişOku**, fiş fotoğraflarından işletme adı, tarih, toplam, KDV ve kategori bilgilerini çıkarıp düzeltilebilir bir tabloya dönüştüren sade bir Türkçe web uygulamasıdır.

## Ödev ve Seçilen Girişim
Bu proje, **Yazılım Gerçekleme ve Test** dersi kapsamında Hacker News, Y Combinator ve RFS incelemesiyle seçilen **EigenPal (YC W26)** girişiminden esinlenerek geliştirilmiştir. EigenPal, işletmelerin fatura ve fiş gibi karmaşık belgelerini yapay zekâyla işleyen bir belge otomasyon platformudur.

## Yerelleştirme ve Özellikler
- **Türkçe arayüz:** Tek sayfa, mobil uyumlu tasarım.
- **Akıllı alan çıkarımı:** Sunucu tarafında `/api/extract` üzerinden `gemini-3.5-flash-lite` ile işletme, tarih, toplam, KDV ve kategori çıkarımı.
- **Tahmin yok:** Okunamayan alanlar tahmin edilmeden boş bırakılır.
- **İstemci tarafı ön işleme:** Yüklenen fotoğraflar gönderilmeden önce tarayıcıda EXIF yönü korunarak en fazla 1600 px boyutuna küçültülüp JPEG formatına çevrilir.
- **Hata ayrımı ve koruma:** 4 MB dosya boyutu sınırı, IP başına dakikada 10 istek sınırlaması, geçici `503` hatalarında otomatik tekrar deneme ve nedene göre ayrılmış Türkçe hata mesajları.
- **Düzenlenebilir tablo & dışa aktarım:** Hücreler doğrudan düzenlenebilir, kayıtlar `localStorage`'da saklanır ve Excel uyumlu (UTF-8 BOM) CSV olarak indirilebilir.
- **Şeffaflık:** Yüklenen görselin Google Gemini API'ye gönderildiği arayüzde açıkça belirtilir. Hesap sistemi ve veritabanı yoktur.

## Kurulum

```bash
npm install
cp .env.example .env.local
```

`.env.local` dosyasına kendi `GEMINI_API_KEY` değerinizi ekleyin:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

Geliştirme sunucusunu başlatmak için:

```bash
npm run dev
```

Üretim derlemesi için:

```bash
npm run build
npm run start
```
