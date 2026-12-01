import { Alert } from 'react-native';
import i18n from '../i18n';
import { api } from './api';

/** "Odadan çıkılsın mı?" onayı; oyun sürüyorsa geri dönülemeyeceğini de söyler. */
export function confirmLeave(inGame: boolean) {
  const t = i18n.t.bind(i18n);
  Alert.alert(t('lobby.leaveTitle'), inGame ? t('lobby.leaveGameBody') : undefined, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('lobby.leave'), style: 'destructive', onPress: () => void api.leaveRoom() },
  ]);
}
