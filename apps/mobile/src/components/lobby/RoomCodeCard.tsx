import { useEffect, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import { resolveServerUrl } from '../../net/config';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { Icon, type IconName } from '../ui/Icon';
import { Surface } from '../ui/Surface';

/** Büyük oda kodu + kopyala/paylaş + katılım QR'ı (telefon kamerası doğrudan Katıl ekranını açar). */
export function RoomCodeCard({ code }: { code: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const joinUrl = joinLink(code);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <Surface style={styles.card} tint="rgba(124,92,255,0.16)" border="rgba(185,166,255,0.22)">
      <View style={styles.left}>
        <Text style={styles.caption}>{t('lobby.roomCode')}</Text>
        <Text style={styles.code} selectable accessibilityLabel={[...code].join(' ')}>
          {code}
        </Text>
        <View style={styles.actions}>
          <SmallButton
            icon={copied ? 'check' : 'copy'}
            label={copied ? t('lobby.copied') : t('lobby.copy')}
            onPress={async () => {
              await Clipboard.setStringAsync(code);
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              setCopied(true);
            }}
          />
          <SmallButton
            icon="share"
            label={t('lobby.share')}
            onPress={() => void shareInvite(t('lobby.shareMessage', { code, url: joinUrl }))}
          />
        </View>
      </View>
      <View
        style={styles.qr}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('lobby.qrLabel')}
      >
        <QRCode
          value={joinUrl}
          size={54}
          color={colors.bg.base}
          backgroundColor={colors.text.primary}
        />
      </View>
    </Surface>
  );
}

/**
 * Davet bağlantısı. Yayın sürümünde web adresi: uygulaması olmayan da dokununca tarayıcıda
 * doğrudan odaya katılır. Geliştirmede Expo'nun kendi bağlantısı (exp://…).
 */
function joinLink(code: string): string {
  if (Platform.OS === 'web' || __DEV__)
    return Linking.createURL('/join', { queryParams: { code } });
  return `${resolveServerUrl()}/join?code=${encodeURIComponent(code)}`;
}

/** Web'de paylaşım menüsü yoksa (masaüstü tarayıcı) metni panoya kopyalar. */
async function shareInvite(message: string) {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.share) {
    await Clipboard.setStringAsync(message);
    window.alert(message);
    return;
  }
  try {
    await Share.share({ message });
  } catch {
    // Kullanıcı paylaşımı kapattı.
  }
}

function SmallButton(props: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={props.onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.small, pressed && styles.pressed]}
    >
      <Icon name={props.icon} size={14} />
      <Text style={styles.smallText}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm + 2,
    paddingHorizontal: space.md,
  },
  left: { flex: 1, gap: 2 },
  caption: {
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 1.5,
    color: colors.text.secondary,
  },
  code: {
    fontFamily: fonts.display,
    fontSize: type.lg + 8,
    letterSpacing: 6,
    color: colors.night.glow,
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(185,166,255,0.5)',
    textShadowRadius: 18,
  },
  actions: { flexDirection: 'row', gap: space.xs + 2, marginTop: space.xs },
  small: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 32,
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.sm + 1,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  pressed: { backgroundColor: 'rgba(255,255,255,0.12)' },
  smallText: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.text.primary },
  qr: { padding: 6, borderRadius: radius.sm + 2, backgroundColor: colors.text.primary },
});
