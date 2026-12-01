import type { VV } from '@gece-yarisi/game-engine';
import i18n from '../../i18n';
import type { AppRoomView } from '../../store/room';
import { nameOf } from './context';

export interface HistoryLine {
  key: string;
  label: string;
  /** Gece satırları mor, gündüz satırları kehribar */
  kind: 'night' | 'day';
  text: string;
  detail?: string;
}

const roleName = (roleId?: string) => (roleId ? i18n.t(`game.roles.${roleId}`) : undefined);

/** Görünür oyun kaydını (sunucu zaten filtreledi) en yeni üstte okunur satırlara çevirir. */
export function historyLines(view: AppRoomView, log: VV.LogRecord[]): HistoryLine[] {
  const t = i18n.t.bind(i18n);
  const name = (id: string | null | undefined) => nameOf(view, id);
  const lines: HistoryLine[] = [];
  for (const l of log) {
    const night = { kind: 'night' as const, label: t('game.history.night', { round: l.round }) };
    const day = { kind: 'day' as const, label: t('game.history.day', { round: l.round }) };
    switch (l.type) {
      case 'NIGHT_KILL':
        lines.push({
          key: `${l.seq}`,
          ...night,
          text: t('game.history.killed', { name: name(l.victim) }),
          detail: roleName(l.roleId),
        });
        break;
      case 'NO_KILL':
        lines.push({ key: `${l.seq}`, ...night, text: t('game.history.noKill') });
        break;
      case 'PROTECTED':
        // Yalnızca moderatöre gelir.
        lines.push({
          key: `${l.seq}`,
          ...night,
          text: t('game.history.protected', { name: name(l.target) }),
        });
        break;
      case 'INSPECT':
        // Yalnızca gözcünün kendisine gelir.
        lines.push({
          key: `${l.seq}`,
          ...night,
          text: t(
            l.team === 'VAMPIRES' ? 'game.history.inspectVampire' : 'game.history.inspectClean',
            {
              name: name(l.target),
            },
          ),
        });
        break;
      case 'HUNTER_SHOT':
        lines.push({
          key: `${l.seq}`,
          ...day,
          text: l.victim
            ? t('game.history.hunterShot', { hunter: name(l.hunter), name: name(l.victim) })
            : t('game.history.hunterMissed', { hunter: name(l.hunter) }),
          detail: roleName(l.roleId),
        });
        break;
      case 'PLAYER_LEFT':
        lines.push({
          key: `${l.seq}`,
          ...day,
          text: t('game.history.left', { name: name(l.playerId) }),
          detail: roleName(l.roleId),
        });
        break;
      case 'VOTE_RESULT': {
        const counts = Object.entries(l.counts)
          .filter(([, c]) => c > 0)
          .sort((a, b) => b[1] - a[1])
          .map(([id, c]) => `${name(id)} ${c}`);
        if (l.skips) counts.push(t('game.history.skip', { count: l.skips }));
        const result =
          l.outcome === 'ELIMINATED'
            ? t('game.history.eliminated', { name: name(l.eliminated) })
            : t(
                `game.history.${l.outcome === 'TIE' ? 'tie' : l.outcome === 'REVOTE' ? 'revote' : 'skipped'}`,
              );
        lines.push({
          key: `${l.seq}`,
          ...day,
          text: t('game.history.vote', { counts: counts.join(' · ') || '—', result }),
          detail: roleName(l.roleId),
        });
        break;
      }
      default:
        break;
    }
  }
  return lines.reverse();
}
