/** İstemci ve sunucunun aynı olay sözleşmesini konuştuğunu doğrulamak için. Kırıcı değişiklikte artır. */
export const PROTOCOL_VERSION = 6;

/** Oda kodu alfabesi: karışabilen karakterler (0/O, 1/I/L) çıkarıldı. */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 6;

export const LIMITS = {
  minPlayers: 4,
  maxPlayers: 16,
  nicknameMin: 2,
  nicknameMax: 16,
  /** Bağlantısı kopan oyuncunun koltuğu bu süre boyunca tutulur. */
  reconnectGraceMs: 60_000,
  /** Sergi ekranında: yeterli oyuncu toplanınca oyun bu süre sonra kendiliğinden başlar. */
  showStartMs: 30_000,
  /** Geri sayım sürerken yeni biri katılırsa en az bu kadar beklenir. */
  showJoinMs: 10_000,
  /** Kurucu ayar değiştirirse geri sayımda en az bu kadar kalır. */
  showEditMs: 15_000,
  /** Oyun bitince sonuç ekranı; sonra "Bir daha" demeyenler çıkar, sıradakiler oynar. */
  showEndMs: 25_000,
  /** Sergide telefonunu cebine koyup giden, sıradakileri bekletmesin. */
  showGraceLobbyMs: 15_000,
  showGraceGameMs: 30_000,
} as const;
