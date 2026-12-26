# Muxbox

YouTube, TikTok ve Instagram bağlantılarından reklamsız ve güvenli şekilde `MP4` (çözünürlük seçmeli), `MP3` ve görsel (tekil veya çoklu/carousel) indirmek için yerel web uygulaması.

## Özellikler

- **Otomatik Platform Algılama ve Dinamik Tema:** Bağlantı yapıştırıldığında platform otomatik tanınır ve arka plan teması yumuşak geçişle değişir (TikTok: siyah, YouTube: göz yormayan mat kırmızı, Instagram: pembe-sarı).
- **Esnek Formatlar:** `MP4` (mevcut çözünürlükler), `MP3` (`320 / 192 / 128 kbps`) ve **Görsel** indirme.
- **Çoklu / Carousel Desteği:** Instagram karma (video + fotoğraf) gönderilerinde her öğe için ayrı format seçimi ve birden fazla öğede otomatik `.zip` paketleme.

## Çalıştırma

Proje kök dizininde:

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Ardından tarayıcıda `http://localhost:5173` adresini açın.
