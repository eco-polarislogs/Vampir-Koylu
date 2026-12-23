import { create } from 'zustand';
import { loadItem, removeItem, saveItem } from '../net/storage';

/** Kurallar değişirse sürümü artır: herkese yeniden onaylatılır. */
const KEY = 'gy.rules';
const VERSION = '1';

export const useRules = create<{ accepted: boolean }>(() => ({ accepted: false }));

export async function loadRules() {
  if ((await loadItem(KEY)) === VERSION) useRules.setState({ accepted: true });
}

export function acceptRules() {
  useRules.setState({ accepted: true });
  void saveItem(KEY, VERSION);
}

export async function resetRules() {
  await removeItem(KEY);
  useRules.setState({ accepted: false });
}
