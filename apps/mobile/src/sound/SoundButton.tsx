import { useTranslation } from 'react-i18next';
import { IconButton } from '../components/ui/IconButton';
import { toggleSound, useSoundOn } from './engine';

/** Ses efektlerini açıp kapatır; tercih cihazda hatırlanır. */
export function SoundButton() {
  const { t } = useTranslation();
  const on = useSoundOn();
  return (
    <IconButton
      icon={on ? 'sound' : 'soundOff'}
      label={t(on ? 'sound.mute' : 'sound.unmute')}
      onPress={() => toggleSound(on)}
    />
  );
}
