import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { SPY } from '@gece-yarisi/game-engine';
import { errorText } from '../../i18n/errors';
import { api } from '../../net/api';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';

/**
 * Mekân listesi — HERKES açabilir (Spyfall'daki gibi liste herkesin önünde). Yalnızca ajan
 * (`canGuess`) bir mekân seçip tahmin edebilir; böylece düğmeye basmak kimseyi ele vermez.
 */
export function LocationList({
  visible,
  onClose,
  canGuess,
}: {
  visible: boolean;
  onClose: () => void;
  canGuess: boolean;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = selected ? SPY.locationById(selected)?.name : undefined;

  function confirmGuess() {
    if (!selected || !name) return;
    Alert.alert(t('spy.list.confirmTitle', { name }), t('spy.list.confirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('spy.list.confirm'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          const res = await api.guessLocation(selected);
          setBusy(false);
          if (!res.ok) Alert.alert(errorText(res.error));
          else onClose();
        },
      },
    ]);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      supportedOrientations={['landscape']}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.backdrop}>
        <SafeAreaView style={styles.panel} edges={['left', 'right', 'top', 'bottom']}>
          <View style={styles.header}>
            <IconButton icon="back" label={t('spy.list.close')} onPress={onClose} />
            <View style={styles.flex}>
              <Text style={styles.title} accessibilityRole="header">
                {t('spy.list.title')}
              </Text>
              <Text style={styles.note}>
                {canGuess ? t('spy.list.spyNote') : t('spy.list.agentNote')}
              </Text>
            </View>
            {canGuess && (
              <View style={styles.guess}>
                <Button
                  label={t('spy.list.guess')}
                  accent={colors.spy.accent}
                  disabled={!selected || busy}
                  onPress={confirmGuess}
                />
              </View>
            )}
          </View>
          <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
            {SPY.LOCATIONS.map((l) => {
              const on = canGuess && selected === l.id;
              return (
                <Pressable
                  key={l.id}
                  disabled={!canGuess}
                  accessibilityRole={canGuess ? 'radio' : 'text'}
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setSelected(l.id);
                  }}
                  style={[styles.item, on && styles.itemOn]}
                >
                  <Text style={[styles.itemText, on && styles.itemTextOn]} numberOfLines={1}>
                    {l.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(3,10,10,0.75)' },
  panel: { flex: 1, paddingHorizontal: space.xxl, paddingTop: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  flex: { flex: 1 },
  title: { fontFamily: fonts.displaySemi, fontSize: type.lg, color: colors.text.primary },
  note: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.secondary, marginTop: 2 },
  guess: { width: 240 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingBottom: space.xxl },
  item: {
    width: '19%',
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    borderRadius: radius.md - 2,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    backgroundColor: 'rgba(11,59,56,0.45)',
  },
  itemOn: { borderColor: colors.spy.accent, backgroundColor: 'rgba(45,212,191,0.22)' },
  itemText: {
    fontFamily: fonts.bodyMedium,
    fontSize: 13,
    color: colors.text.primary,
    textAlign: 'center',
  },
  itemTextOn: { color: colors.spy.glow },
});
