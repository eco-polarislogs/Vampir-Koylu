/**
 * Avatar seti: şimdilik renkli daire + baş harf (tasarım tuvalindeki gibi).
 * Anahtarlar sunucuya gider (`AvatarSchema`: küçük harf/rakam), renkler yalnızca istemcide.
 */
export const AVATARS = [
  { key: 'moon', color: '#B9A6FF' },
  { key: 'ember', color: '#F5B33D' },
  { key: 'tide', color: '#2DD4BF' },
  { key: 'rose', color: '#FF8A9B' },
  { key: 'gold', color: '#FFD98A' },
  { key: 'mint', color: '#99F6E4' },
  { key: 'lilac', color: '#C4B5FD' },
  { key: 'sky', color: '#93C5FD' },
] as const;

/** Bilinmeyen anahtar (ör. botlar) için anahtardan sabit bir renk seçilir. */
export function avatarColor(key: string): string {
  const known = AVATARS.find((a) => a.key === key);
  if (known) return known.color;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length]!.color;
}
