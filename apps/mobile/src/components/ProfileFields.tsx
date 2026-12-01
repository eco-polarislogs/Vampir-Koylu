import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Haptics from 'expo-haptics';
import { LIMITS } from '@gece-yarisi/shared';
import { useProfile } from '../store/profile';
import { AVATARS } from '../theme/avatars';
import { colors, fonts, HIT, radius, space, type } from '../theme/tokens';
import { Avatar } from './Avatar';

/** Takma ad + avatar seçimi; değerler cihazda hatırlanır. */
export function ProfileFields({ onSubmit }: { onSubmit?: () => void }) {
  const { t } = useTranslation();
  const { nickname, avatar, setNickname, setAvatar } = useProfile();

  return (
    <View style={styles.wrap}>
      <View style={styles.field}>
        <Text style={styles.label} nativeID="nicknameLabel">
          {t('profile.nickname')}
        </Text>
        <TextInput
          accessibilityLabelledBy="nicknameLabel"
          value={nickname}
          onChangeText={setNickname}
          placeholder={t('profile.nicknamePlaceholder')}
          placeholderTextColor={colors.text.muted}
          maxLength={LIMITS.nicknameMax}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="go"
          onSubmitEditing={onSubmit}
          // Yatay ekranda Android klavyesi tam ekran düzenleme moduna geçmesin.
          disableFullscreenUI
          style={styles.input}
          selectionColor={colors.night.glow}
        />
        <Text style={styles.hint}>
          {t('profile.nicknameHint', { min: LIMITS.nicknameMin, max: LIMITS.nicknameMax })}
        </Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('profile.avatar')}</Text>
        <View style={styles.avatars} accessibilityRole="radiogroup">
          {AVATARS.map((a, i) => {
            const selected = a.key === avatar;
            return (
              <Pressable
                key={a.key}
                accessibilityRole="radio"
                accessibilityLabel={t('profile.avatarLabel', { index: i + 1 })}
                accessibilityState={{ selected }}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setAvatar(a.key);
                }}
                style={[styles.avatarHit, selected && { borderColor: a.color }]}
              >
                <Avatar avatar={a.key} nickname={nickname || '?'} size={36} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.lg },
  field: { gap: space.xs + 2 },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    letterSpacing: 1.2,
    color: colors.text.secondary,
    textTransform: 'uppercase',
  },
  input: {
    minHeight: HIT,
    paddingHorizontal: space.md,
    borderRadius: radius.md - 2,
    borderWidth: 1,
    borderColor: colors.border.strong,
    backgroundColor: 'rgba(20,22,38,0.8)',
    color: colors.text.primary,
    fontFamily: fonts.bodyMedium,
    fontSize: type.md,
  },
  hint: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted },
  avatars: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  avatarHit: {
    width: HIT,
    height: HIT,
    borderRadius: HIT / 2,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
