/**
 * Uygulama kimliği tek yerden yönetilir. Ad değişirse sadece brand.json güncellenir;
 * mobil app.config.ts ve sunucu bu dosyayı okur.
 */
import brandJson from '../brand.json';

export const BRAND = brandJson as Readonly<{
  name: string;
  slug: string;
  scheme: string;
  androidPackage: string;
  iosBundleId: string;
  /** Mağaza derlemelerinin bağlandığı oyun sunucusu (https → wss) */
  serverUrl: string;
}>;
