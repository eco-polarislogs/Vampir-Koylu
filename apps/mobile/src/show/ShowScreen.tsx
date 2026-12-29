import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import * as Linking from 'expo-linking';
import QRCode from 'react-native-qrcode-svg';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { BRAND, LIMITS } from '@gece-yarisi/shared';
import type { VV } from '@gece-yarisi/game-engine';
import { Atmosphere } from '../components/Atmosphere';
import { Avatar } from '../components/Avatar';
import { DaySky } from '../components/DaySky';
import { Bats, Confetti } from '../components/game/cinema';
import { nameOf, seatPlayers, useRemaining } from '../components/game/context';
import { CountdownRing } from '../components/game/CountdownRing';
import { Announcement } from '../components/game/DayScreen';
import { PhaseTransition } from '../components/game/effects';
import { sceneFor, THEMES } from '../components/game/GameScreen';
import { ShotResult } from '../components/game/HunterScreen';
import { Glyph } from '../components/game/PhaseHeader';
import { ReactionBubble } from '../components/game/Reactions';
import { VoteResult } from '../components/game/VotingScreen';
import { Button } from '../components/ui/Button';
import { Icon } from '../components/ui/Icon';
import { issueText } from '../i18n/errors';
import { api } from '../net/api';
import { playSound } from '../sound/engine';
import { useGameSounds } from '../sound/useGameSounds';
import type { AppRoomView } from '../store/room';
import { themeForPhase } from '../theme/phase';
import { colors, fonts, radius } from '../theme/tokens';

/** Ekran birimi: 960×540'lık tasarım her televizyona/projeksiyona orantılı büyür. */
function useUnit() {
  const { width, height } = useWindowDimensions();
  return Math.min(width / 960, height / 540);
}

/** Sergi ekranı: uzaktan okunan, kimsenin rolünü göstermeyen büyük görünüm. */
export function ShowScreen({ view }: { view: AppRoomView }) {
  const game = view.game;
  if (game?.mode === 'VAMPIRE_VILLAGE') return <ShowGame view={view} game={game} />;
  return <ShowLobby view={view} />;
}

function JoinCode({ code, size }: { code: string; size: number }) {
  const { t } = useTranslation();
  return (
    <View
      style={{ padding: size * 0.06, borderRadius: size * 0.08, backgroundColor: '#F2F0FA' }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('lobby.qrLabel')}
    >
      <QRCode
        value={Linking.createURL('/join', { queryParams: { code } })}
        size={size}
        color={colors.bg.base}
        backgroundColor="#F2F0FA"
      />
    </View>
  );
}

function ShowLobby({ view }: { view: AppRoomView }) {
  const { t } = useTranslation();
  const u = useUnit();
  const players = view.players.filter((p) => !p.left);
  const missing = LIMITS.minPlayers - players.length;
  const host = players.find((p) => p.isHost);
  const blocker = view.startIssues.find((i) => i.code !== 'TOO_FEW_PLAYERS');
  const remaining = useRemaining(view.show?.nextAt ?? null);
  const count = useRef(players.length);
  useEffect(() => {
    if (players.length > count.current) playSound('pop');
    count.current = players.length;
  }, [players.length]);
  const size = players.length > 12 ? 46 : players.length > 8 ? 56 : 68;

  return (
    <View style={styles.root}>
      <Atmosphere theme={themeForPhase('NIGHT')} moonLeft={0.88} />
      <View style={[styles.lobby, { padding: 32 * u, gap: 36 * u }]}>
        <View style={[styles.invite, { width: 330 * u, gap: 12 * u }]}>
          <Text style={[styles.brand, { fontSize: 40 * u, lineHeight: 48 * u }]}>{BRAND.name}</Text>
          <JoinCode code={view.code} size={210 * u} />
          <Text style={[styles.big, { fontSize: 22 * u }]}>{t('show.scan')}</Text>
          <Text style={[styles.dim, { fontSize: 14 * u }]}>
            {t('show.orCode', { host: BRAND.serverUrl.replace('https://', ''), code: view.code })}
          </Text>
        </View>

        <View style={[styles.people, { gap: 18 * u }]}>
          <Text style={[styles.pitch, { fontSize: 24 * u, lineHeight: 34 * u }]}>
            {t('show.pitch')}
          </Text>
          <View style={[styles.faces, { gap: 14 * u }]}>
            {players.map((p) => (
              <Animated.View
                key={p.id}
                entering={ZoomIn.duration(420)}
                style={{ width: (size + 18) * u, alignItems: 'center', gap: 4 * u }}
              >
                <Avatar
                  avatar={p.avatar}
                  nickname={p.nickname}
                  size={size * u}
                  dimmed={!p.connected}
                />
                {p.isHost && (
                  <View style={{ position: 'absolute', top: -14 * u }}>
                    <Icon name="crown" size={24 * u} color={colors.day.accent} />
                  </View>
                )}
                <Text style={[styles.name, { fontSize: 13 * u }]} numberOfLines={1}>
                  {p.nickname}
                </Text>
              </Animated.View>
            ))}
            {missing > 0 &&
              Array.from({ length: missing }, (_, i) => (
                <View
                  key={i}
                  style={[
                    styles.empty,
                    {
                      width: size * u,
                      height: size * u,
                      borderRadius: size * u,
                      borderWidth: 2 * u,
                    },
                  ]}
                />
              ))}
          </View>
          {host && (
            <Text style={[styles.founder, { fontSize: 17 * u }]}>
              {t('show.host', { name: host.nickname })}
            </Text>
          )}
          <View style={[styles.status, { gap: 20 * u }]}>
            <Text style={[styles.big, { fontSize: 26 * u, flexShrink: 1 }]}>
              {missing > 0 || remaining === null
                ? missing <= 0 && blocker
                  ? issueText(blocker)
                  : t('show.need', { count: Math.max(1, missing) })
                : t('show.starting', { sec: Math.ceil(remaining / 1000) })}
            </Text>
            {missing <= 0 && (
              <View style={{ width: 170 }}>
                <Button label={t('show.startNow')} onPress={() => void api.start()} />
              </View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

function ShowGame({ view, game }: { view: AppRoomView; game: VV.VVPlayerView }) {
  const { t } = useTranslation();
  const u = useUnit();
  useGameSounds(game);
  const { group, scene } = sceneFor(game, t);
  const phase = game.phase;
  const over = phase === 'GAME_OVER';
  const day = group === 'day';
  const players = seatPlayers(view, game);
  const alive = players.filter((p) => p.alive).length;
  const ink = day ? '#2B1608' : colors.text.primary;
  const soft = day ? '#7A3E00' : THEMES[group]!.glow;
  const nextAt = view.show?.nextAt ?? null;
  const cols = players.length <= 8 ? 4 : players.length <= 12 ? 5 : 6;
  const face = players.length <= 8 ? 84 : players.length <= 12 ? 66 : 54;
  const timers = view.settings.vv.timers;
  const total = {
    ROLE_REVEAL: timers.revealSec,
    NIGHT: timers.nightSec,
    DAY_ANNOUNCE: timers.announceSec,
    DAY_DISCUSSION: timers.discussionSec,
    VOTING: timers.votingSec,
    VOTE_RESULT: timers.voteResultSec,
    HUNTER_SHOT: timers.hunterSec,
    GAME_OVER: LIMITS.showEndMs / 1000,
  }[phase];

  const hint =
    phase === 'ROLE_REVEAL'
      ? t('show.hint.reveal', {
          ready: players.filter((p) => p.ready).length,
          total: players.length,
        })
      : phase === 'VOTING'
        ? t('show.hint.voting', { voted: game.vote?.votedCount ?? 0, total: alive })
        : t(`show.hint.${phase}`);

  let scenes: ReactNode = null;
  if (phase === 'DAY_ANNOUNCE') scenes = <Announcement view={view} game={game} />;
  if (phase === 'VOTE_RESULT') scenes = <VoteResult view={view} game={game} />;
  if (phase === 'HUNTER_SHOT' && game.hunter?.shot) scenes = <ShotResult view={view} game={game} />;

  return (
    <View style={styles.root}>
      {day ? (
        <DaySky />
      ) : (
        <Atmosphere
          theme={THEMES[group]!}
          showMoon={false}
          showStars={group === 'night'}
          showSkyline={group === 'night'}
        />
      )}
      {over && game.winner === 'VAMPIRES' && <Bats count={7} delay={2600} spread={5000} />}
      {over && game.winner !== 'VAMPIRES' && <Confetti delay={2200} />}
      <Animated.View
        key={group}
        entering={FadeIn.duration(600)}
        style={[styles.game, { padding: 28 * u, gap: 16 * u }]}
      >
        <View style={[styles.head, { gap: 16 * u }]}>
          <Glyph icon={scene.icon} color={soft} size={52 * u} />
          <View style={styles.flex}>
            <Text style={[styles.title, { fontSize: 38 * u, lineHeight: 46 * u, color: ink }]}>
              {over && game.winner
                ? t(`game.over.${game.winner}`)
                : phase === 'ROLE_REVEAL'
                  ? t('show.revealTitle')
                  : scene.title}
            </Text>
            <Text style={[styles.hint, { fontSize: 20 * u, color: soft }]}>{hint}</Text>
          </View>
          <View
            style={{
              width: 80 * u,
              height: 80 * u,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ transform: [{ scale: 1.45 * u }] }}>
              <CountdownRing
                endsAt={over ? nextAt : game.phaseEndsAt}
                totalMs={total * 1000}
                color={soft}
              />
            </View>
          </View>
        </View>

        <View style={[styles.body, { gap: 24 * u }]}>
          <View style={[styles.grid, { gap: 12 * u }]}>
            {players.map((p) => (
              <View
                key={p.id}
                style={[
                  styles.tile,
                  {
                    width: `${100 / cols - 2.4}%`,
                    paddingVertical: 9 * u,
                    borderRadius: 14 * u,
                    opacity: p.alive || over ? 1 : 0.5,
                  },
                  over && p.team === 'VAMPIRES' && styles.vampire,
                ]}
              >
                <Avatar avatar={p.avatar} nickname={p.nickname} size={face * u} dimmed={!p.alive} />
                <Text style={[styles.name, { fontSize: 15 * u }]} numberOfLines={1}>
                  {p.nickname}
                </Text>
                {(p.roleId || !p.alive) && (
                  <Text
                    style={[
                      styles.role,
                      { fontSize: 12.5 * u },
                      p.team === 'VAMPIRES' && { color: '#FF8A9B' },
                    ]}
                    numberOfLines={1}
                  >
                    {p.roleId ? t(`game.roles.${p.roleId}`) : t('game.day.ghost')}
                  </Text>
                )}
                <ReactionBubble id={p.id} />
              </View>
            ))}
          </View>

          <View
            style={[
              styles.side,
              { width: 190 * u, gap: 10 * u, padding: 14 * u, borderRadius: 18 * u },
            ]}
          >
            <Text style={[styles.sideTitle, { fontSize: 15 * u }]}>{t('show.nextGame')}</Text>
            <JoinCode code={view.code} size={130 * u} />
            <Text style={[styles.dim, { fontSize: 13 * u, textAlign: 'center' }]}>
              {over
                ? t('show.overHint')
                : game.lastNightVictim && phase === 'DAY_DISCUSSION'
                  ? t('game.day.killed', { name: nameOf(view, game.lastNightVictim) })
                  : t('show.aliveCount', { count: alive })}
            </Text>
          </View>
        </View>
        {scenes}
      </Animated.View>
      <View pointerEvents="none" style={styles.scene}>
        <PhaseTransition scene={scene} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg.base, overflow: 'hidden' },
  flex: { flex: 1 },
  lobby: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  invite: { alignItems: 'center' },
  brand: { fontFamily: fonts.display, color: colors.text.primary, letterSpacing: 2 },
  big: { fontFamily: fonts.bodySemi, color: colors.text.primary, textAlign: 'center' },
  dim: { fontFamily: fonts.bodyMedium, color: colors.text.secondary, textAlign: 'center' },
  people: { flex: 1 },
  founder: { fontFamily: fonts.bodySemi, color: colors.night.glow },
  pitch: { fontFamily: fonts.displaySemi, color: colors.night.glow },
  faces: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  empty: { borderStyle: 'dashed', borderColor: colors.border.strong },
  status: { flexDirection: 'row', alignItems: 'center' },
  name: { fontFamily: fonts.bodySemi, color: colors.text.primary, maxWidth: '100%' },
  role: { fontFamily: fonts.bodySemi, color: colors.day.glow },
  game: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { fontFamily: fonts.display },
  hint: { fontFamily: fonts.bodySemi },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center' },
  tile: {
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(16,18,36,0.84)',
  },
  vampire: { borderColor: '#FF6B81', backgroundColor: 'rgba(110,10,26,0.7)' },
  side: {
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(12,13,26,0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  sideTitle: { fontFamily: fonts.bodySemi, color: colors.text.primary, textAlign: 'center' },
  // Sahneler kenar boşluklarını kendileri hesaplar; ekranın tamamını kaplasın.
  scene: { ...StyleSheet.absoluteFill, borderRadius: radius.sm },
});
