import { Platform } from 'react-native';

/**
 * Telefon tarayıcısında adres çubuğu yatay ekranın ~dörtte birini yer. İlk dokunuşta
 * tam ekrana geçip yönü yataya kilitler (Android Chrome destekler; iPhone Safari desteklemez,
 * orada "Ana Ekrana Ekle" tam ekran açar). Tam ekrandan çıkılırsa bir sonraki dokunuşta yine dener.
 */
export function installWebFullscreen() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  const standalone = window.matchMedia?.(
    '(display-mode: fullscreen), (display-mode: standalone)',
  ).matches;
  const root = document.documentElement;
  if (!touch || standalone || !root.requestFullscreen) return;

  document.addEventListener(
    'pointerup',
    () => {
      if (document.fullscreenElement) return;
      root
        .requestFullscreen({ navigationUI: 'hide' })
        .then(() => {
          const orientation = screen.orientation as ScreenOrientation & {
            lock?: (o: string) => Promise<void>;
          };
          return orientation.lock?.('landscape');
        })
        .catch(() => {
          // Tarayıcı izin vermediyse oyun normal sayfada sürer.
        });
    },
    { passive: true },
  );
}
