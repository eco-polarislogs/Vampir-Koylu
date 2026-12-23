# Google Play paketi

Gece Yarısı'nı Google Play'e yüklemek için gereken her şey bu klasörde.
Hesap açıldığında aşağıdaki adımları sırayla izlemen yeterli.

```
store/google-play/
├── build/                              ← pnpm release:play çıktısı (.aab) — GitHub'a gitmez
└── metadata/android/tr-TR/
    ├── title.txt                       Uygulama adı (≤30)
    ├── short_description.txt           Kısa açıklama (≤80)
    ├── full_description.txt            Tam açıklama (≤4000)
    ├── changelogs/1.txt                "Bu sürümdeki yenilikler" (sürüm koduna göre)
    └── images/
        ├── icon.png                    512×512 uygulama simgesi
        ├── featureGraphic.png          1024×500 öne çıkan görsel
        └── phoneScreenshots/1–7.png    1600×900 (16:9) telefon ekran görüntüleri
```

Klasör düzeni [fastlane supply](https://docs.fastlane.tools/actions/supply/) biçimindedir. Elle yüklemek yerine
ileride `fastlane supply` ile otomatik de gönderilebilir.

---

## 1 · Play Console hesabı

1. <https://play.google.com/console> → geliştirici hesabı (tek seferlik 25 $).
2. **Kişisel** hesapta kimlik doğrulaması birkaç gün sürebilir; erken başla.

## 2 · Uygulamayı oluştur

- Ad: **Gece Yarısı** · Varsayılan dil: **Türkçe (tr-TR)** · Tür: **Oyun** · **Ücretsiz**

## 3 · Uygulama içeriği (formlar)

Gizlilik politikası, reklam, içerik derecelendirmesi (IARC), hedef kitle, **Veri güvenliği** ve
**ön plan hizmeti (mikrofon)** formlarının hazır yanıtları: [docs/RELEASE.md → Faz 10](../../docs/RELEASE.md#faz-10--play-console-hesabı-ve-mağaza-içeriği).

- Gizlilik politikası adresi: `https://gece-yarisi.onrender.com/gizlilik`

## 4 · Mağaza girişi

Play Console → **Büyüme → Mağaza varlığı → Ana mağaza girişi**:

| Alan                      | Dosya                                             |
| ------------------------- | ------------------------------------------------- |
| Uygulama adı              | `title.txt`                                       |
| Kısa açıklama             | `short_description.txt`                           |
| Tam açıklama              | `full_description.txt`                            |
| Uygulama simgesi          | `images/icon.png`                                 |
| Öne çıkan görsel          | `images/featureGraphic.png`                       |
| Telefon ekran görüntüleri | `images/phoneScreenshots/1.png … 7.png` (sırayla) |

## 5 · Uygulama imzalama — önemli, bir kez seçilir

İlk AAB'yi yüklerken Play, **uygulama imzalama anahtarını** sorar. Bu seçim sonradan değiştirilemez.

- **Google'ın oluşturduğu anahtar (varsayılan):** En kolayı. Ama Play'den kurulan uygulama ile
  `gece-yarisi.onrender.com/indir`'den indirilen APK farklı imzalı olur. APK kullanan biri Play sürümüne geçmek
  isterse önce uygulamayı kaldırması gerekir.
- **Kendi anahtarını kullan (önerilen, APK kullanıcıları varsa):** Play Console "Farklı bir anahtar kullan →
  Java anahtar deposundan dışa aktar ve yükle" seçeneğinde `pepk.jar` ve hazır bir komut verir. Komutta:
  - anahtar deposu: `C:\Users\solma\.gece-yarisi\release.jks`
  - takma ad (alias): `gece-yarisi`
  - şifre: aynı klasördeki `signing.env` → `GY_KEYSTORE_PASSWORD`

  Böylece Play sürümü ve APK aynı imzayı taşır; oyuncular birinden diğerine kaldırmadan geçebilir.

Her iki durumda da AAB'yi imzaladığımız anahtar (`release.jks`) **yükleme anahtarı** olarak kaydedilir.
Anahtarın yedeği OneDrive → Belgeler → _Gece Yarisi - APK imza anahtari_ klasöründe.

## 6 · AAB'yi derle ve yükle

```bash
# 1) apps/mobile/app.config.ts → VERSION_CODE'u bir artır (ilk yüklemede 1 kalabilir)
# 2) (isteğe bağlı) changelogs/<VERSION_CODE>.txt dosyasına yenilikleri yaz
pnpm release:play
# → store/google-play/build/gece-yarisi-<sürüm>-<kod>.aab
```

Play Console → **Test ve yayınlama → Test → Dahili test → Yeni sürüm oluştur** → `.aab` dosyasını sürükle →
sürüm notuna `changelogs/<kod>.txt` içeriğini yapıştır → Kaydet → İncelemeye gönder.

> Aynı `VERSION_CODE` ikinci kez yüklenemez. APK ve AAB aynı sayıyı kullanır; APK'yı da güncelliyorsan
> önce `pnpm release` + `fly deploy`, sonra `pnpm release:play`.

## 7 · Kapalı test (kişisel hesaplarda zorunlu)

- **En az 12 test kullanıcısı, 14 gün kesintisiz.** Ayrıntılar: [docs/RELEASE.md → Faz 11](../../docs/RELEASE.md#faz-11--kapalı-test-zorunlu-14-gün)
- Test kullanıcılarına Play'in verdiği katılım bağlantısını gönder.

## 8 · Üretim

14 gün dolunca **Üretime erişim başvurusu** → onaydan sonra kademeli yayın: %10 → %50 → %100.

---

### Görselleri yenilemek

Arayüz değişirse ekran görüntüleri canlı siteden yeniden alınabilir (tarayıcı 800×450, 2× ölçek → 1600×900).
Play kuralı: en kısa kenar ≥320 px, en uzun kenar ≤3840 px, oran en fazla 2:1.
