# Yayın Rehberi — Google Play

Bu doküman, kodun hazır olduğu noktadan Play Store'da yayına kadar **senin hesaplarınla** yapılması gereken adımları sıralar. Kod tarafındaki hazırlık (Dockerfile, `fly.toml`, `eas.json`, gizlilik sayfası, izin kısıtları) tamamlandı.

> Durum (2026-12-01): Faz 0–7 + Doktor/Gözcü/Avcı + online yazışma tamam. Uygulama içi "Verilerimi Sil" ve zorunlu güncelleme ekranı eklendi. Sıradaki: Faz 8 (sunucuyu internete açmak) — hesap gerekiyor.

---

## Faz 8 — Sunucuyu internete aç (Fly.io)

1. https://fly.io → hesap aç (kredi kartı ister; tek küçük makine ayda birkaç dolar).
2. `flyctl` kur: PowerShell'de `iwr https://fly.io/install.ps1 -useb | iex`
3. Depo kökünde:
   ```
   fly auth login
   fly launch --no-deploy --copy-config   # uygulama adını sorar; "gece-yarisi" alınmışsa başka ad seç
   pnpm release                           # web sürümü + imzalı APK → apps/server/web
   fly deploy
   ```
4. Kontrol: `https://<uygulama-adı>.fly.dev/health` → `{"ok":true,...}` ve `/gizlilik` sayfası açılmalı.
5. Uygulama adı `gece-yarisi` değilse şu iki yeri güncelle: `packages/shared/brand.json` → `serverUrl` ve `apps/mobile/eas.json` → `EXPO_PUBLIC_SERVER_URL`.
6. ~~Gizlilik sayfası iletişim e-postası~~ — yazıldı (solmazgulecren@gmail.com).

### Play Store olmadan herkese açık yayın (web + APK)

`fly deploy` ile sunucu aynı adreste oyunun kendisini de sunar:

| Adres                                 | Ne var                                                            |
| ------------------------------------- | ----------------------------------------------------------------- |
| `https://<ad>.fly.dev/`               | Oyunun tarayıcı sürümü — iPhone, Android, bilgisayar; kurulum yok |
| `https://<ad>.fly.dev/indir`          | İndirme sayfası: "Hemen Oyna" + Android APK + kurulum adımları    |
| `https://<ad>.fly.dev/join?code=ABCD` | Davet bağlantısı (lobideki "Paylaş" ve QR bunu verir)             |

- `pnpm release` = `scripts/release.sh`: web derlemesi + Gradle ile sürüm APK'sı + kendi anahtarınla imza. `--web-only` yalnızca web'i derler.
- Uygulama adı `gece-yarisi` değilse: `GY_PUBLIC_URL=https://<ad>.fly.dev pnpm release` (APK bu adrese bağlanır).
- İmza anahtarı repo dışında: `%USERPROFILE%\.gece-yarisi\release.jks` + `signing.env` (şifre). **Yedekle.** Kaybolursa yeni APK eskisinin üzerine kurulamaz (oyuncular önce kaldırmak zorunda kalır).
- Yeni sürüm: `app.config.ts` → `version` ve `android/app/build.gradle` → `versionCode`'u artır, `pnpm release`, `fly deploy`.

**Bilinen sınır:** Oyun durumu bellekte. `fly deploy` sırasında süren oyunlar kapanır — dağıtımı oyun olmayan saatlerde yap. Tek makine ~1000 eşzamanlı bağlantı kaldırır; ölçek gerekince Redis + Socket.io adapter (mimari §1).

## Faz 8b — Telefona gerçek derleme (EAS)

1. https://expo.dev → hesap aç.
2. `npm i -g eas-cli` → `eas login`
3. `apps/mobile` içinde: `eas init` (projeyi hesaba bağlar, `app.config.ts`'e `extra.eas.projectId` eklemeni ister).
4. Test APK'sı: `eas build -p android --profile preview` → bittiğinde verilen bağlantıdan telefona kur. Bu derleme Expo Go'suz, gerçek uygulama gibi çalışır ve canlı sunucuya bağlanır.
5. Arkadaşlarınla 1–2 akşam bu APK ile oyna (Faz 5'in playtest şartı da böylece kapanır).

## Faz 8c — Online yazışma

Sesli oda 23 Aralık 2026'da kaldırıldı (harici hizmet ve gizli anahtar gerektiriyordu); yerine oyunun
içinde yazışma geldi. Kurulum gerekmez. Kurallar `apps/server/src/rooms/chat.ts` içindedir.
Denemek için: `pnpm --filter @gece-yarisi/server bots -- --join KOD --players 6 --chat`.

Google Play'in "kullanıcı içeriği" şartları karşılandı: ilk oyundan önce kuralların onayı
(`RulesGate`, `/kurallar`), oyuncuyu engelleme, nedenli şikâyet, küfür süzgeci (`rude.ts`).
Şikâyetler Render → **Logs** içinde `[ŞİKÂYET]` diye aranır. Odanın üçte biri (en az 2 kişi) aynı
kişiyi bildirirse yazması o odada kapanır.

## Faz 9 — Mağaza uyumluluğu (kontrol listesi)

- [x] `targetSdk` 36 (React Native varsayılanı; Play şartı: Android 16 / API 36)
- [x] Gereksiz izinler engellendi (mikrofon, depolama, medya, üstte gösterme) — `app.config.ts`
- [x] Ekran görüntüsü engeli yalnızca oyun sırasında (geliştirmede kapalı)
- [x] Sürüm kodu: EAS `autoIncrement` + `appVersionSource: remote`
- [x] Sunucu: mesaj boyutu sınırı (16 KB), soket başına hız sınırı, `/health`
- [x] `app.config.ts` → sürüm `1.0.0`, kod `3`
- [ ] Play Console "Ön lansman raporu"nu (pre-launch report) incele, çökme varsa düzelt
- [ ] En az 3 farklı Android cihazda (biri eski/düşük RAM) bir tam oyun
- [x] Zorunlu güncelleme: sunucu `PROTOCOL_MISMATCH` dönünce tam ekran "Play Store'da Güncelle" perdesi (`components/UpdateGate.tsx`)
- [x] Uygulama içi veri silme: Ana menü → Gizlilik → Verilerimi Sil (takma ad, avatar, oturum anahtarı)
- [ ] Hata takibi (Sentry) — hesap açılınca DSN eklenecek (isteğe bağlı ama önerilir)

## Faz 10 — Play Console hesabı ve mağaza içeriği

1. https://play.google.com/console → geliştirici hesabı (tek seferlik 25 $). **Kişisel** hesapta kimlik doğrulaması birkaç gün sürebilir — erken başla.
2. Uygulama oluştur: ad **Gece Yarısı**, dil Türkçe, tür **Oyun**, ücretsiz.
3. "Uygulama içeriği" bölümü — aşağıdaki yanıtlar:

| Bölüm                    | Yanıt                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gizlilik politikası      | `https://gece-yarisi.onrender.com/gizlilik`                                                                                                                                                                                                                                                                                                          |
| Reklamlar                | Uygulamada reklam **yok**                                                                                                                                                                                                                                                                                                                            |
| Uygulama erişimi         | Tüm işlevler kısıtlamasız (giriş yok)                                                                                                                                                                                                                                                                                                                |
| İçerik derecelendirmesi  | IARC anketi: Oyun; şiddet → **fantastik, gerçekçi olmayan** (vampir hikâyesi, kan görseli yok denecek kadar az); kullanıcı etkileşimi → **evet** (oyuncular takma adlarla aynı odada; online odalarda **yazılı sohbet** var; engelleme, şikâyet ve küfür süzgeci **var**; konum/kişisel bilgi paylaşımı **yok**); kumar/uyuşturucu/cinsellik **yok** |
| Hedef kitle              | **13+** (13–15, 16–17, 18+). 13 altını seçme — "Aileler" politikası ek şartlar getirir                                                                                                                                                                                                                                                               |
| Veri güvenliği           | Aşağıdaki tablo                                                                                                                                                                                                                                                                                                                                      |
| Kamu sağlığı / haber vb. | Değil                                                                                                                                                                                                                                                                                                                                                |

**Veri güvenliği (Data Safety) yanıtları** — formdaki soru sırasıyla:

- Veri topluyor ya da paylaşıyor musun? → **Evet** (takma ad ve rastgele oturum anahtarı sunucuya gider).
- Aktarım şifreli mi? → **Evet** (HTTPS/WSS).
- Kullanıcı veri silme talep edebilir mi? → **Evet**: hesap yok; sunucudaki veriler oyun bitince bellekten silinir, cihazdakiler uygulamada _Gizlilik → Verilerimi Sil_ ile silinir.
- Toplanan veri türleri (şikâyet edilen oyuncunun son mesajları sunucu günlüğüne yazılır; bu yüzden mesajlarda "yalnızca geçici işlenir" kutusunu **işaretleme**):
  - **Kişisel bilgiler → Ad** (takma ad): Toplanır · Paylaşılmaz (diğer oyunculara gösterilmesi "paylaşım" sayılmaz) · Geçici işlenir · Zorunlu · Amaç: **Uygulama işlevselliği**
  - **Cihaz veya diğer kimlikler** (uygulamanın ürettiği rastgele anahtar): Toplanır · Paylaşılmaz · Zorunlu · Amaç: **Uygulama işlevselliği**
  - **Mesajlar → Diğer uygulama içi mesajlar** (online odada yazışma): Toplanır · Paylaşılmaz · Geçici işlenir: **Hayır** (oda kapanınca silinir, yalnızca şikâyet edilenler günlükte kalır) · **İsteğe bağlı** · Amaç: **Uygulama işlevselliği** ve **Dolandırıcılığı önleme, güvenlik ve uyumluluk**
  - Konum, kişiler, fotoğraf, finans, sağlık, uygulama etkinliği/analitik: **Toplanmaz**
- Sentry eklenirse: "Uygulama etkinliği → Çökme günlükleri / Tanılama" eklenmeli.

4. **Mağaza girişi** — metinler aşağıda. Görseller:
   - Uygulama simgesi 512×512 PNG (mevcut `apps/mobile/assets/icon.png`'den dışa aktar)
   - Öne çıkan görsel 1024×500
   - En az 2, ideal 4–8 telefon ekran görüntüsü (yatay 16:9): lobi, rol kartı, gece, oylama, oyun sonu, Ajan modu. Geliştirmede `adb exec-out screencap -p > ekran.png` ile alınabilir (oyun ekranlarında koruma yalnızca mağaza derlemesinde açık).

### Mağaza metinleri

**Uygulama adı (≤30):** Gece Yarısı: Vampir & Ajan

**Kısa açıklama (≤80):** Arkadaşlarınla vampiri ya da ajanı bul! Aynı odada veya online, telefonla oyna.

**Tam açıklama (≤4000):**

> Köy uyuyor. Ama herkes değil…
>
> Gece Yarısı, arkadaş grupları için hazırlanmış bir sosyal çıkarım oyunudur. Kart, kâğıt ya da anlatıcıya gerek yok — herkesin telefonu yeter.
>
> 🧛 VAMPİR-KÖYLÜ
> Her gece vampirler bir kurban seçer. Gündüz köy tartışır ve şüpheliyi oylamayla köyden atar. Vampirler sayıca köylülere yetişirse karanlık kazanır.
> • Doktor: her gece birini korur
> • Gözcü: her gece bir kişinin gerçek yüzünü öğrenir
> • Avcı: ölürken yanında birini götürür
>
> 🕵️ AJAN
> Herkes aynı mekândadır — biri hariç. Ajan mekânı bilmez; sorularla kendini ele vermeden mekânı tahmin etmeye çalışır. Diğerleri ise ajanı bulmalıdır.
>
> 📱 YAN YANA MOD
> Aynı odadaysanız yüz yüze konuşursunuz; uygulama rolleri dağıtır, sayacı tutar ve oyları gizlice toplar. Gece herkes ekrana dokunur — kimin vampir olduğu telefon hareketinden anlaşılmaz.
>
> 🌐 ONLINE + YAZIŞMA
> Uzaktaysanız oda kodunu paylaşın, oyunun içinde yazışın. Gece yalnızca vampirler kendi aralarında fısıldaşır.
>
> 🎙️ ANLATICIYA GEREK YOK
> Odayı kuran da herkes gibi oynar. Geceyi, sabahı, oylamayı ve sayaçları oyun kendisi yönetir.
>
> • 4–16 oyuncu · oda kodu ya da QR ile hızlı katılım
> • Hesap yok, reklam yok
> • Roller sunucuda saklanır: kimse hile yapıp başkasının rolünü göremez

## Faz 11 — Kapalı test (zorunlu, 14 gün)

Kasım 2023'ten sonra açılan **kişisel** hesaplar üretime çıkmadan önce kapalı test yapmalı: **en az 12 test kullanıcısı, 14 gün kesintisiz katılım.**

1. `pnpm release:play` → imzalı `.aab` (`store/google-play/build/`). Mağaza metinleri, simge, öne çıkan görsel ve ekran görüntüleri de hazır: **[store/google-play/](../store/google-play/README.md)**. (EAS ile: `eas build -p android --profile production`.)
2. `eas submit -p android --profile production` (ilk seferde Play Console'da bir hizmet hesabı JSON anahtarı ister; EAS yönlendirir) ya da `.aab`'yi Play Console → Test → **Dahili test**'e elle yükle.
3. Dahili testte sorun yoksa **Kapalı test** kanalı oluştur, test kullanıcılarının Gmail adreslerini bir liste olarak ekle, katılım bağlantısını gönder.
4. 12+ kişi katılsın ve **14 gün boyunca listede kalsın** (uygulamayı kaldırmaları sorun değil, test programından çıkmamaları gerekir). Bu sürede haftada bir güncelleme yayınlamak "etkileşim" sorularında işe yarar.
5. 14 gün dolunca Play Console → Kontrol paneli → **Üretime erişim başvurusu** (test hakkında birkaç soru sorar).

## Faz 12 — Üretim

1. Üretim kanalına sürüm oluştur, **kademeli yayın**: %10 → birkaç gün izle → %50 → %100.
2. İzle: Play Console → Android vitals (çökme/ANR), Fly.io metrikleri (`fly status`, `fly logs`).
3. Mağaza yorumlarına yanıt ver; ilk geri bildirimler v1.1 önceliklerini belirler.

---

## Sürüm kontrol listesi (her yayında)

- [ ] `pnpm typecheck && pnpm test && pnpm format:check`
- [ ] Protokol değiştiyse `PROTOCOL_VERSION` artırıldı mı? (eski uygulamalar "güncelle" uyarısı alır — sunucu ve uygulama birlikte dağıtılmalı)
- [ ] Önce sunucu (`main`e push → Render), sonra uygulama
- [ ] Telefonda bir tam oyun (her iki mod)

## Render ile yayın

`render.yaml` hazır: Render panelinde **New → Blueprint** ile bu depo seçilir, sonra `main`e her push
kendiliğinden yayınlanır (web sürümü Docker içinde derlenir, önceden paket hazırlamak gerekmez).

- Ücretsiz planda 15 dakika kimse bağlanmazsa sunucu uyur; ilk açılış ~1 dakika sürer ve odalar silinir.
- Adres değişince `packages/shared/brand.json` (`serverUrl`), `apps/mobile/eas.json` ve README güncellenmeli;
  Android uygulaması eski adresi içinde taşıdığı için yeniden derlenmelidir.
