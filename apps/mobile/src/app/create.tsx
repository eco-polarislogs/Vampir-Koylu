import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NicknameSchema, type Environment } from '@gece-yarisi/shared';
import { FormScreen } from '../components/FormScreen';
import { ProfileFields } from '../components/ProfileFields';
import { Button } from '../components/ui/Button';
import { Segmented } from '../components/ui/Segmented';
import { errorText } from '../i18n/errors';
import { api } from '../net/api';
import { useProfile } from '../store/profile';
import { colors, fonts, space, type } from '../theme/tokens';

export default function CreateRoomScreen() {
  const { t } = useTranslation();
  const { nickname, avatar } = useProfile();
  const [environment, setEnvironment] = useState<Environment>('LOCAL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = NicknameSchema.safeParse(nickname).success;

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    const res = await api.createRoom({ nickname: nickname.trim(), avatar, environment });
    setBusy(false);
    if (!res.ok) return setError(errorText(res.error));
    router.replace({ pathname: '/room/[code]', params: { code: res.data.code } });
  }

  return (
    <FormScreen
      title={t('create.title')}
      error={error}
      action={<Button label={t('create.submit')} onPress={submit} disabled={!valid || busy} />}
    >
      <View style={styles.col}>
        <ProfileFields onSubmit={submit} />
      </View>
      <View style={styles.col}>
        <Text style={styles.label}>{t('create.environment')}</Text>
        <Segmented
          value={environment}
          onChange={setEnvironment}
          options={[
            { value: 'LOCAL', label: t('create.local'), hint: t('create.localHint') },
            { value: 'ONLINE', label: t('create.online'), hint: t('create.onlineHint') },
          ]}
        />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  col: { flex: 1, gap: space.sm },
  label: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    letterSpacing: 1.2,
    color: colors.text.secondary,
    textTransform: 'uppercase',
  },
});
