# Vampir-Köylü & Ajan — Mimari ve Tasarım Planı (v0.1, onay bekliyor)

> **Güncelleme (2026-12-23):** Online ses (LiveKit) kaldırıldı, yerine oyun içi yazışma geldi (`packages/shared/src/chat.ts`, `apps/server/src/rooms/chat.ts`). Aşağıdaki ses bölümleri tarihsel kayıttır.

> Durum: **Taslak.** Kod yazımına bu doküman onaylandıktan sonra başlanacak.
> Tarih: 2026-11-29

---

## 0. Temel Tasarım İlkeleri

1. **Sunucu otoriter (server-authoritative).** Oyunun tek gerçek kaynağı sunucudur. İstemci yalnızca _niyet_ (intent) gönderir: "şu oyuncuya oy veriyorum", "oylama önerisi". Kim ne rolde, kim öldü, faz ne zaman biter — hepsine sunucu karar verir.
2. **Gizli bilgi istemciye hiç gitmez.** Her oyuncuya, durumun _kendisine özel izdüşümü_ (per-player view) gönderilir. Bir köylünün telefonuna giden pakette vampirlerin kimliği **yoktur** — APK'yı açıp ağ trafiğini izleyen biri bile rolleri göremez. (Firebase/Supabase Realtime'ı ana oyun durumu için seçmememizin ana sebebi budur.)
3. **Oyun motoru saf (pure) TypeScript.** `(state, action) => newState` şeklinde, ağdan ve UI'dan bağımsız. Böylece tüm oyun kuralları birim testleriyle doğrulanabilir ve yeni modlar/roller eklemek kolaylaşır.
4. **Ses, oyun durumunun bir yan etkisidir.** Faz değişince sunucu ses sunucusuna (LiveKit) "şu kişinin konuşma izni kapalı" der. İstemcideki mute butonu sadece görseldir; asıl yetki sunucudadır — hileli istemci gece konuşamaz.

---

## 1. Teknoloji Yığını

| Katman           | Seçim                                                                      | Neden                                                                                                                                                                                                |
| ---------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mobil            | **React Native + Expo (TypeScript)**, Expo Router, Reanimated 3, Zustand   | Sunucuyla **aynı dilde ortak tipler** (olaylar, durum şeması) → istemci/sunucu uyumsuzluğu derleme anında yakalanır. Reanimated ile 60fps kart çevirme. EAS Build ile Play Store'a doğrudan derleme. |
| Gerçek zamanlı   | **Node.js + Socket.io** (otoriter oyun sunucusu)                           | Oda (room) kavramı yerleşik, otomatik yeniden bağlanma, ACK'li mesajlar. Oyuncu başına özel paket göndermek trivial.                                                                                 |
| Canlı oda durumu | MVP: sunucu belleği → Ölçek: **Redis** (+ Socket.io Redis adapter)         | Aktif oyunlar kısa ömürlü; veritabanına her hamlede yazmaya gerek yok.                                                                                                                               |
| Kalıcı veri      | **PostgreSQL (Supabase ücretsiz katman)** + Prisma/Drizzle                 | Maç özetleri, istatistikler, ileride hesaplar. Supabase'i sadece DB/Auth olarak kullanıyoruz, oyun senkronu için değil.                                                                              |
| Ses              | **LiveKit** (LiveKit Cloud ücretsiz katman ile başla, gerekirse self-host) | Açık kaynak, RN SDK'sı var, **sunucudan katılımcı izni değiştirme** (canPublish/canSubscribe) API'si var → otomatik faz bazlı mute için ideal. Agora'ya göre kilitlenme (vendor lock-in) yok.        |
| Hosting          | Oyun sunucusu: **Fly.io / Railway** (WebSocket destekli, ucuz).            | Uyumayan (sleep) bir instance gerekli; Render free tier WebSocket oyunu için uygun değil.                                                                                                            |
| Monorepo         | **pnpm workspaces**                                                        | `shared` ve `game-engine` paketleri hem mobil hem sunucu tarafından kullanılır.                                                                                                                      |
| Test             | Vitest (motor + sunucu), Maestro (mobil E2E, sonra)                        |                                                                                                                                                                                                      |

**Alternatif değerlendirme:** Flutter de güçlü bir seçenek (animasyon performansı mükemmel), ancak sunucu Node.js olacağından Dart↔TS arasında tipleri iki kez yazmak gerekir. Bu projede en çok hata kaynağı _istemci-sunucu olay sözleşmesi_ olacağı için tek dil avantajı belirleyici.

### Gizli rol için neden Firebase/Supabase Realtime değil?

Bu servislerde istemci veritabanını doğrudan dinler; rolleri gizlemek için oyuncu başına ayrı belge + karmaşık güvenlik kuralları + faz geçişleri için Cloud Functions gerekir. Zamanlayıcılar (gece 30 sn, oylama 20 sn) sunucusuz ortamda güvenilir değil. Otoriter Node sunucusu hem daha basit hem daha güvenli.

---

## 2. Klasör Yapısı

```
vampir-koylu-ajan/
├─ apps/
│  ├─ mobile/                      # Expo uygulaması
│  │  ├─ app/                      # Expo Router ekranları
│  │  │  ├─ index.tsx              # Ana menü
│  │  │  ├─ create.tsx             # Oda kur (ayarlar)
│  │  │  ├─ join.tsx               # Kodla katıl
│  │  │  ├─ room/[code]/lobby.tsx
│  │  │  ├─ room/[code]/reveal.tsx
│  │  │  ├─ room/[code]/game.tsx   # Oyun içi dashboard
│  │  │  ├─ room/[code]/moderator.tsx
│  │  │  └─ room/[code]/summary.tsx
│  │  ├─ src/
│  │  │  ├─ components/            # ui/ (atomlar), game/ (PlayerAvatar, PhaseHeader...)
│  │  │  ├─ features/              # vampire/, spy/, voting/, voice/
│  │  │  ├─ net/                   # socket istemcisi, olay tipleri, yeniden bağlanma
│  │  │  ├─ voice/                 # VoiceProvider arayüzü + livekit adaptörü
│  │  │  ├─ store/                 # Zustand: sunucudan gelen PlayerView
│  │  │  ├─ theme/                 # renk tokenları, faz temaları, tipografi
│  │  │  └─ i18n/                  # tr.json (ileride en.json)
│  │  └─ app.config.ts
│  └─ server/
│     └─ src/
│        ├─ index.ts               # HTTP + Socket.io başlatma
│        ├─ rooms/                 # RoomManager, oda kodu üretimi, host göçü
│        ├─ handlers/              # socket olay işleyicileri (doğrulama → motor)
│        ├─ timers/                # faz zamanlayıcıları
│        ├─ voice/                 # LiveKit token + izin senkronizasyonu
│        ├─ projection/            # GameState → PlayerView (gizli bilgi filtresi)
│        └─ persistence/           # maç sonu DB'ye yazma
├─ packages/
│  ├─ shared/                      # olay sözleşmeleri, Zod şemaları, sabitler
│  └─ game-engine/                 # SAF oyun motoru
│     └─ src/
│        ├─ core/                  # GameMode arayüzü, faz makinesi, oylama, log
│        ├─ roles/                 # Role arayüzü + vampire.ts, villager.ts (+doctor, seer…)
│        ├─ modes/
│        │  ├─ vampire-village/
│        │  └─ spy/                # + locations.tr.ts
│        └─ __tests__/
├─ docs/
└─ pnpm-workspace.yaml
```

---

## 3. Veri Modelleri ve Oyun Durumu Şeması

### 3.1 Canlı durum (sunucu belleği / Redis)

```ts
type RoomCode = string; // 6 hane, karışabilen karakterler hariç (0/O, 1/I)
type PlayerId = string; // UUID, cihazda saklanır → yeniden bağlanma kimliği

interface Room {
  code: RoomCode;
  hostId: PlayerId;
  status: 'LOBBY' | 'IN_GAME' | 'FINISHED';
  settings: RoomSettings;
  players: Record<PlayerId, Player>;
  game: GameState | null;
  createdAt: number;
}

interface RoomSettings {
  gameMode: 'VAMPIRE_VILLAGE' | 'SPY';
  environment: 'LOCAL' | 'ONLINE'; // Yan yana / Online
  moderator: { type: 'SYSTEM' } | { type: 'PLAYER'; playerId: PlayerId };
  roleCounts: Partial<Record<RoleId, number>>; // { vampire: 2, villager: 5 }
  timers: { nightSec: number; discussionSec: number; votingSec: number; spyRoundSec: number };
  voteProposalThreshold: 'MAJORITY' | number; // varsayılan: yaşayanların salt çoğunluğu
  tieRule: 'NO_ELIMINATION' | 'REVOTE_TIED';
  revealRoleOnDeath: boolean;
  spyCount: 1 | 2;
}

interface Player {
  id: PlayerId;
  nickname: string;
  avatar: string; // avatar seti anahtarı
  isConnected: boolean;
  lastSeenAt: number; // 60 sn yeniden bağlanma süresi
  isModerator: boolean; // oyuncu moderatör → rol almaz
}

interface GameState {
  mode: 'VAMPIRE_VILLAGE' | 'SPY';
  phase: Phase;
  phaseEndsAt: number | null; // sunucu saati (istemci offset ile sayaç gösterir)
  round: number; // gece/gündüz döngü sayısı
  seats: Record<PlayerId, Seat>; // oyuna dair, oyuncuya bağlı GİZLİ veri
  nightActions: NightAction[]; // aktif turun gece hamleleri
  voteProposal: VoteProposal | null;
  activeVote: VoteSession | null;
  spy?: { location: LocationId; guess?: LocationId };
  log: GameLogEntry[];
  winner: Team | null;
}

interface Seat {
  roleId: RoleId; // 'vampire' | 'villager' | 'doctor' | 'spy' | 'location_role'
  team: Team; // 'VAMPIRES' | 'VILLAGE' | 'SPY' | 'AGENTS'
  alive: boolean;
  spyLocationRole?: string; // Ajan modunda: "Cerrah"
  diedAtRound?: number;
}

type Phase =
  | 'ROLE_REVEAL'
  | 'NIGHT'
  | 'DAY_ANNOUNCE'
  | 'DAY_DISCUSSION'
  | 'VOTING'
  | 'VOTE_RESULT'
  | 'GAME_OVER'
  | 'SPY_QUESTIONING'
  | 'SPY_FINAL_VOTE'; // Ajan modu fazları

interface VoteProposal {
  // "Oylama açılsın mı?"
  id: string;
  proposedBy: PlayerId;
  approvals: PlayerId[];
  rejections: PlayerId[];
  required: number; // ör. 5 yaşayan → 3
  expiresAt: number; // 15 sn
}

interface VoteSession {
  id: string;
  kind: 'DAY_LYNCH' | 'VAMPIRE_TARGET' | 'SPY_ACCUSE';
  eligibleVoters: PlayerId[];
  candidates: PlayerId[];
  ballots: Record<PlayerId, PlayerId | 'SKIP'>; // açık/gizli oy ayarı ile yansıtılır
  endsAt: number;
}

interface GameLogEntry {
  id: string;
  round: number;
  phase: Phase;
  at: number;
  type:
    | 'NIGHT_KILL'
    | 'NO_KILL'
    | 'VOTE_RESULT'
    | 'ELIMINATION'
    | 'PHASE_CHANGE'
    | 'VOTE_PROPOSAL'
    | 'SPY_GUESS'
    | 'GAME_END';
  payload: Record<string, unknown>;
  visibility: 'PUBLIC' | 'MODERATOR' | { team: Team }; // log da projeksiyondan geçer
}
```

### 3.2 Oyuncuya özel görünüm (istemciye giden tek şey)

```ts
interface PlayerView {
  room: { code; hostId; settings; status };
  players: PublicPlayer[]; // nick, avatar, alive, connected, speaking (ses)
  me: { id; roleId?; team?; spyLocation?; spyLocationRole?; knownAllies?: PlayerId[] };
  phase: Phase;
  phaseEndsAt: number | null;
  round: number;
  voteProposal: { id; required; approvals: number; myResponse? } | null;
  activeVote: { id; kind; candidates; myBallot?; tally?: Record<PlayerId, number> } | null;
  log: GameLogEntry[]; // yalnızca görebildiği kayıtlar
  moderator?: ModeratorView; // yalnızca oyuncu-moderatöre: tüm roller + canlı hamleler
}
```

`projection/` modülü `GameState + viewerId → PlayerView` dönüşümünü yapar ve **bu fonksiyon için ayrı test seti** yazılır (ör. "köylü görünümünde başka oyuncunun roleId'si asla bulunmaz").

### 3.3 Kalıcı veritabanı (PostgreSQL) — MVP'de sadece maç sonu

```
matches        (id, room_code, mode, environment, started_at, ended_at, winner_team, settings_json)
match_players  (match_id, player_id, nickname, role_id, team, survived, is_moderator)
match_logs     (match_id, seq, round, phase, type, payload_json, at)
-- İleride: users (Google ile giriş), player_stats, reports (kötüye kullanım bildirimi)
```

### 3.4 Olay sözleşmesi (Socket.io, `packages/shared`)

İstemci → Sunucu (hepsi Zod ile doğrulanır):
`room:create`, `room:join {code, nickname, playerId?}`, `room:updateSettings` (host), `room:start` (host),
`game:ackReveal`, `game:nightAction {targetId}`, `game:proposeVote`, `game:respondProposal {approve}`,
`game:castVote {targetId|'SKIP'}`, `spy:guessLocation {locationId}`, `mod:advancePhase`, `mod:openVote`, `mod:kick`.

Sunucu → İstemci: `state:view (PlayerView)` — tam durum; MVP'de diff yerine tam görünüm gönderilir (≤ 15 oyuncu için birkaç KB, sorun değil). Ek olarak tek seferlik efektler: `fx:death`, `fx:proposal`, `fx:gameOver`.

> **Uygulandı (Faz 2, protokol v2) — plandan farklar:**
>
> - **Kimlik:** Cihaz bir _gizli_ `sessionToken` saklar; herkese görünen `playerId` sunucuda bundan tek yönlü özetle türetilir. Plandaki "cihazda saklanan playerId" yaklaşımında, görünümlerde açıkça duran başka bir oyuncunun id'siyle bağlanıp onun rolünü görmek mümkündü.
> - Görünüm olayı `room:view` (`RoomView` = lobi + `game: PlayerView | null`); `room:closed` atılma/ayrılmayı bildirir. `fx:*` olayları henüz yok — istemci log'daki yeni kayıtlardan efekt üretir.
> - Ek olaylar: `room:leave`, `room:kick` (lobide host, oyunda yalnızca oyuncu-moderatör), `room:returnToLobby` ("Tekrar Oyna"), `mod:extend`.
> - Lobide bağlantısı kopan oyuncu 60 sn sonra çıkarılır; oyunda ise ayrılmış sayılır (`PLAYER_LEFT`) ama adı geçmişte görünsün diye listede `left: true` ile kalır.
> - Test istemcisi: `pnpm --filter @gece-yarisi/server bots -- --local` (ya da `--join KOD` ile telefondaki lobiye bot ekler).

---

## 4. Oyun Motoru: Genişletilebilir Roller ve Modlar

```ts
interface Role {
  id: RoleId;
  team: Team;
  nightAction?: { kind: 'KILL' | 'PROTECT' | 'INSPECT'; priority: number; groupVote?: boolean };
  knowsAllies?: boolean; // vampirler birbirini görür
}

interface GameMode<S> {
  id: string;
  validateSettings(settings, playerCount): ValidationError[];
  setup(players, settings, rng): S; // rol dağıtımı (seed'li RNG → test edilebilir)
  reduce(state: S, action: GameAction, now): S; // tüm kurallar burada
  onTimer(state: S, now): S; // faz süresi doldu
  checkWin(state: S): Team | null;
}
```

Doktor/Gözcü/Avcı eklemek = `roles/` altına yeni dosya + gece çözümleme sırasına `priority` ile girmesi. Gece çözümleme: tüm hamleler toplanır → öncelik sırasına göre (PROTECT → KILL → INSPECT) uygulanır.

### 4.1 Vampir-Köylü durum makinesi

```
LOBBY ─start→ ROLE_REVEAL ─(herkes onayladı | 20sn)→ NIGHT
NIGHT ─(tüm vampirler seçti | süre bitti)→ DAY_ANNOUNCE ─(5sn)→ checkWin
DAY_DISCUSSION ─(öneri kabul | moderatör | süre bitti)→ VOTING
VOTING ─(herkes oyladı | süre bitti)→ VOTE_RESULT ─(6sn)→ checkWin
checkWin: kazanan varsa → GAME_OVER, yoksa NIGHT/DAY_DISCUSSION
```

Netleştirilmiş kurallar (onayına sunuyorum):

- **Vampir kurban seçimi:** Vampirler kendi aralarında oylar; çoğunluk hedefi öldürür. Eşitlikte eşit olanlar arasından rastgele. Hiç seçim yoksa o gece kimse ölmez.
- **Gündüz oylaması eşitliği:** Varsayılan = kimse elenmez (ayarlardan "eşitler arasında tekrar oylama" seçilebilir).
- **Oylama önerisi eşiği:** Yaşayanların salt çoğunluğu `floor(n/2)+1` (5 kişi → 3). Öneren otomatik onaylamış sayılır. Başarısız öneriden sonra 30 sn bekleme (spam engeli).
- **Gündüz süresi biterse:** Oylama otomatik açılır (oyun sonsuza kadar uzamasın).
- **Kazanma:** Yaşayan vampir ≥ yaşayan diğerleri → Vampirler; yaşayan vampir = 0 → Köylüler. Kontrol her ölümden sonra yapılır.
- **Rol dağılımı varsayılanı:** 4–6 oyuncu: 1 vampir, 7–10: 2, 11+: 3. Minimum 4 oyuncu.

### 4.2 Ajan (Spyfall) durum makinesi

```
LOBBY → ROLE_REVEAL → SPY_QUESTIONING (8 dk)
SPY_QUESTIONING ─(öneri kabul → VOTING)→ suçlanan ajan mı? → Köylüler / yanlış kişi → Ajan kazanır
SPY_QUESTIONING ─(ajan "Mekanı Tahmin Et")→ doğru → Ajan / yanlış → Köylüler
SPY_QUESTIONING ─(süre bitti)→ SPY_FINAL_VOTE → sonuç
```

- 2 ajan ayarında: ajanlar birbirini **bilmez** (daha eğlenceli); biri yakalanınca diğeri tahmin hakkını korur. (Onayına açık.)
- Ajan ekranında tüm mekan listesi bulunur; tahmin tek seferliktir, onay diyaloğu ile.
- Mekan seti JSON (Türkçe): ~25 mekan × 6–8 rol ile başlar.

---

## 5. Hibrit Modlar ve Ses Mimarisi

### 5.1 Yan Yana (Lokal)

- Ses kanalı yok. Uygulama: rol dağıtımı, sayaç, gizli oylama, log.
- **Gece ekranı tüm telefonlarda aynı görünür ve herkes bir şeye dokunmak zorundadır.** Vampirler hedef seçerken köylüler de "şüphelendiğin kişiyi işaretle" gibi sahte bir görev yapar. Aksi halde gece telefonuna dokunan kişi kendini ele verir. Bu, lokal modun en kritik UX detayı.
- Faz geçişleri kısa titreşim (haptic) ile bildirilir — "gözlerinizi açın" sesi yerine telefonlar titrer. İsteğe bağlı: host telefonu anlatıcı sesi (TTS / kayıtlı ses) çalar.
- Ekran kilidi engellenir (expo-keep-awake), ekran görüntüsü engellenir (Android FLAG_SECURE) — rol kartında.

### 5.2 Online (eski sesli oda tasarımı)

> Kullanılmıyor: sesli oda 23 Aralık 2026'da kaldırıldı. Online oyunda oyuncular oyunun içinde yazışır.

- Her oda için bir LiveKit odası: `room-{code}`. Vampirler için ek gece kanalı: `room-{code}-night`.
- Token'ları **oyun sunucusu** üretir. Faz değişiminde sunucu LiveKit RoomService ile izinleri günceller:

| Faz            | Köylü (yaşayan)                    | Vampir (yaşayan)             | Ölü (Hayalet)                | Moderatör              |
| -------------- | ---------------------------------- | ---------------------------- | ---------------------------- | ---------------------- |
| NIGHT          | konuşamaz, vampir kanalını duyamaz | gece kanalında konuşur/duyar | konuşamaz, ana kanalı dinler | konuşur, hepsini duyar |
| DAY_* / VOTING | konuşur/duyar                      | konuşur/duyar                | konuşamaz, dinler            | konuşur                |
| GAME_OVER      | herkes konuşur                     |                              | herkes konuşur               |                        |

- İstemcide `VoiceProvider` arayüzü (`join`, `leave`, `onSpeakingChange`, `setLocalMuted`) → `LiveKitVoiceProvider` adaptörü. İleride Agora'ya geçiş tek dosya.
- Konuşan göstergesi: LiveKit'in `activeSpeakers` olayı → avatar halka animasyonu.
- Android: `RECORD_AUDIO` izni, arka planda ses için foreground service bildirimi; Play Store Data Safety formunda ses verisinin _kaydedilmediği_ belirtilir.

---

## 6. Moderatör Sistemi

- **Sistem moderatörü:** Tüm geçişler zamanlayıcı + demokratik öneri ile. Kimse dışarıda kalmaz.
- **Oyuncu moderatör:** Rol almaz; `ModeratorView` alır (tüm roller, canlı gece hamleleri, oy dağılımı). Paneli: "Geceye geç", "Sabahı başlat", "Oylamayı aç", "Süre +30sn", "Oyuncuyu at". Zamanlayıcılar moderatör modunda varsayılan olarak **duraklatılabilir**.
- **Host ayrılırsa:** 60 sn içinde dönmezse hostluk en eski bağlı oyuncuya geçer. Oyuncu moderatör ayrılırsa oyun Sistem moderatörüne düşer.

---

## 7. UI/UX Tasarım Sistemi

### 7.1 Renk Paleti (tokenlar)

| Token                 | Değer     | Kullanım                                          |
| --------------------- | --------- | ------------------------------------------------- |
| `bg.base`             | `#0A0B14` | Uygulama arka planı (neredeyse siyah, hafif mavi) |
| `bg.surface`          | `#141626` | Kartlar, sheet'ler                                |
| `bg.elevated`         | `#1D2036` | Modal, aktif kart                                 |
| `text.primary`        | `#F2F0FA` | Ana metin (bg.base üzerinde ~17:1 kontrast)       |
| `text.secondary`      | `#A6A3BF` | İkincil metin                                     |
| `border.subtle`       | `#2A2D45` | Ayraçlar                                          |
| **Gece** `night.bg`   | `#0B1030` | Gece fazı arka plan gradyanı (derin lacivert)     |
| `night.accent`        | `#7C5CFF` | Gece vurgusu (mor)                                |
| `night.glow`          | `#B9A6FF` | Ay ışığı, aktif öğe parıltısı                     |
| **Gündüz** `day.bg`   | `#1A140C` | Gündüz gradyanı (sıcak koyu kahve)                |
| `day.accent`          | `#F5B33D` | Kehribar vurgu, sayaç, ana buton                  |
| `day.glow`            | `#FFD98A` |                                                   |
| **Tehlike** `blood`   | `#C8102E` | Vampir kartı, ölüm duyurusu, eleme                |
| `blood.deep`          | `#6E0A1A` | Vampir kartı arka planı                           |
| **Ajan** `spy.accent` | `#2DD4BF` | Ajan modu vurgusu (soğuk camgöbeği)               |
| `success`             | `#34D399` | Onay, "Evet"                                      |
| `danger.ui`           | `#F87171` | Hata, "Hayır" (kan kırmızısından ayrı tutulur)    |

Faz teması: `PhaseThemeProvider` aktif faza göre `accent/bg/glow` tokenlarını değiştirir; geçişte 600 ms renk interpolasyonu (Reanimated `interpolateColor`).

### 7.2 Tipografi

- Başlıklar: **Cinzel** veya **Playfair Display** (gotik-zarif hava) — Türkçe karakter (ğ, ş, ı, İ) desteği kurulumda doğrulanacak.
- Gövde/arayüz: **Inter** (sayaçlar için tabular rakamlar).
- Ölçek: 12 / 14 / 16 / 20 / 28 / 40. Minimum dokunma alanı 48dp.

### 7.3 Ekran Akışı

> **Karar (2026-11-29):** Uygulama yalnızca **yatay (landscape)** çalışır. Tasarım referans ölçüsü 844×390. Yatay düzen kalıbı: solda bağlam (faz/başlık/oda kodu), ortada oyuncu ızgarası, sağda eylem paneli. Tasarım tuvali: https://claude.ai/artifact/DV3x42nseHcc42WbTmTsUj

```
Ana Menü ─┬─ Oda Kur → Ayarlar (mod, ortam, moderatör, roller, süreler) → Lobi
          ├─ Koda Katıl → Takma ad + avatar → Lobi
          └─ Nasıl Oynanır / Ayarlar
Lobi → Rol Kartı (ROLE_REVEAL) → Oyun Dashboard (Gece ⇄ Gündüz ⇄ Oylama) → Oyun Sonu → Lobi (tekrar oyna)
```

> **Uygulandı (Faz 3):** Menü → Oda Kur / Koda Katıl → Lobi (oda kodu kartı: kopyala, paylaş, `…/join?code=` QR'ı; oyuncu ızgarası; kurucu için sağdan açılan Oda Ayarları paneli, diğerlerine salt okunur). Kurucu bir oyuncuya uzun basarak atar. Durum çubuğu oyun boyunca gizli (yatay ekranda dikey alan dar). Ana menü atmosferi: gökyüzü 4 dakikada bir tam tur döner, yıldız grupları ayrı ritimlerde kırpışır, ara sıra kayan yıldız geçer; ay ekran açık kaldıkça 2 dakikalık döngüyle evre değiştirir (büyüyen hilalle başlar). "Animasyonları azalt" açıksa sahne durağandır.

> **Uygulandı (Faz 4):** Rol kartı (basılı tut → 3B dönüş), Gece, Gündüz (sabah duyurusu, tartışma, geçmiş, "Rolüm" basılı tut, oylama önerisi bildirimi), Oylama (seç → kilitle / pas, sonuç kartı), Oyun Sonu (roller, istatistik, Tekrar Oyna) ve oyuncu-moderatör paneli (canlı seçimler/oylar, İlerlet, Oylamayı aç, +30 sn). **Yan yana modda gece ekranı vampir ve köylüde birebir aynı görünür**; rolü belli eden kırmızı vurgular yalnızca Online modda. Odadayken ekran kararmaz (`expo-keep-awake`) — kararınca bağlantı kopup oyuncu "ayrıldı" sayılıyordu.
>
> **Uygulandı (Faz 5 cilası):** 1,2 sn faz geçiş sinematiği (yeni fazın renkleri + yükselen ay/güneş/terazi + başlık; bu sırada dokunma kilitli), ölümde kızıl ekran nabzı (sabah kartı sinematikten sonra açılır), oyun sonunda takım renginde kıvılcımlar, "Nasıl Oynanır" ekranı, oyun boyunca ekran görüntüsü engeli (`expo-screen-capture`; geliştirme sürümünde test için kapalı). Test akşamı kurulumu ve geri bildirim formu: `docs/PLAYTEST.md`.

### 7.4 Bileşen Hiyerarşisi

```
MainMenuScreen
├─ AnimatedLogo (ay + yarasa silüeti, yavaş parallax)
├─ PrimaryButton "Oda Kur"
├─ SecondaryButton "Koda Katıl"
└─ FooterLinks (Nasıl Oynanır, Ayarlar)

LobbyScreen
├─ RoomCodeBadge (büyük kod, kopyala/paylaş, QR — yan yana modda QR ile hızlı katılım)
├─ EnvironmentChip (Yan Yana | Online)  ModeChip (Vampir-Köylü | Ajan)
├─ PlayerList → PlayerRow (avatar, nick, host tacı, bağlantı noktası, [online] mic ikonu)
├─ SettingsSummaryCard (host için düzenlenebilir → SettingsSheet)
│   └─ RoleCountStepper × n, TimerSlider × n, ModeratorPicker
└─ StartButton (host; min oyuncu ve rol dengesi geçerli değilse devre dışı + nedeni)

RoleRevealScreen
├─ HoldToRevealCard
│   ├─ CardBack (desen, "Rolünü görmek için basılı tut")
│   └─ CardFront (rol illüstrasyonu, ad, takım, kısa görev; vampire: müttefik listesi)
│       — basılı tutunca 3D flip (rotateY), bırakınca geri döner
├─ RoleHintText
└─ ReadyButton "Gördüm" (herkes hazır olunca faz ilerler)

GameDashboardScreen
├─ PhaseHeader
│   ├─ PhaseIcon (ay / güneş / terazi) + PhaseTitle ("Gece 2")
│   └─ CountdownRing (dairesel sayaç, son 10 sn nabız animasyonu)
├─ PlayerGrid (2–4 sütun)
│   └─ PlayerAvatar
│       ├─ SpeakingRing (online; ses seviyesine göre ölçeklenen halka)
│       ├─ MicStatusIcon (açık / sistem tarafından kapatıldı 🔒 / kendisi kapattı)
│       ├─ DeadOverlay (gri ton + mezar taşı / hayalet ikonu)
│       └─ VoteBadge (oylamada aldığı oy sayısı)
├─ InfoTabs (alt sheet, sürüklenebilir)
│   ├─ Tab "Oyuncular" → Yaşayanlar / Ölenler (açıklanmış rolleriyle)
│   └─ Tab "Geçmiş" → RoundTimeline → RoundCard (gece kurbanı, oy dökümü)
├─ ActionBar (sabit alt)
│   ├─ MyRolePeekButton (basılı tut → rol; yan yana modda)
│   ├─ ProposeVoteButton "Oylama Başlat" (cooldown göstergeli)
│   └─ [Ajan modu] GuessLocationButton (sadece ajana)
└─ Overlays / Modals
    ├─ NightOverlay
    │   ├─ Vampir: TargetPicker (müttefiklerin seçimleri canlı görünür)
    │   └─ Köylü: DecoyTask (aynı görünüm, sahte "şüphelendiğin kişi") — yan yana mod
    ├─ DayAnnouncementModal (kurban kartı, kan sıçraması animasyonu / "Bu gece kimse ölmedi")
    ├─ VoteProposalToast ("Ayşe oylama önerdi — 2/3" [Evet] [Hayır], 15 sn çubuk)
    ├─ VotingSheet (aday listesi, "Pas Geç", oy kilitleme onayı, canlı oy sayısı)
    ├─ EliminationRevealModal (elenen + rol kartı çevrilir)
    └─ GhostBanner ("Hayalet modundasın — izliyorsun")

ModeratorPanelScreen (oyuncu moderatör)
├─ PhaseControls (Geceye geç / Sabahı başlat / Oylamayı aç / Süre ±)
├─ RoleTable (herkesin rolü, canlı durum)
└─ LiveActionLog (gece hamleleri, oylar — gerçek zamanlı)

GameOverScreen
├─ WinnerBanner (takım rengiyle tam ekran, konfeti/kan efekti)
├─ RoleRevealGrid (herkesin rolü açılır)
├─ MatchTimeline (tur tur özet)
├─ MatchStats (en çok oy alan, ilk ölen, MVP)
└─ Actions: "Tekrar Oyna" (aynı lobi) | "Ana Menü"
```

### 7.5 Animasyon & Etkileşim Notları

- Kart çevirme: 450 ms, `rotateY` 0→180°, arka yüz `backfaceVisibility: hidden`, haptic "medium".
- Faz geçişi: 1.2 sn sinematik (gün batımı → gece gradyanı, ay yükselir); bu sırada input kilitli.
- Ölüm duyurusu: ekran kısa kızıl titreşimi + haptic "heavy".
- Erişilebilirlik: renk tek bilgi taşıyıcısı değil (ikon + metin her zaman var), TalkBack etiketleri, "animasyonları azalt" ayarına uyum.

---

## 8. MVP Yol Haritası

| #   | Aşama                            | Çıktı                                                                                                                                                                                                                                                                                              | Tamamlanma kriteri                                                    |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 0   | **Kurulum**                      | Monorepo, Expo app, Node sunucu, ortak tipler, lint/CI                                                                                                                                                                                                                                             | `pnpm dev` ile app + sunucu ayağa kalkar                              |
| 1   | **Oyun motoru (Vampir-Köylü)**   | `game-engine`: rol dağıtımı, gece çözümleme, öneri/oylama, kazanma                                                                                                                                                                                                                                 | Birim testleri: tam oyun simülasyonları (bot oyuncularla) geçer       |
| 2   | **Sunucu + oda yönetimi**        | Oda kur/katıl, oda kodu, projeksiyon, zamanlayıcılar, yeniden bağlanma                                                                                                                                                                                                                             | Komut satırı test istemcisiyle 5 sahte oyuncu oyunu baştan sona oynar |
| 3   | **Mobil: Menü + Lobi**           | Tasarım sistemi, tema, menü, oda kur/katıl, lobi, ayarlar                                                                                                                                                                                                                                          | 2 cihaz aynı lobide anlık görünür                                     |
| 4   | **Mobil: Rol kartı + Dashboard** | Basılı tut-göster, gece (hedef + sahte görev), gündüz duyurusu, öneri toast'u, oylama, oyun sonu                                                                                                                                                                                                   | **Yan Yana modda tam bir oyun oynanır → İLK OYNANABİLİR SÜRÜM**       |
| 5   | **Gerçek playtest + cilalama**   | Arkadaş grubu testi, kural/süre ayarı, hata düzeltme, animasyonlar                                                                                                                                                                                                                                 | 2 test akşamı, kritik hata yok                                        |
| 6   | **Ajan modu**                    | Mekan seti, ajan ekranı, tahmin, suçlama                                                                                                                                                                                                                                                           | Ajan modu tam oynanır                                                 |
| 7   | **Oyuncu moderatör**             | Moderatör paneli, ModeratorView, faza göre komutlar, süre duraklat/sürdür, oyun içi oyuncu atma                                                                                                                                                                                                    | Moderatörlü bir oyun baştan sona telefondan yönetilir                 |
| 8   | **Üretim altyapısı**             | Sunucu Fly.io/Railway'e (TLS, `wss://`), ortam ayrımı (dev/preview/prod), sağlık kontrolü, yapılandırılmış log, hız sınırı, Sentry (mobil + sunucu), EAS projesi + `development` build (Expo Go yerine)                                                                                            | Telefon, USB/adb olmadan internet üzerinden canlı sunucuda oyun oynar |
| 9   | **Mağaza uyumluluğu (Android)**  | `targetSdk` 36+ (Play şartı), sürüm kodu otomasyonu, FLAG_SECURE yalnızca rol kartında, izin denetimi (yalnızca gerekenler), çökme/ANR temizliği, düşük RAM'li cihaz testi, çevrimdışı/yeniden bağlanma ekranları, zorunlu güncelleme (PROTOCOL_MISMATCH) akışı                                    | Pre-launch report temiz; 3 farklı Android cihazda sorunsuz            |
| 10  | **Yasal + mağaza içeriği**       | Gizlilik politikası ve kullanım şartları (yayında URL), uygulama içi "Verilerimi sil" (cihaz ID), Data Safety formu, İçerik derecelendirmesi (IARC) anketi, hedef kitle (13+), uygulama adı/marka kontrolü, ikon 512px, feature graphic 1024×500, yatay ekran görüntüleri, kısa/uzun açıklama (TR) | Play Console'da "Uygulama içeriği" bölümünün tamamı yeşil             |
| 11  | **Kapalı test**                  | EAS Build `production` AAB → Play App Signing, iç test kanalı, ardından kapalı test; **en az 12 test kullanıcısı 14 gün kesintisiz** (Kasım 2023 sonrası kişisel hesaplar için şart); geri bildirim formu, haftalık güncelleme                                                                     | 14 gün tamam, Play Console'dan üretim erişimi başvurusu onaylanır     |
| 12  | **Üretim yayını (v1.0)**         | Kademeli yayın (%10 → %50 → %100), Sentry/Play Vitals izleme, sunucu kapasite alarmı, mağaza yorumlarına yanıt                                                                                                                                                                                     | Uygulama Play Store'da herkese açık                                   |
| 13  | **Online ses (v1.1)**            | LiveKit, token servisi, faz bazlı izin, konuşma halkası, `RECORD_AUDIO` + foreground service, Data Safety güncellemesi                                                                                                                                                                             | Gece köylüler konuşamaz/vampirleri duyamaz (sunucu zorlamalı)         |
| 14  | **Büyüme (v1.2+)**               | Ek roller (Cadı, Muhtar vb.), ek mekân setleri, i18n (EN), maç istatistikleri (PostgreSQL), paylaşılabilir oda davet linki (deep link)                                                                                                                                                             | Kullanıcı geri bildirimine göre önceliklendirilir                     |

**Durum (2026-12-01):** 0–7 tamam ve telefonda doğrulandı. Özel roller (Doktor, Gözcü, Avcı) 14. aşamadan öne alınıp eklendi. 8–10. aşamaların kod tarafı hazır (Dockerfile, `fly.toml`, `eas.json`, hız sınırı, izin kısıtları, `/gizlilik` sayfası, mağaza metinleri); kalan adımlar kullanıcı hesabı gerektiriyor → [`docs/RELEASE.md`](RELEASE.md).

**Güncelleme (2026-12-01, akşam):** Kullanıcı isteğiyle online ses (13) öne çekildi ve v1.0'a dahil edildi (LiveKit, iki kanallı gizlilik planı, Android ön plan hizmeti; `voice-check` ile otomatik denetim). Oyuncu moderatör seçeneği arayüzden kaldırıldı (kurucu herkes gibi oynar). 9–10'dan kod tarafı tamamlananlar: zorunlu güncelleme perdesi, uygulama içi "Verilerimi Sil". Aşağıdaki sıralama kararı bu nedenle geçersiz.

**Sıralama kararı (2026-12-01, ilk):** Online ses yerel moddan çok daha fazla altyapı (LiveKit, native modül, mikrofon izni, ek Data Safety beyanı) gerektiriyor. Play'e ilk çıkış **Yan Yana + Ajan modu + oyuncu moderatör** ile yapılır (v1.0); ses v1.1 güncellemesi olarak gelir. Böylece 14 günlük kapalı test süresi erken başlar. Online modda sesli sohbeti oyuncular şimdilik harici bir uygulamadan (Discord vb.) yapabilir.

**Play şartları (2026-12 itibarıyla kontrol edildi):**

- Kasım 2023 sonrası açılan **kişisel** geliştirici hesaplarında üretime çıkmadan önce kapalı test: **≥12 test kullanıcısı, 14 gün kesintisiz katılım.** Test grubunu (arkadaşlar, playtest grubu) 8. aşamada toplamaya başla.
- Yeni uygulamalar ve güncellemeler **Android 16 (API 36)** hedeflemeli (31 Ağustos 2026'dan beri). Expo SDK sürümünün varsayılan `targetSdkVersion`'ı derleme öncesi kontrol edilir.
- Yayın formatı AAB, Play App Signing zorunlu; EAS Build ikisini de destekler.
- Hesap türü: kişisel hesapta geliştirici adı + kimlik doğrulama gerekir; kuruluş hesabı (D-U-N-S) kapalı test şartından muaftır ama kurulumu uzundur.

**Bilinçli olarak MVP dışında:** hesap sistemi (MVP'de takma ad + cihaz ID), sohbet (text chat), eşleştirme/halka açık odalar, mağaza içi satın alma, reklam.

---

## 9. Onay Bekleyen Kararlar

1. React Native (Expo) + Node/Socket.io + LiveKit yığını — ya da Flutter tercihi.
2. Bölüm 4.1'deki kural netleştirmeleri (eşitlik, eşik, süre bitince otomatik oylama).
3. Ajan modunda 2 ajanın birbirini bilmemesi.
4. Uygulama adı ve dil (MVP yalnızca Türkçe, i18n altyapısı hazır).
5. MVP sıralaması: önce Yan Yana mod (ses gerektirmez, en hızlı oynanabilir), ses 8. aşamada.
