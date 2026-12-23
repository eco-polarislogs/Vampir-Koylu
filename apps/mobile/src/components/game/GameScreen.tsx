import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as ScreenCapture from 'expo-screen-capture';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { GameView } from '@gece-yarisi/game-engine';
import type { AppRoomView } from '../../store/room';
import type { PhaseTheme } from '../../theme/phase';
import { colors } from '../../theme/tokens';
import { Atmosphere } from '../Atmosphere';
import { DaySky } from '../DaySky';
import { DayScreen } from './DayScreen';
import type { SceneKind } from './cinema';
import { PhaseTransition, type TransitionScene } from './effects';
import { GameOverScreen } from './GameOverScreen';
import { HunterScreen } from './HunterScreen';
import { NightScreen } from './NightScreen';
import { ReactionTray } from './Reactions';
import { RevealScreen } from './RevealScreen';
import { VotingScreen } from './VotingScreen';
import { SpyGameOverScreen } from '../spy/SpyGameOverScreen';
import { SpyQuestioningScreen } from '../spy/SpyQuestioningScreen';
import { SpyRevealScreen } from '../spy/SpyRevealScreen';
import { SpyVoteScreen } from '../spy/SpyVoteScreen';
import { ChatDock } from '../../chat/ChatPanel';
import { useChatFlow } from '../../chat/useChatFlow';
import { useGameSounds } from '../../sound/useGameSounds';

export const THEMES: Record<string, PhaseTheme> = {
  night: { gradient: ['#10164a', '#05060E'], accent: colors.night.accent, glow: colors.night.glow },
  day: { gradient: ['#2a1e0c', colors.bg.base], accent: colors.day.accent, glow: colors.day.glow },
  vote: { gradient: ['#3a0812', colors.bg.base], accent: colors.blood.base, glow: '#FF6B81' },
  overVillage: {
    gradient: ['#3a2a0e', colors.bg.base],
    accent: colors.day.accent,
    glow: colors.day.glow,
  },
  overVampires: { gradient: ['#3a0812', '#05060E'], accent: colors.blood.base, glow: '#FF6B81' },
  overJester: { gradient: ['#4A0F4E', '#0B0618'], accent: '#F25CC3', glow: '#FFB3E6' },
  hunter: { gradient: ['#0E3B2C', colors.bg.base], accent: '#FB923C', glow: '#FDC08F' },
  spy: {
    gradient: [colors.spy.bg, colors.bg.base],
    accent: colors.spy.accent,
    glow: colors.spy.glow,
  },
  overSpy: {
    gradient: [colors.spy.deep, '#031413'],
    accent: colors.spy.accent,
    glow: colors.spy.glow,
  },
};

/** Faza göre ekran + arka plan. Faz değişince telefon kısa titrer (yan yana mod: "gözler açılsın"). */
export function GameScreen({ view, game }: { view: AppRoomView; game: GameView }) {
  const { t } = useTranslation();
  // Oyun boyunca ekran görüntüsü/kaydı engellenir (Android FLAG_SECURE) — rol sızmasın.
  // Geliştirmede kapalı: telefonda adb ile ekran görüntüsü alarak test ediyoruz.
  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web') return; // web'de yok (çağrı hata fırlatır)
    void ScreenCapture.preventScreenCaptureAsync('game');
    return () => void ScreenCapture.allowScreenCaptureAsync('game');
  }, []);
  useGameSounds(game);
  const phase = game.phase;
  useChatFlow(phase);
  const prev = useRef(phase);
  useEffect(() => {
    if (prev.current !== phase) {
      prev.current = phase;
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [phase]);

  const { group, scene } = sceneFor(game, t);
  const night = group === 'night' || group === 'overVampires';

  return (
    <View style={styles.root}>
      {group === 'day' ? (
        // Gündüz: aydınlık gökyüzü, ayın yerinde güneş.
        <DaySky />
      ) : (
        <Atmosphere theme={THEMES[group]!} showMoon={false} showStars={night} showSkyline={night} />
      )}
      <SafeAreaView style={styles.safe} edges={['left', 'right', 'top', 'bottom']}>
        {/* Faz grubu değişince ekran yumuşakça belirir (gece → gündüz → oylama). */}
        <View style={styles.row}>
          <Animated.View key={group} entering={FadeIn.duration(600)} style={styles.fill}>
            {game.mode === 'SPY' ? (
              <>
                {phase === 'ROLE_REVEAL' && <SpyRevealScreen view={view} game={game} />}
                {phase === 'SPY_QUESTIONING' && <SpyQuestioningScreen view={view} game={game} />}
                {(phase === 'VOTING' || phase === 'SPY_FINAL_VOTE' || phase === 'VOTE_RESULT') && (
                  <SpyVoteScreen view={view} game={game} />
                )}
                {phase === 'GAME_OVER' && <SpyGameOverScreen view={view} game={game} />}
              </>
            ) : (
              <>
                {phase === 'ROLE_REVEAL' && <RevealScreen view={view} game={game} />}
                {phase === 'NIGHT' && <NightScreen view={view} game={game} />}
                {(phase === 'DAY_ANNOUNCE' || phase === 'DAY_DISCUSSION') && (
                  <DayScreen view={view} game={game} />
                )}
                {(phase === 'VOTING' || phase === 'VOTE_RESULT') && (
                  <VotingScreen view={view} game={game} />
                )}
                {phase === 'HUNTER_SHOT' && <HunterScreen view={view} game={game} />}
                {phase === 'GAME_OVER' && <GameOverScreen view={view} game={game} />}
              </>
            )}
          </Animated.View>
          <ChatDock />
        </View>
        <ReactionTray view={view} game={game} />
        <PhaseTransition scene={scene} />
      </SafeAreaView>
    </View>
  );
}

type T = TFunction;

/** Faz → sahne grubu (arka plan + geçiş sinematiği). Grup değişince sinematik oynar. */
export function sceneFor(game: GameView, t: T): { group: string; scene: TransitionScene } {
  const p = game.phase;
  let group: string;
  let title = '';
  if (game.mode === 'SPY') {
    group =
      p === 'ROLE_REVEAL' || p === 'SPY_QUESTIONING'
        ? 'spy'
        : p === 'GAME_OVER'
          ? game.winner === 'SPY'
            ? 'overSpy'
            : 'overVillage'
          : 'vote';
    title =
      group === 'spy'
        ? t('spy.questioning.title')
        : group === 'vote'
          ? t(p === 'SPY_FINAL_VOTE' ? 'spy.vote.finalTitle' : 'spy.vote.accuseTitle')
          : game.winner
            ? t(`spy.over.${game.winner}`)
            : '';
  } else {
    group =
      p === 'ROLE_REVEAL' || p === 'NIGHT'
        ? 'night'
        : p === 'DAY_ANNOUNCE' || p === 'DAY_DISCUSSION'
          ? 'day'
          : p === 'VOTING' || p === 'VOTE_RESULT'
            ? 'vote'
            : p === 'HUNTER_SHOT'
              ? 'hunter'
              : game.winner === 'VAMPIRES'
                ? 'overVampires'
                : game.winner === 'JESTER'
                  ? 'overJester'
                  : 'overVillage';
    title =
      group === 'night'
        ? t('game.night.title', { round: game.round })
        : group === 'day'
          ? t('game.day.title', { round: game.round })
          : group === 'vote'
            ? t('game.voting.title')
            : group === 'hunter'
              ? t('game.hunter.title')
              : game.winner
                ? t(`game.over.${game.winner}`)
                : '';
  }
  const icon =
    group === 'spy' || group === 'overSpy'
      ? 'spy'
      : group === 'night' || group === 'overVampires'
        ? 'moon'
        : group === 'vote'
          ? 'scales'
          : group === 'hunter'
            ? 'target'
            : 'sun';
  const cinematic = game.mode === 'VAMPIRE_VILLAGE';
  return {
    group,
    scene: {
      key: `${group}:${game.round}`,
      theme: THEMES[group]!,
      icon,
      title,
      round: game.round,
      kind: cinematic ? (group as SceneKind) : undefined,
      subtitle: cinematic
        ? t(`game.scene.${group === 'night' && game.round >= 3 ? 'nightRed' : group}`)
        : undefined,
    },
  };
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.base },
  safe: { flex: 1, paddingHorizontal: 24, paddingVertical: 12 },
  row: { flex: 1, flexDirection: 'row', gap: 16 },
  fill: { flex: 1, minWidth: 0 },
});
