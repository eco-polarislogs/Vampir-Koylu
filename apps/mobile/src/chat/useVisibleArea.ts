import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions } from 'react-native';

export interface VisibleArea {
  top: number;
  left: number;
  width: number;
  height: number;
  keyboard: boolean;
}

/** Klavyenin kapattığı yükseklik bundan azsa klavye sayılmaz (adres çubuğu oynaması vb.). */
const MIN_KEYBOARD = 110;

/**
 * Ekranın klavyeden artakalan bölümü. Yatay telefonda klavye ekranın yarısından fazlasını
 * kapatır; yazı kutusu bu alana yerleşmezse yazdığın görünmez.
 */
export function useVisibleArea(): VisibleArea {
  const win = useWindowDimensions();
  const [web, setWeb] = useState<VisibleArea | null>(null);
  const [kb, setKb] = useState(0);
  /** Bu genişlikte görülen en büyük yükseklik = klavyesiz ekran. */
  const tallest = useRef({ width: 0, height: 0 });

  useEffect(() => {
    if (Platform.OS !== 'web') {
      const show = Keyboard.addListener('keyboardDidShow', (e) => setKb(e.endCoordinates.height));
      const hide = Keyboard.addListener('keyboardDidHide', () => setKb(0));
      return () => {
        show.remove();
        hide.remove();
      };
    }
    const vv = window.visualViewport;
    if (!vv) return;
    const read = () => {
      const t = tallest.current;
      const turned = Math.abs(t.width - vv.width) > 1;
      tallest.current = {
        width: vv.width,
        height: turned ? vv.height : Math.max(t.height, vv.height),
      };
      setWeb({
        top: vv.offsetTop,
        left: vv.offsetLeft,
        width: vv.width,
        height: vv.height,
        keyboard: tallest.current.height - vv.height > MIN_KEYBOARD,
      });
    };
    read();
    vv.addEventListener('resize', read);
    vv.addEventListener('scroll', read);
    return () => {
      vv.removeEventListener('resize', read);
      vv.removeEventListener('scroll', read);
    };
  }, []);

  if (Platform.OS !== 'web')
    return { top: 0, left: 0, width: win.width, height: win.height - kb, keyboard: kb > 0 };
  return web ?? { top: 0, left: 0, width: win.width, height: win.height, keyboard: false };
}
