import { Alert, Platform, type AlertButton } from 'react-native';

/**
 * react-native-web'de Alert.alert hiçbir şey yapmaz; onay soran her buton (odadan çık,
 * oyuncu at, verilerimi sil…) web'de ölü kalırdı. Tarayıcının kendi pencereleriyle karşılar:
 * tek butonlu → alert, iptal + eylem → confirm.
 */
export function installWebAlert() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');
    const cancel = buttons?.find((b) => b.style === 'cancel');
    const action = buttons?.find((b) => b !== cancel);
    if (!action) {
      window.alert(text);
      cancel?.onPress?.();
      return;
    }
    if (window.confirm(text)) action.onPress?.();
    else cancel?.onPress?.();
  };
}
