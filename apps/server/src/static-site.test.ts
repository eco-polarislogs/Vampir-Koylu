import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStaticSite } from './static-site';

describe('static site', () => {
  let server: Server;
  let base: string;

  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gy-web-'));
    writeFileSync(join(dir, 'index.html'), '<p>spa</p>');
    writeFileSync(join(dir, 'indir.html'), '<p>indir</p>');
    writeFileSync(join(dir, 'gece-yarisi.apk'), 'APK');
    mkdirSync(join(dir, '_expo'));
    writeFileSync(join(dir, '_expo', 'app-abc.js'), 'js');
    writeFileSync(join(tmpdir(), 'gy-secret.txt'), 'secret');
    const site = createStaticSite(dir);
    server = createServer((req, res) => {
      if (!site.handle(req, res)) res.writeHead(404).end('api');
    });
    await new Promise<void>((r) => server.listen(0, r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  it('serves the app shell for client routes', async () => {
    for (const path of ['/', '/join', '/room/ABCD']) {
      const res = await fetch(base + path);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('<p>spa</p>');
    }
  });

  it('serves extensionless html pages and hashed assets with long cache', async () => {
    expect(await (await fetch(`${base}/indir`)).text()).toBe('<p>indir</p>');
    const js = await fetch(`${base}/_expo/app-abc.js`);
    expect(js.headers.get('cache-control')).toContain('immutable');
  });

  it('serves the apk as a download', async () => {
    const res = await fetch(`${base}/gece-yarisi.apk`);
    expect(res.headers.get('content-type')).toBe('application/vnd.android.package-archive');
    expect(res.headers.get('content-disposition')).toContain('attachment');
  });

  it('leaves socket.io, missing files and path escapes to the api', async () => {
    expect(await (await fetch(`${base}/socket.io/?EIO=4`)).text()).toBe('api');
    expect((await fetch(`${base}/missing.js`)).status).toBe(404);
    expect((await fetch(`${base}/..%2fgy-secret.txt`)).status).toBe(404);
  });

  it('is disabled without a build folder', () => {
    expect(createStaticSite(undefined).enabled).toBe(false);
    expect(createStaticSite(join(tmpdir(), 'gy-does-not-exist')).enabled).toBe(false);
  });
});
