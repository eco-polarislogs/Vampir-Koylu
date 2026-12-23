import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BRAND, type RoleId } from '@gece-yarisi/shared';
import { createRng } from '@gece-yarisi/game-engine';
import { createGameServer } from './app';

// Geliştirmede yerel ayarlar apps/server/.env.local'dan okunur (git'e girmez).
if (process.env.NODE_ENV !== 'production' && existsSync('.env.local')) {
  process.loadEnvFile('.env.local');
}

const port = Number(process.env.PORT ?? 3001);

/**
 * Yalnızca geliştirme: GY_DEV_SEED verilirse oda kodları ve rol dağıtımı tekrarlanabilir olur
 * (ör. telefonda vampir ekranlarını denemek için). Üretimde yok sayılır — roller tahmin edilemesin.
 */
const devSeed = process.env.NODE_ENV !== 'production' ? process.env.GY_DEV_SEED : undefined;
const rng = devSeed ? createRng(Number(devSeed)) : undefined;

const devHostRole =
  process.env.NODE_ENV !== 'production'
    ? (process.env.GY_DEV_HOST_ROLE as RoleId | undefined)
    : undefined;

const corsOrigin = process.env.CORS_ORIGIN?.split(',').map((s) => s.trim());

const { httpServer, io } = createGameServer({
  rng,
  devHostRole,
  corsOrigin,
  // Oyunun web sürümü ve APK (Docker imajında apps/server/web). Yerelde yoksa atlanır.
  webDir: process.env.WEB_DIR ?? fileURLToPath(new URL('../web', import.meta.url)),
  // Fly.io gerçek istemci IP'sini Fly-Client-IP başlığında verir (aynı Wi-Fi tespiti için).
  trustProxy: process.env.TRUST_PROXY === '1',
  // Bir insan saniyede birkaç dokunuş yapar; 30'luk patlama + 10/sn bolca yeter.
  rateLimit: { burst: 30, perSec: 10 },
});

httpServer.listen(port, () => {
  console.log(`[${BRAND.slug}] oyun sunucusu http://localhost:${port} adresinde`);
  if (rng) console.warn(`⚠ GY_DEV_SEED=${devSeed}: roller tahmin edilebilir (yalnızca test)`);
  if (devHostRole)
    console.warn(`⚠ GY_DEV_HOST_ROLE=${devHostRole}: host bu rolü alır (yalnızca test)`);
});

function shutdown() {
  console.log('Kapatılıyor…');
  io.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
