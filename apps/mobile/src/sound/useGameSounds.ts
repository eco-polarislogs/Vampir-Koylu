import { useEffect, useRef } from 'react';
import type { GameView } from '@gece-yarisi/game-engine';
import { serverNow } from '../store/connection';
import { SCENE_MS } from '../components/game/cinema';
import { playSound, setLoop } from './engine';

/** Oylamanın son saniyelerinde kalp atışı, tartışmanın sonunda hafif tik. */
const HEART_MS = 9_000;
const TICK_MS = 5_000;

/**
 * Oyun durumundan ses: yalnızca HERKESİN bildiği olaylar ses çıkarır (faz, ölüm, oylama).
 * Kişiye özel hamleler sessizdir — yan yana oyunda ses rol ele vermesin.
 */
export function useGameSounds(game: GameView) {
  const phase = game.phase;
  const latest = useRef(game);
  // Faz etkisi çalışırken güncel görünümü okusun (faz dışındaki değişiklikler sesi yeniden tetiklemesin).
  useEffect(() => {
    latest.current = game;
  });

  useEffect(() => {
    const g = latest.current;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));

    // Gece: hafif rüzgâr ve cırcır böceği. Gündüz ve oylamada döngü YOK — konuşma duyulsun.
    setLoop(phase === 'NIGHT' ? 'nightloop' : null, 0.55);

    if (phase === 'NIGHT') playSound('night', 0.9);
    if (phase === 'DAY_ANNOUNCE') {
      playSound('dawn', 0.7);
      const died = g.mode === 'VAMPIRE_VILLAGE' && g.lastNightVictim !== null;
      later(SCENE_MS.day - 100, () => playSound(died ? 'death' : 'saved'));
    }
    if (phase === 'VOTING' || phase === 'SPY_FINAL_VOTE') playSound('vote');
    if (phase === 'VOTE_RESULT') {
      const last = [...g.log].reverse().find((l) => l.type === 'VOTE_RESULT');
      const out = last && ('accused' in last ? last.accused : last.eliminated);
      playSound(out ? 'banish' : 'lock');
    }
    if (phase === 'GAME_OVER') {
      playSound(
        g.winner === 'VAMPIRES' || g.winner === 'SPY'
          ? 'win_vampire'
          : g.winner === 'JESTER'
            ? 'win_jester'
            : 'win_village',
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  // Avcının oku: faz aynı kalır, atış olunca çalar.
  const shot = game.mode === 'VAMPIRE_VILLAGE' ? (game.hunter?.shot ?? null) : null;
  useEffect(() => {
    if (shot) playSound('shot');
  }, [shot]);

  // Geri sayım gerilimi.
  const endsAt = game.phaseEndsAt;
  const paused = game.mode === 'VAMPIRE_VILLAGE' && game.pausedRemainingMs !== null;
  useEffect(() => {
    const voting = phase === 'VOTING' || phase === 'SPY_FINAL_VOTE';
    if (endsAt === null || paused || (!voting && phase !== 'DAY_DISCUSSION')) return;
    let timer: ReturnType<typeof setTimeout>;
    const beat = () => {
      const left = endsAt - serverNow();
      const from = voting ? HEART_MS : TICK_MS;
      if (left <= 150) return;
      if (left > from) {
        timer = setTimeout(beat, left - from);
        return;
      }
      if (voting) playSound('heart', 0.55 + 0.45 * (1 - left / from));
      else playSound('tick', 0.6);
      // Süre azaldıkça kalp hızlanır.
      timer = setTimeout(beat, voting ? 560 + 520 * (left / from) : 1_000);
    };
    beat();
    return () => clearTimeout(timer);
  }, [endsAt, paused, phase]);

  useEffect(() => () => setLoop(null), []);
}
