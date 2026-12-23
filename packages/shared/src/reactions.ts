/**
 * Hazır tepkiler: mikrofonunu açmak istemeyen de tartışmaya katılsın diye. Serbest yazı bilerek
 * yok — hakaret/taciz denetimi gerektirmez, sahada hızlıca dokunulur. Metinler istemcide (tr.json).
 */
export const REACTIONS = [
  /** `target: true` → bir oyuncu seçilir ("Bence Ali!"). */
  { id: 'suspect', emoji: '👉', target: true },
  { id: 'trust', emoji: '🤝', target: true },
  { id: 'quiet', emoji: '🤫', target: true },
  { id: 'innocent', emoji: '😇', target: false },
  { id: 'agree', emoji: '👍', target: false },
  { id: 'disagree', emoji: '👎', target: false },
  { id: 'shock', emoji: '😱', target: false },
  { id: 'think', emoji: '🤔', target: false },
  { id: 'laugh', emoji: '😂', target: false },
  { id: 'vote', emoji: '⚖️', target: false },
  { id: 'wait', emoji: '✋', target: false },
  { id: 'rest', emoji: '🪦', target: false },
] as const;

export type ReactionId = (typeof REACTIONS)[number]['id'];

export const REACTION_IDS = REACTIONS.map((r) => r.id) as [ReactionId, ...ReactionId[]];

/** Aynı oyuncunun iki tepkisi arasında en az bu kadar geçmeli (sunucu da uygular). */
export const REACTION_COOLDOWN_MS = 1_500;

export const reactionById = (id: ReactionId) => REACTIONS.find((r) => r.id === id)!;
