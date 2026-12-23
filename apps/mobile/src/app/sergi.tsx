import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useTranslation } from 'react-i18next';
import { Atmosphere } from '../components/Atmosphere';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { errorText } from '../i18n/errors';
import { api } from '../net/api';
import { ShowScreen } from '../show/ShowScreen';
import { useConnection } from '../store/connection';
import { useRoom } from '../store/room';
import { themeForPhase } from '../theme/phase';
import { colors, fonts, space, type } from '../theme/tokens';

/** Ücretsiz sunucu 15 dakika istek gelmezse uyur; sergi boyunca uyanık tut. */
const AWAKE_MS = 5 * 60_000;

/**
 * /sergi — büyük ekran (televizyon, projeksiyon, bilgisayar). Odayı ekran kurar; ziyaretçiler
 * QR ile katılır, oyunlar kendiliğinden başlar. Ses ve tam ekran için bir kez dokunmak gerekir.
 */
export default function ShowRoute() {
  const { t } = useTranslation();
  const view = useRoom((s) => s.view);
  const online = useConnection((s) => s.status === 'online');
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useKeepAwake();

  useEffect(() => {
    if (!started || Platform.OS !== 'web') return;
    const id = setInterval(() => void fetch('/health').catch(() => {}), AWAKE_MS);
    return () => clearInterval(id);
  }, [started]);

  // Sunucu yeniden başladıysa oda silinmiştir: kimse dokunmadan yenisini kur.
  const mine = !!view?.show?.isScreen;
  useEffect(() => {
    if (!started || !online || mine) return;
    void api.createShow().then((r) => setError(r.ok ? null : errorText(r.error)));
  }, [started, online, mine]);

  if (started && view && mine) return <ShowScreen view={view} />;

  return (
    <View style={styles.root}>
      <Atmosphere theme={themeForPhase('NIGHT')} moonLeft={0.8} />
      <View style={styles.back}>
        <IconButton icon="back" label={t('common.back')} onPress={() => router.replace('/')} />
      </View>
      <View style={styles.card}>
        <Text style={styles.title} accessibilityRole="header">
          {t('show.title')}
        </Text>
        {(t('show.steps', { returnObjects: true }) as string[]).map((s, i) => (
          <Text key={s} style={styles.step}>
            {i + 1}. {s}
          </Text>
        ))}
        {error && <Text style={styles.error}>{error}</Text>}
        <View style={styles.button}>
          <Button
            label={started ? t('connection.connecting') : t('show.begin')}
            disabled={started || !online}
            onPress={() => {
              if (Platform.OS === 'web')
                void document.documentElement.requestFullscreen?.().catch(() => {});
              setStarted(true);
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', backgroundColor: colors.bg.base },
  back: { position: 'absolute', top: space.lg, left: space.lg },
  card: { width: 600, maxWidth: '86%', marginLeft: '9%', gap: space.md },
  title: { fontFamily: fonts.display, fontSize: type.xl + 6, color: colors.text.primary },
  step: { fontFamily: fonts.body, fontSize: 17, lineHeight: 26, color: colors.text.primary },
  error: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.danger },
  button: { width: 280, marginTop: space.sm },
});
