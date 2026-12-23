/** Oyun alanının (domain) ortak sözlüğü — motor, sunucu ve mobil aynı tipleri kullanır. */

export type RoomCode = string;
export type PlayerId = string;

export type GameModeId = 'VAMPIRE_VILLAGE' | 'SPY';
export type Environment = 'LOCAL' | 'ONLINE';

/** JESTER: Soytarı tek başına bir taraftır (ne köy ne vampir). */
export type Team = 'VAMPIRES' | 'VILLAGE' | 'JESTER' | 'SPY' | 'AGENTS';

/** Genişletilebilir: yeni rol = buraya bir kimlik + game-engine/roles altında tanım. */
export type RoleId =
  'vampire' | 'villager' | 'doctor' | 'seer' | 'hunter' | 'jester' | 'spy' | 'agent';

export type Phase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'NIGHT'
  | 'DAY_ANNOUNCE'
  | 'DAY_DISCUSSION'
  | 'VOTING'
  | 'VOTE_RESULT'
  | 'HUNTER_SHOT'
  | 'SPY_QUESTIONING'
  | 'SPY_FINAL_VOTE'
  | 'GAME_OVER';

/** Motorun reddettiği hamleler. Sunucu bunları istemciye ack hatası olarak iletir. */
export type EngineError =
  | 'WRONG_PHASE'
  | 'NOT_A_PLAYER'
  | 'NOT_ALIVE'
  | 'NOT_MODERATOR'
  | 'INVALID_TARGET'
  | 'ALREADY_ACTED'
  | 'PROPOSAL_ACTIVE'
  | 'NO_PROPOSAL'
  | 'COOLDOWN'
  | 'NOT_ALLOWED'
  | 'GAME_OVER';
