import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  NicknameSchema,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  RoomCodeSchema,
} from '@gece-yarisi/shared';
import { FormScreen } from '../components/FormScreen';
import { ProfileFields } from '../components/ProfileFields';
import { Button } from '../components/ui/Button';
import { errorText } from '../i18n/errors';
import { api } from '../net/api';
import { useProfile } from '../store/profile';
import { colors, fonts, HIT, radius, space, type } from '../theme/tokens';

/** Yazılan metni oda kodu alfabesine indirger (küçük harf, boşluk, 0/O gibi karışanlar atılır). */
function cleanCode(raw: string) {
  return [...raw.toLocaleUpperCase('en')]
    .filter((ch) => ROOM_CODE_ALPHABET.includes(ch))
    .join('')
    .slice(0, ROOM_CODE_LENGTH);
}

export default function JoinRoomScreen() {
  const { t } = useTranslation();
  // QR / paylaşım bağlantısı ile gelindiyse kod hazır gelir.
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(() => cleanCode(params.code ?? ''));
  const { nickname, avatar } = useProfile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid =
    RoomCodeSchema.safeParse(code).success && NicknameSchema.safeParse(nickname).success;

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    const res = await api.joinRoom({ code, nickname: nickname.trim(), avatar });
    setBusy(false);
    if (!res.ok) return setError(errorText(res.error));
    router.replace({ pathname: '/room/[code]', params: { code: res.data.code } });
  }

  return (
    <FormScreen
      title={t('join.title')}
      error={error}
      action={<Button label={t('join.submit')} onPress={submit} disabled={!valid || busy} />}
    >
      <View style={styles.col}>
        <Text style={styles.label} nativeID="codeLabel">
          {t('join.code')}
        </Text>
        <TextInput
          accessibilityLabelledBy="codeLabel"
          value={code}
          onChangeText={(v) => setCode(cleanCode(v))}
          autoFocus={!params.code}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="visible-password"
          maxLength={ROOM_CODE_LENGTH + 2}
          placeholder="K7M4QX"
          placeholderTextColor={colors.border.strong}
          returnKeyType="next"
          disableFullscreenUI
          style={styles.codeInput}
          selectionColor={colors.night.glow}
        />
        <Text style={styles.hint}>{t('join.codeHint')}</Text>
      </View>
      <View style={styles.col}>
        <ProfileFields onSubmit={submit} />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  col: { flex: 1, gap: space.xs + 2 },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    letterSpacing: 1.2,
    color: colors.text.secondary,
    textTransform: 'uppercase',
  },
  codeInput: {
    minHeight: HIT + 16,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: 'rgba(20,22,38,0.8)',
    color: colors.night.glow,
    fontFamily: fonts.bodySemi,
    fontSize: type.xl,
    letterSpacing: 8,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  hint: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted },
});
