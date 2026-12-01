# Test Akşamı Rehberi (Faz 5)

Amaç: arkadaş grubuyla **2 test akşamı**, kritik hata yok. Bu rehber kurulumu, oynanışı ve geri bildirim toplamayı anlatır.

## 1. Kurulum (host bilgisayar)

1. Herkes **aynı Wi-Fi** ağında olmalı (misafir ağları cihazları birbirinden ayırabilir).
2. Bilgisayarda depo kökünde:
   ```bash
   pnpm dev
   ```
   Oyun sunucusu (3001) ve Metro (8081) birlikte açılır. Terminalde bir QR kod çıkar.
3. **Windows Güvenlik Duvarı:** ilk açılışta Node.js için "özel ağlarda izin ver" sorusuna **İzin ver** deyin. Sorulmadıysa 3001 ve 8081 TCP portlarına gelen bağlantıya izin verin.
4. Uygulama sunucu adresini otomatik bulur (Metro'nun çalıştığı bilgisayarın IP'si, port 3001). Farklıysa `apps/mobile/.env` içinde `EXPO_PUBLIC_SERVER_URL=http://<bilgisayar-ip>:3001` yazın.

## 2. Oyuncu telefonları

1. Play Store'dan **Expo Go**'yu kurun (güncel sürüm; proje Expo SDK 58 kullanıyor).
2. Expo Go'yu açıp terminaldeki QR'ı okutun → uygulama açılır. Telefon **yatay** tutulur.
3. Ana menüde sağ üstte **"Sunucu bağlı"** yazmalı. Yazmıyorsa: aynı ağda mısınız, güvenlik duvarı izni verildi mi?
4. Bir kişi **Oda Kur**, diğerleri **Koda Katıl** (6 harfli kod). Kurallar için menüde **Nasıl Oynanır**.

> Not: Lobideki QR, Expo Go'da `exp://<bilgisayar-ip>:8081/--/join?code=…` adresine gider; telefonun kamerasıyla okutunca Katıl ekranı kod dolu açılmalı. Açılmazsa kodu elle girin (bu yol henüz bir test akşamında denenmedi).

## 3. Önerilen akış

| Oyun | Ayar                                          | Neye bakılır                                       |
| ---- | --------------------------------------------- | -------------------------------------------------- |
| 1    | Varsayılanlar, Sistem Moderatör               | Kurallar anlaşılıyor mu, süreler yetiyor mu        |
| 2    | Bir oyuncu **moderatör** (Oda Ayarları)       | Moderatör paneli, fazları elle ilerletmek          |
| 3    | Tartışma süresi kısa/uzun, "Oylar canlı" açık | Hangi süre eğlenceli, canlı oy dağılımı etkisi     |
| 4+   | Kalabalık grup (7+ kişi → 2 vampir)           | Vampirlerin gece anlaşması, ekran düzeni (6 sütun) |

Bilerek denenecek kötü durumlar (her akşam en az bir kez):

- Oyun ortasında bir telefonu **uçak moduna alıp 20 sn sonra geri açmak** → aynı koltuğa dönmeli.
- Bir oyuncunun uygulamayı tamamen kapatıp yeniden açması → menüde **"Odaya Dön"** çıkmalı.
- Host'un oyundan çıkması → hostluk başka oyuncuya geçmeli.
- Oyun bitince **Tekrar Oyna** → aynı lobiye dönülmeli.

## 4. Geri bildirim formu (her oyundan sonra 2 dk)

Her oyuncu kısaca yazsın (kâğıt, WhatsApp, fark etmez):

1. Rolünü anlamak / kartı görmek kolay mıydı? (1–5)
2. Gece ekranında birinin vampir olduğunu **ekrana bakarak** anlayabildin mi? (Evet ise nasıl?)
3. Süreler: gece / tartışma / oylama — kısa mı, uzun mu, iyi mi?
4. "Oylamayı Başlat" önerisi anlaşıldı mı? Oylama adil hissettirdi mi?
5. Takıldığın, donan, yanlış görünen bir şey oldu mu? (Hangi ekranda, ne zaman)
6. En sevdiğin / en sinir bozucu an?

Host ayrıca not alsın: oyun kaç dakika sürdü, kaç kişi, hangi ayarlar, hangi tur kim kazandı.

## 5. Hata bildirirken

- Ekranın fotoğrafı/ekran görüntüsü (geliştirme sürümünde ekran görüntüsü engeli kapalıdır).
- Hangi faz (Gece 2, Oylama…), kaç kişi, kimin telefonunda.
- Sunucu terminalindeki son satırlar.

## 6. Geliştirici araçları (yalnızca test)

- Lobiye bot eklemek: `pnpm --filter @gece-yarisi/server bots -- --join KOD --players 4` (`--spare <takma ad>` ile o oyuncu gece hedef alınmaz).
- Tekrarlanabilir rol dağıtımı: sunucuyu `GY_DEV_SEED=1` ile başlatmak; kurulan **ilk** odada 5 kişilik oyunda odayı kuran vampir olur. Üretimde (`NODE_ENV=production`) yok sayılır.
