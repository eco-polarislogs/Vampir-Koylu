import { useEffect, useState } from 'react';
import { Alert, BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useTranslation } from 'react-i18next';
import { LIMITS } from '@gece-yarisi/shared';
import { Atmosphere } from '../../components/Atmosphere';
import { useRemaining } from '../../components/game/context';
import { GameScreen } from '../../components/game/GameScreen';
import { PlayerGrid } from '../../components/lobby/PlayerGrid';
import { RoomCodeCard } from '../../components/lobby/RoomCodeCard';
import { SettingsSheet } from '../../components/lobby/SettingsSheet';
import { Button } from '../../components/ui/Button';
import { Chip } from '../../components/ui/Chip';
import { IconButton } from '../../components/ui/IconButton';
import { errorText, issueText } from '../../i18n/errors';
import { api } from '../../net/api';
import { confirmLeave } from '../../net/leave';
import { ChatButton } from '../../chat/ChatButton';
import { ChatDock } from '../../chat/ChatPanel';
import { SoundButton } from '../../sound/SoundButton';
import { useConnection } from '../../store/connection';
import { useRoom, type AppRoomView } from '../../store/room';
import { themeForPhase } from '../../theme/phase';
import { colors, fonts, space, type } from '../../theme/tokens';

export default function RoomScreen() {
  const { t } = useTranslation();
  const view = useRoom((s) => s.view);
  const closedReason = useRoom((s) => s.closedReason);
  const status = useConnection((s) => s.status);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Odadayken ekran kararmasın: kararırsa uygulama arka plana düşer, bağlantı kopar ve
  // süre dolunca oyuncu oyundan ayrılmış sayılır (yan yana oyunda telefon masada bekler).
  useKeepAwake();

  // Odada değilsek (atıldık, ayrıldık, sunucu odayı unuttu) menüye dön.
  useEffect(() => {
    if (view) return;
    if (closedReason === 'KICKED') {
      Alert.alert(t('lobby.kicked'));
      useRoom.setState({ closedReason: null });
    }
    router.replace('/');
  }, [view, closedReason, t]);

  const inGame = view?.status === 'IN_GAME';

  // Android geri tuşu yanlışlıkla odadan atmasın: önce sor.
  // Web'de yanlışlıkla sekme kapatma/yenileme için tarayıcının kendi uyarısı.
  useEffect(() => {
    if (Platform.OS === 'web') {
      const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
      window.addEventListener('beforeunload', onUnload);
      return () => window.removeEventListener('beforeunload', onUnload);
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      confirmLeave(inGame);
      return true;
    });
    return () => sub.remove();
  });

  if (!view) return <View style={styles.root} />;
  if (view.show?.waiting) return <WaitingNext />;
  if (view.status === 'IN_GAME' && view.game) return <GameScreen view={view} game={view.game} />;

  return (
    <View style={styles.root}>
      <Atmosphere theme={themeForPhase('NIGHT')} showMoon={false} />
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'top', 'bottom']}>
        <View style={styles.left}>
          <View style={styles.header}>
            <IconButton icon="back" label={t('lobby.leave')} onPress={() => confirmLeave(false)} />
            <Text style={styles.title} accessibilityRole="header">
              {t('lobby.title')}
            </Text>
            <SoundButton />
            <ChatButton />
            <IconButton
              icon="sliders"
              label={t('lobby.settings')}
              onPress={() => setSettingsOpen(true)}
            />
          </View>
          <RoomCodeCard code={view.code} />
          <SettingsChips view={view} />
          <View style={styles.spacer} />
          {status !== 'online' && <Text style={styles.warn}>{t('lobby.reconnecting')}</Text>}
          {view.status === 'LOBBY' && <StartArea view={view} />}
        </View>

        <PlayerGrid view={view} />
        <ChatDock />
      </SafeAreaView>
      <SettingsSheet view={view} visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </View>
  );
}

function SettingsChips({ view }: { view: AppRoomView }) {
  const { t } = useTranslation();
  const s = view.settings;
  const rolePlayers = view.players.filter((p) => !p.left && p.id !== s.moderatorId).length;
  const vampires = s.vv.vampireCount;
  const specials = (['doctor', 'seer', 'hunter', 'jester'] as const).filter((r) => s.vv.roles[r]);
  return (
    <View style={styles.chips}>
      <Chip tone="night" label={t(`chips.${s.gameMode}`)} />
      <Chip tone="day" label={t(`chips.${s.environment}`)} />
      {s.gameMode !== 'SPY' && specials.length > 0 && (
        // İlk satıra sığsın diye 3 rolde ad yerine sayı (ayrıntı ayarlarda).
        <Chip
          tone="day"
          label={
            specials.length < 3
              ? specials.map((r) => t(`game.roles.${r}`)).join(' · ')
              : t('lobby.specialCount', { count: specials.length })
          }
        />
      )}
      {s.gameMode === 'SPY' ? (
        <Chip
          tone="spy"
          label={t('lobby.spySummary', {
            spies: s.spy.spyCount,
            agents: Math.max(0, rolePlayers - s.spy.spyCount),
          })}
        />
      ) : (
        <>
          <Chip
            tone="blood"
            label={t('lobby.roleSummary', {
              vampires,
              villagers: Math.max(0, rolePlayers - vampires - specials.length),
            })}
          />
        </>
      )}
    </View>
  );
}

/** Sergi: oyun sürerken katılan, sıradaki oyunu bekler. */
function WaitingNext() {
  const { t } = useTranslation();
  return (
    <View style={styles.root}>
      <Atmosphere theme={themeForPhase('NIGHT')} moonLeft={0.5} />
      <SafeAreaView style={styles.waitingNext}>
        <Text style={styles.waitingTitle}>{t('show.waitingTitle')}</Text>
        <Text style={styles.waitingBody}>{t('show.waitingBody')}</Text>
        <Button label={t('lobby.leave')} variant="secondary" onPress={() => void api.leaveRoom()} />
      </SafeAreaView>
    </View>
  );
}

/** Sergi: oyun kendiliğinden başlar; kurucu beklemeden de başlatabilir. */
function ShowStart({ view }: { view: AppRoomView }) {
  const { t } = useTranslation();
  const remaining = useRemaining(view.show?.nextAt ?? null);
  const missing = LIMITS.minPlayers - view.players.filter((p) => !p.left).length;
  const amHost = view.hostId === view.me;
  const blocker = view.startIssues.find((i) => i.code !== 'TOO_FEW_PLAYERS');
  const sec = remaining === null ? null : Math.ceil(remaining / 1000);
  const status =
    missing > 0
      ? t('show.need', { count: missing })
      : sec !== null
        ? t('show.starting', { sec })
        : blocker
          ? issueText(blocker)
          : t('show.need', { count: 1 });
  // Kurucu: yeterli kişi olunca geri sayım düğmenin üstünde (alçak ekrana sığsın).
  if (amHost && sec !== null && missing <= 0) {
    return <Button label={`${t('show.startNow')} · ${sec}`} onPress={() => void api.start()} />;
  }
  return (
    <View>
      {amHost && <Text style={styles.founder}>{t('show.youHost')}</Text>}
      <Text style={styles.waitingHost}>{status}</Text>
    </View>
  );
}

function StartArea({ view }: { view: AppRoomView }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (view.show) return <ShowStart view={view} />;
  if (view.hostId !== view.me) {
    return <Text style={styles.waitingHost}>{t('lobby.waitingHost')}</Text>;
  }
  const blocker = view.startIssues[0];
  return (
    <View style={styles.startArea}>
      {(error || blocker) && (
        <Text style={styles.blocker} accessibilityLiveRegion="polite">
          {error ?? issueText(blocker!)}
        </Text>
      )}
      <Button
        label={t('lobby.start')}
        disabled={!!blocker || busy}
        onPress={async () => {
          setBusy(true);
          setError(null);
          const res = await api.start();
          setBusy(false);
          if (!res.ok) setError(errorText(res.error));
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  waitingNext: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md },
  waitingTitle: { fontFamily: fonts.display, fontSize: type.xl, color: colors.text.primary },
  waitingBody: {
    fontFamily: fonts.body,
    fontSize: type.md,
    lineHeight: 24,
    color: colors.text.primary,
    textAlign: 'center',
    maxWidth: 460,
  },
  root: { flex: 1, backgroundColor: colors.bg.base },
  safe: {
    flex: 1,
    flexDirection: 'row',
    gap: space.xl,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  left: { width: 300, gap: space.sm + 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: {
    flex: 1,
    fontFamily: fonts.displaySemi,
    fontSize: type.lg + 2,
    color: colors.text.primary,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs + 2 },
  spacer: { flex: 1 },
  warn: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.day.accent },
  startArea: { gap: space.sm },
  founder: {
    fontFamily: fonts.bodySemi,
    fontSize: type.sm,
    color: colors.night.glow,
    textAlign: 'center',
  },
  blocker: { fontFamily: fonts.bodyMedium, fontSize: type.xs, color: colors.text.secondary },
  waitingHost: {
    fontFamily: fonts.bodyMedium,
    fontSize: type.sm,
    color: colors.text.secondary,
    textAlign: 'center',
    paddingVertical: space.md,
  },
});
