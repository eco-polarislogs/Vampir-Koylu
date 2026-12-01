/** İstemci ve sunucunun aynı olay sözleşmesini konuştuğunu doğrulamak için. Kırıcı değişiklikte artır. */
export const PROTOCOL_VERSION = 3;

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
} as const;
