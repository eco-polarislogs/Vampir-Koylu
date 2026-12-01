import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@gece-yarisi/shared';
import type { Rng } from '@gece-yarisi/game-engine';

export function generateRoomCode(rng: Rng, taken: (code: string) => boolean): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[rng.int(ROOM_CODE_ALPHABET.length)];
    }
    if (!taken(code)) return code;
  }
  // 31^6 ≈ 887M kod; buraya düşmek pratikte imkânsız.
  throw new Error('Oda kodu üretilemedi');
}
