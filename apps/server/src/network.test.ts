import { describe, expect, it } from 'vitest';
import { networkKey, networkPart } from './network';

describe('ağ anahtarı (aynı Wi-Fi)', () => {
  it('IPv4: aynı genel adres aynı ağ, farklı adres farklı ağ', () => {
    expect(networkPart('85.105.1.2')).toBe('85.105.1.2');
    expect(networkPart('::ffff:85.105.1.2')).toBe('85.105.1.2');
  });

  it('IPv6: aynı /64 önekindeki cihazlar aynı ağ', () => {
    const a = networkPart('2a02:4e0:2d1:aa00:1111:2222:3333:4444');
    const b = networkPart('2a02:4e0:2d1:aa00:9999::1');
    expect(a).toBe(b);
    expect(networkPart('2a02:4e0:2d1:bb00::1')).not.toBe(a);
  });

  it('özel ve loopback adresler tek bir yerel ağ sayılır', () => {
    for (const ip of [
      '127.0.0.1',
      '192.168.1.20',
      '10.0.0.5',
      '172.20.1.1',
      '::1',
      'fe80::1',
      'fd00::5',
    ]) {
      expect(networkPart(ip)).toBe('local');
    }
  });

  it('IP saklanmaz: anahtar karmadır; vekil başlığına yalnızca güvenilince bakılır', () => {
    const k = networkKey('85.105.1.2', {}, false)!;
    expect(k).toMatch(/^[0-9a-f]{16}$/);
    expect(k).not.toContain('85');
    const headers = { 'fly-client-ip': '88.1.1.1' };
    expect(networkKey('10.0.0.1', headers, true)).toBe(networkKey('88.1.1.1', {}, false));
    const cf = { 'cf-connecting-ip': '88.1.1.1', 'x-forwarded-for': '1.2.3.4, 88.1.1.1' };
    expect(networkKey('10.0.0.1', cf, true)).toBe(networkKey('88.1.1.1', {}, false));
    expect(networkKey('10.0.0.1', headers, false)).toBe(networkKey('127.0.0.1', {}, false));
  });
});
