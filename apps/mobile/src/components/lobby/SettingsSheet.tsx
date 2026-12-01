import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { UpdateSettingsPayload } from '@gece-yarisi/shared';
import { errorText } from '../../i18n/errors';
import { api } from '../../net/api';
import type { AppRoomView } from '../../store/room';
import { colors, fonts, radius, space, type } from '../../theme/tokens';
import { IconButton } from '../ui/IconButton';
import { Segmented } from '../ui/Segmented';
import { Stepper } from '../ui/Stepper';
import { ToggleRow } from '../ui/ToggleRow';

const fmtSec = (s: number) =>
  s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} sn`;

/**
 * Oda ayarları paneli (sağdan açılır). Kurucu değiştirir — her değişiklik anında sunucuya
 * gider ve güncel görünüm herkese yansır; diğer oyuncular aynı paneli salt okunur görür.
 */
export function SettingsSheet({
  view,
  visible,
  onClose,
}: {
  view: AppRoomView;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const s = view.settings;
  const vv = s.vv;
  const spy = s.spy;
  const isSpy = s.gameMode === 'SPY';
  const readOnly = view.hostId !== view.me || view.status !== 'LOBBY';
  const active = view.players.filter((p) => !p.left);
  const rolePlayers = active.filter((p) => p.id !== s.moderatorId).length;
  // Başlangıçta vampirler köylülerden az olmalı (sunucu da doğrular).
  const maxVampires = Math.max(1, Math.min(8, Math.ceil(rolePlayers / 2) - 1));

  async function update(patch: UpdateSettingsPayload) {
    setError(null);
    const res = await api.updateSettings(patch);
    if (!res.ok) setError(errorText(res.error));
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
        <Pressable style={styles.dismiss} onPress={onClose} accessibilityLabel={t('common.back')} />
        <SafeAreaView style={styles.panel} edges={['right', 'top', 'bottom']}>
          <View style={styles.header}>
            <IconButton icon="back" label={t('common.back')} onPress={onClose} />
            <Text style={styles.title} accessibilityRole="header">
              {t('settings.title')}
            </Text>
          </View>
          {readOnly && <Text style={styles.note}>{t('settings.readOnly')}</Text>}
          {error && <Text style={styles.error}>{error}</Text>}

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <Section title={t('settings.gameMode')}>
              <Segmented
                disabled={readOnly}
                value={s.gameMode}
                onChange={(gameMode) => update({ gameMode })}
                options={[
                  { value: 'VAMPIRE_VILLAGE', label: t('chips.VAMPIRE_VILLAGE') },
                  { value: 'SPY', label: t('chips.SPY') },
                ]}
              />
            </Section>

            <Section title={t('settings.environment')}>
              <Segmented
                disabled={readOnly}
                value={s.environment}
                onChange={(environment) => update({ environment })}
                options={[
                  { value: 'LOCAL', label: t('create.local') },
                  { value: 'ONLINE', label: t('create.online') },
                ]}
              />
            </Section>

            {isSpy ? (
              <>
                <Section title={t('settings.moderator')}>
                  <Text style={styles.hint}>{t('settings.spyNoModerator')}</Text>
                </Section>

                <Section title={t('settings.spyCount')} hint={t('settings.spyCountHint')}>
                  <Segmented
                    disabled={readOnly}
                    value={String(spy.spyCount)}
                    onChange={(v) => update({ spy: { spyCount: v === '2' ? 2 : 1 } })}
                    options={[
                      { value: '1', label: '1' },
                      { value: '2', label: '2' },
                    ]}
                  />
                </Section>

                <Section title={t('settings.timers')}>
                  <Stepper
                    label={t('settings.questioningSec')}
                    value={spy.timers.questioningSec}
                    display={fmtSec(spy.timers.questioningSec)}
                    min={180}
                    max={900}
                    step={60}
                    disabled={readOnly}
                    onChange={(questioningSec) => update({ spy: { timers: { questioningSec } } })}
                  />
                  <Stepper
                    label={t('settings.votingSec')}
                    value={spy.timers.votingSec}
                    display={fmtSec(spy.timers.votingSec)}
                    min={10}
                    max={120}
                    step={5}
                    disabled={readOnly}
                    onChange={(votingSec) => update({ spy: { timers: { votingSec } } })}
                  />
                </Section>
              </>
            ) : (
              <>
                <Section title={t('settings.moderator')} hint={t('settings.moderatorHint')}>
                  <Segmented
                    disabled={readOnly}
                    value={s.moderatorId ?? 'SYSTEM'}
                    onChange={(id) => update({ moderatorId: id === 'SYSTEM' ? null : id })}
                    options={[
                      { value: 'SYSTEM', label: t('settings.system') },
                      ...active.map((p) => ({ value: p.id, label: p.nickname })),
                    ]}
                  />
                </Section>

                <Section title={t('settings.vampires')}>
                  <Stepper
                    label={
                      s.vampireCountAuto
                        ? `${t('settings.vampires')} (${t('settings.auto')})`
                        : t('settings.vampires')
                    }
                    value={vv.vampireCount}
                    min={1}
                    max={Math.max(maxVampires, vv.vampireCount)}
                    disabled={readOnly}
                    onChange={(vampireCount) => update({ vv: { vampireCount } })}
                  />
                  <ToggleRow
                    label={t('settings.auto')}
                    value={s.vampireCountAuto}
                    disabled={readOnly}
                    onChange={(auto) =>
                      update({ vv: { vampireCount: auto ? null : vv.vampireCount } })
                    }
                  />
                </Section>

                <Section title={t('settings.specialRoles')}>
                  {(['doctor', 'seer', 'hunter'] as const).map((r) => (
                    <ToggleRow
                      key={r}
                      label={t(`game.roles.${r}`)}
                      hint={t(`game.roleDesc.${r}`)}
                      value={vv.roles[r]}
                      disabled={readOnly}
                      onChange={(on) => update({ vv: { roles: { [r]: on } } })}
                    />
                  ))}
                </Section>

                <Section title={t('settings.timers')}>
                  <Stepper
                    label={t('settings.nightSec')}
                    value={vv.timers.nightSec}
                    display={fmtSec(vv.timers.nightSec)}
                    min={10}
                    max={120}
                    step={5}
                    disabled={readOnly}
                    onChange={(nightSec) => update({ vv: { timers: { nightSec } } })}
                  />
                  <Stepper
                    label={t('settings.discussionSec')}
                    value={vv.timers.discussionSec}
                    display={fmtSec(vv.timers.discussionSec)}
                    min={30}
                    max={600}
                    step={15}
                    disabled={readOnly}
                    onChange={(discussionSec) => update({ vv: { timers: { discussionSec } } })}
                  />
                  <Stepper
                    label={t('settings.votingSec')}
                    value={vv.timers.votingSec}
                    display={fmtSec(vv.timers.votingSec)}
                    min={10}
                    max={120}
                    step={5}
                    disabled={readOnly}
                    onChange={(votingSec) => update({ vv: { timers: { votingSec } } })}
                  />
                </Section>

                <Section title={t('settings.rules')}>
                  <Text style={styles.subLabel}>{t('settings.tieRule')}</Text>
                  <Segmented
                    disabled={readOnly}
                    value={vv.tieRule}
                    onChange={(tieRule) => update({ vv: { tieRule } })}
                    options={[
                      { value: 'NO_ELIMINATION', label: t('settings.tieNone') },
                      { value: 'REVOTE_TIED', label: t('settings.tieRevote') },
                    ]}
                  />
                  <ToggleRow
                    label={t('settings.revealRoleOnDeath')}
                    value={vv.revealRoleOnDeath}
                    disabled={readOnly}
                    onChange={(revealRoleOnDeath) => update({ vv: { revealRoleOnDeath } })}
                  />
                  <ToggleRow
                    label={t('settings.openBallots')}
                    value={vv.openBallots}
                    disabled={readOnly}
                    onChange={(openBallots) => update({ vv: { openBallots } })}
                  />
                  <ToggleRow
                    label={t('settings.decoyNightTask')}
                    hint={t('settings.decoyHint')}
                    value={vv.decoyNightTask}
                    disabled={readOnly}
                    onChange={(decoyNightTask) => update({ vv: { decoyNightTask } })}
                  />
                </Section>
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function Section(props: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{props.title}</Text>
      {props.hint && <Text style={styles.hint}>{props.hint}</Text>}
      <View style={styles.sectionBody}>{props.children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(5,6,12,0.6)' },
  dismiss: { flex: 1 },
  panel: {
    width: '58%',
    backgroundColor: colors.bg.surface,
    borderLeftWidth: 1,
    borderColor: colors.border.subtle,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { fontFamily: fonts.displaySemi, fontSize: type.lg, color: colors.text.primary },
  note: {
    marginTop: space.sm,
    fontFamily: fonts.body,
    fontSize: type.xs,
    color: colors.text.secondary,
  },
  error: {
    marginTop: space.sm,
    fontFamily: fonts.bodyMedium,
    fontSize: type.sm,
    color: colors.danger,
  },
  body: { paddingVertical: space.lg, gap: space.xl },
  section: { gap: space.xs },
  sectionTitle: {
    fontFamily: fonts.bodySemi,
    fontSize: type.xs,
    letterSpacing: 1.5,
    color: colors.text.secondary,
    textTransform: 'uppercase',
  },
  hint: { fontFamily: fonts.body, fontSize: type.xs, color: colors.text.muted },
  sectionBody: {
    marginTop: space.xs,
    padding: space.md,
    gap: space.xs,
    borderRadius: radius.md,
    backgroundColor: 'rgba(10,11,20,0.45)',
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  subLabel: { fontFamily: fonts.bodyMedium, fontSize: type.sm, color: colors.text.primary },
});
