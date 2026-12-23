import { createHash } from 'node:crypto';

/**
 * "Aynı Wi-Fi" tespiti: aynı yerel ağdaki telefonlar internete aynı genel IPv4 adresinden
 * (NAT) ya da aynı IPv6 /64 önekinden çıkar. Sunucu bu adresin KARMASINI (hash) anahtar olarak
 * kullanır; IP'nin kendisi saklanmaz ve istemciye gönderilmez.
 *
 * Geliştirmede (adb reverse / aynı LAN'daki bilgisayar) adresler özel/loopback olur: bunların
 * hepsi tek bir "yerel" ağ sayılır.
 */
export function networkKey(
  socketAddress: string | undefined,
  headers: Record<string, string | string[] | undefined>,
  trustProxy: boolean,
): string | null {
  let ip = socketAddress;
  if (trustProxy) {
    // Fly.io ve Cloudflare (Render onun arkasında) gerçek istemci IP'sini kendileri yazar.
    const edge = first(headers['fly-client-ip']) ?? first(headers['cf-connecting-ip']);
    const xff = first(headers['x-forwarded-for'])?.split(',')[0]?.trim();
    ip = edge ?? xff ?? ip;
  }
  if (!ip) return null;
  return hash(networkPart(ip));
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const hash = (s: string) => createHash('sha256').update(`gy-net:${s}`).digest('hex').slice(0, 16);

/** IP → ağ kimliği: IPv4 tam adres, IPv6 ilk 64 bit, özel/loopback adresler "local". */
export function networkPart(raw: string): string {
  let ip = raw.trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7); // IPv4-eşlemeli IPv6
  if (ip.includes('.')) {
    return isPrivateV4(ip) ? 'local' : ip;
  }
  const groups = expandV6(ip);
  if (!groups) return ip;
  const head = groups[0]!;
  // ::1 loopback, fc00::/7 benzersiz yerel, fe80::/10 bağlantı-yerel
  if (
    groups.every((g, i) => (i < 7 ? g === 0 : g === 1)) ||
    (head & 0xfe00) === 0xfc00 ||
    (head & 0xffc0) === 0xfe80
  ) {
    return 'local';
  }
  return groups
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(':');
}

function isPrivateV4(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number) as [number, number];
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

function expandV6(ip: string): number[] | null {
  const [left, right] = ip.split('::') as [string, string | undefined];
  const l = left ? left.split(':') : [];
  const r = right ? right.split(':') : [];
  if (ip.includes('::')) {
    const fill = 8 - l.length - r.length;
    if (fill < 0) return null;
    const all = [...l, ...Array(fill).fill('0'), ...r];
    return all.map((g) => parseInt(g, 16));
  }
  if (l.length !== 8) return null;
  return l.map((g) => parseInt(g, 16));
}
