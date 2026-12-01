import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {
  NicknameSchema,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  RoomCodeSchema,
  type NearbyRoom,
} from '@gece-yarisi/shared';
import { Avatar } from '../components/Avatar';
import { FormScreen } from '../components/FormScreen';
import { ProfileFields } from '../components/ProfileFields';
import { Button } from '../components/ui/Button';
import { Surface } from '../components/ui/Surface';
import { errorText } from '../i18n/errors';
import { api } from '../net/api';
import { useNearbyRooms } from '../net/nearby';
import { useProfile } from '../store/profile';
import { colors, fonts, HIT, radius, space, type } from '../theme/tokens';

/** Yazılan metni oda kodu alfabesine indirger (küçük harf, boşluk, 0/O gibi karışanlar atılır). */
function cleanCode(raw: string) {
  return [...raw.toLocaleUpperCase('en')]
    .filter((ch) => ROOM_CODE_ALPHABET.includes(ch))
    .join('')
    .slice(0, ROOM_CODE_LENGTH);
}

/**
 * Odaya katıl: aynı Wi-Fi'daki açık odalar tek dokunuşla; uzaktakiler için oda kodu
 * (ya da QR — kamera bu ekranı kod dolu açar).
 */
export default function JoinRoomScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(() => cleanCode(params.code ?? ''));
  const { nickname, avatar } = useProfile();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nearby = useNearbyRooms(!params.code);
  const nickOk = NicknameSchema.safeParse(nickname).success;
  const valid = RoomCodeSchema.safeParse(code).success && nickOk;

  async function join(target: string) {
    if (busy) return;
    if (!nickOk) return setError(t('join.needNickname'));
    setBusy(true);
    setError(null);
    const res = await api.joinRoom({ code: target, nickname: nickname.trim(), avatar });
    setBusy(false);
    if (!res.ok) return setError(errorText(res.error));
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace({ pathname: '/room/[code]', params: { code: res.data.code } });
  }

  return (
    <FormScreen
      title={t('join.title')}
      error={error}
      action={
        <Button
          label={t('join.submit')}
          onPress={() => void join(code)}
          disabled={!valid || busy}
        />
      }
    >
      <View style={styles.col}>
        {!params.code && (
          <>
            <View style={styles.nearbyHeader}>
              <Pulse />
              <Text style={styles.label}>{t('join.nearby')}</Text>
            </View>
            {nearby.length === 0 ? (
              <Text style={styles.empty}>{t('join.nearbyEmpty')}</Text>
            ) : (
              <View style={styles.list}>
                {nearby.map((r) => (
                  <NearbyRow
                    key={r.code}
                    room={r}
                    disabled={busy}
                    onPress={() => void join(r.code)}
                  />
                ))}
              </View>
            )}
            <View style={styles.divider}>
              <View style={styles.line} />
              <Text style={styles.dividerText}>{t('join.orCode')}</Text>
              <View style={styles.line} />
            </View>
          </>
        )}
        <TextInput
          accessibilityLabel={t('join.code')}
          value={code}
          onChangeText={(v) => setCode(cleanCode(v))}
          autoFocus={false}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="visible-password"
          maxLength={ROOM_CODE_LENGTH + 2}
          placeholder="K7M4QX"
          placeholderTextColor={colors.border.strong}
          returnKeyType="go"
          onSubmitEditing={() => valid && void join(code)}
          disableFullscreenUI
          style={styles.codeInput}
          selectionColor={colors.night.glow}
        />
        <Text style={styles.hint}>{t('join.codeHint')}</Text>
      </View>
      <View style={styles.col}>
        <ProfileFields onSubmit={() => valid && void join(code)} />
      </View>
    </FormScreen>
  );
}

function NearbyRow({
  room,
  onPress,
  disabled,
}: {
  room: NearbyRoom;
  onPress: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Animated.View entering={FadeInDown.duration(300)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('join.nearbyRoom', { name: room.hostNickname })}, ${t('join.nearbyJoin')}`}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Surface
          style={styles.row}
          radius={radius.md}
          tint="rgba(45,212,191,0.14)"
          border="rgba(153,246,228,0.3)"
        >
          <Avatar avatar={room.hostAvatar} nickname={room.hostNickname} size={40} />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {t('join.nearbyRoom', { name: room.hostNickname })}
            </Text>
            <Text style={styles.rowMeta} numberOfLines={1}>
              {t('join.nearbyMeta', { count: room.players, mode: t(`chips.${room.gameMode}`) })}
            </Text>
          </View>
          <View style={styles.joinPill}>
            <Text style={styles.joinPillText}>{t('join.nearbyJoin')}</Text>
          </View>
        </Surface>
      </Pressable>
    </Animated.View>
  );
}

/** "Aranıyor" nabzı: Wi-Fi taramasının sürdüğünü gösterir. */
function Pulse() {
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    v.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
  }, [reduced, v]);
  const ring = useAnimatedStyle(() => ({
    opacity: 1 - v.value,
    transform: [{ scale: 1 + v.value * 1.8 }],
  }));
  return (
    <View style={styles.pulse}>
      <Animated.View style={[styles.pulseRing, ring]} />
      <View style={styles.pulseDot} />
    </View>
  );
}

const styles = StyleSheet.create({
  col: { flex: 1, gap: space.xs + 2 },
  nearbyHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    letterSpacing: 1.2,
    color: colors.text.secondary,
    textTransform: 'uppercase',
  },
  empty: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: colors.text.muted },
  list: { gap: space.xs + 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.sm + 2,
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: fonts.bodySemi, fontSize: type.sm + 1, color: colors.text.primary },
  rowMeta: { fontFamily: fonts.body, fontSize: type.xs, color: colors.spy.glow },
  joinPill: {
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.spy.accent,
  },
  joinPillText: { fontFamily: fonts.bodySemi, fontSize: type.xs + 1, color: '#062A2A' },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginVertical: space.xs },
  line: { flex: 1, height: 1, backgroundColor: colors.border.subtle },
  dividerText: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted },
  codeInput: {
    minHeight: HIT + 8,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: 'rgba(20,22,38,0.8)',
    color: colors.night.glow,
    fontFamily: fonts.bodySemi,
    fontSize: type.xl - 4,
    letterSpacing: 8,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  hint: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted },
  pulse: { width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  pulseRing: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.spy.accent,
  },
  pulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.spy.accent },
});
