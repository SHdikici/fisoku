Yazılım Gerçekleme ve Test dersinde hocamız Dr. Öğr. Üyesi Nurettin Şenyer bu kez şöyle bir ödev verdi: Hacker News, Y Combinator ve RFS listelerini inceleyip 2026'da öne çıkan bir ürün seçmek, yapay zekâyla en azından bir klonunu geliştirmek ve tercihen yerelleştirip yenilik katarak bitmiş bir ürün ortaya koymak.

Araştırmam beni Y Combinator'ın W26 dönemine kabul edilen EigenPal'e götürdü. EigenPal, işletmelerin fatura ve fiş gibi karmaşık belgelerini yapay zekâyla işleyen bir girişim. Ben de bu fikrin sadeleştirilmiş ve Türkçeye uyarlanmış bir versiyonunu geliştirdim: FişOku 🧾

🔍 Fiş okuma: Fiş fotoğrafı yüklendiğinde işletme adı, tarih, toplam, KDV ve kategori alanları Gemini (gemini-3.5-flash-lite) ile otomatik çıkarılıyor.
🛡️ Tahmin yok: Okunamayan alanlar tahmin edilmeden boş bırakılıyor. Gerçek bir fişle denediğimde gelen geçici 503 hatasını loglardan yakalayıp otomatik tekrar deneme ve nedene göre ayrılmış Türkçe hata mesajları ekledim.
✏️ Düzenleme ve çıktı: Çıkarılan kayıtlar düzeltilebilir bir tabloda görünüyor, değişiklikler tarayıcının localStorage belleğinde saklanıyor ve tek tıkla Excel uyumlu CSV olarak indirilebiliyor.
📱 Ön işleme ve bilgilendirme: Yüklenen fotoğraflar gönderilmeden önce tarayıcıda yönü korunarak küçültülüp JPEG'e çevriliyor. Görselin Google Gemini API'ye gönderildiği de arayüzde açıkça belirtiliyor.
🧪 Hızlı deneme: Hesap veya veritabanı yok; kurgusal örnek fişle tek tıkla denenebiliyor. /api/extract ucunda 4 MB boyut ve basit istek sınırlaması da mevcut.

Projeyi Antigravity ile geliştirdim. Süreçte en çok öğreten kısım, arayüzü çıkarmaktan çok dönen sonuçları fişteki değerlerle tek tek doğrulamak, sunucu loglarından gerçek hatayı (503 yoğunluk) yakalamak ve modeli tahmin yapmamaya zorlamaktı.

🎥 Tanıtım videosu: https://youtube.com/shorts/2DJrSVd6x2o
💻 Kaynak kod: https://github.com/SHdikici/fisoku
🌐 Hemen dene: https://fisoku.vercel.app
