/**
 * Karakter portreleri. Anahtarlar sunucuya gider (`AvatarSchema`: küçük harf/rakam);
 * çizim tamamen istemcide (components/Avatar.tsx) parametrik SVG ile yapılır.
 * Eski sürümün anahtarları (moon, ember, …) korunur — kayıtlı profiller bozulmasın.
 */
export type Headwear =
  | 'hood'
  | 'witch'
  | 'tophat'
  | 'crown'
  | 'bandana'
  | 'beret'
  | 'ears'
  | 'longhair'
  | 'bun'
  | 'cap'
  | 'flower'
  | 'horns';

export interface Character {
  key: string;
  /** Portre arka planı: üst → alt */
  bg: readonly [string, string];
  /** Seçim halkası / vurgu */
  color: string;
  skin: string;
  /** Saç / başlık ana rengi */
  hair: string;
  /** Pelerin/yaka rengi */
  cloak: string;
  headwear: Headwear;
  /** Göz rengi */
  eye: string;
}

export const AVATARS: readonly Character[] = [
  {
    key: 'moon',
    bg: ['#4C3A9E', '#1B1440'],
    color: '#B9A6FF',
    skin: '#F1D3BC',
    hair: '#2A2150',
    cloak: '#3B2F7A',
    headwear: 'hood',
    eye: '#7C5CFF',
  },
  {
    key: 'ember',
    bg: ['#A3521C', '#3A1A08'],
    color: '#F5B33D',
    skin: '#E7B892',
    hair: '#6B2A12',
    cloak: '#7A3412',
    headwear: 'bandana',
    eye: '#3B1D0C',
  },
  {
    key: 'tide',
    bg: ['#137A72', '#06302C'],
    color: '#2DD4BF',
    skin: '#C99773',
    hair: '#0E3B36',
    cloak: '#0F5650',
    headwear: 'cap',
    eye: '#0B2B28',
  },
  {
    key: 'rose',
    bg: ['#A33B5A', '#3A0E1E'],
    color: '#FF8A9B',
    skin: '#F4D0C2',
    hair: '#5A1A2E',
    cloak: '#7A2340',
    headwear: 'flower',
    eye: '#3A0E1E',
  },
  {
    key: 'gold',
    bg: ['#9A7A1E', '#3A2A06'],
    color: '#FFD98A',
    skin: '#EBC39E',
    hair: '#E5B53A',
    cloak: '#6B4A0E',
    headwear: 'crown',
    eye: '#3A2A06',
  },
  {
    key: 'mint',
    bg: ['#2F8A5E', '#0B2E1E'],
    color: '#99F6E4',
    skin: '#8D5B3E',
    hair: '#1A1310',
    cloak: '#1E5A3E',
    headwear: 'bun',
    eye: '#1A1310',
  },
  {
    key: 'lilac',
    bg: ['#6D3FA8', '#22103E'],
    color: '#C4B5FD',
    skin: '#F0CDB5',
    hair: '#1E1438',
    cloak: '#3E2470',
    headwear: 'witch',
    eye: '#22103E',
  },
  {
    key: 'sky',
    bg: ['#2F5FA8', '#0C1E3E'],
    color: '#93C5FD',
    skin: '#DDB08C',
    hair: '#111827',
    cloak: '#1E3A6E',
    headwear: 'tophat',
    eye: '#111827',
  },
  {
    key: 'fox',
    bg: ['#B5541C', '#3E1606'],
    color: '#FDBA74',
    skin: '#F6D7BF',
    hair: '#E2701F',
    cloak: '#5A2A0E',
    headwear: 'ears',
    eye: '#3E1606',
  },
  {
    key: 'raven',
    bg: ['#2B2F3E', '#0A0C14'],
    color: '#CBD5E1',
    skin: '#C9A88E',
    hair: '#0B0D14',
    cloak: '#1A1D2A',
    headwear: 'longhair',
    eye: '#5B6B8A',
  },
  {
    key: 'sage',
    bg: ['#4F6B2A', '#18220A'],
    color: '#BEF264',
    skin: '#E2BC98',
    hair: '#3A2A1A',
    cloak: '#34461A',
    headwear: 'beret',
    eye: '#18220A',
  },
  {
    key: 'imp',
    bg: ['#7A1F3A', '#24060F'],
    color: '#FDA4AF',
    skin: '#D9A07E',
    hair: '#2A0A12',
    cloak: '#4A0F22',
    headwear: 'horns',
    eye: '#24060F',
  },
] as const;

/** Bilinmeyen anahtar (ör. botlar) için anahtardan sabit bir karakter seçilir. */
export function characterFor(key: string): Character {
  const known = AVATARS.find((a) => a.key === key);
  if (known) return known;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length]!;
}

export function avatarColor(key: string): string {
  return characterFor(key).color;
}
