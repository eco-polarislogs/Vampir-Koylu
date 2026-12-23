import { create } from 'zustand';
import type { Environment } from '@gece-yarisi/shared';
import { loadItem, saveItem } from '../net/storage';
import { useRoom } from '../store/room';
import { useVoice } from '../voice/store';
import { createBackend } from './backend';
import type { SoundName } from './sounds';

/**
 * Ses efektleri. Kurallar:
 *  1. Kimsenin konuşmasını bastırma: online odada baştan kısık çalar, biri konuşurken
 *     neredeyse duyulmaz olur; tartışma sırasında döngü/müzik YOK.
 *  2. Rol sızdırma: kime özel bir şey olduysa (vampir seçti, gözcü baktı) ses ÇIKMAZ.
 *  3. Yan yana oyunda sahne sesleri yalnızca kurucunun telefonundan çıkar — on telefon aynı
 *     anda ulumasın. İsteyen kendi telefonunda düğmeyle açar.
 */

interface SoundPref {
  /** null = otomatik (3. kural); true/false = kullanıcı seçti */
  choice: boolean | null;
}
export const useSoundPref = create<SoundPref>(() => ({ choice: null }));

export async function loadSoundPref() {
  const v = await loadItem('gy.sound');
  if (v === 'on' || v === 'off') useSoundPref.setState({ choice: v === 'on' });
}

export function soundOn(choice: boolean | null, environment?: Environment, isHost = true) {
  if (choice !== null) return choice;
  return environment !== 'LOCAL' || isHost;
}

/** Bu telefonda ses şu an açık mı (düğme de bunu gösterir)? */
export function useSoundOn() {
  const choice = useSoundPref((s) => s.choice);
  const env = useRoom((s) => s.view?.settings.environment);
  const host = useRoom((s) => !s.view || s.view.hostId === s.view.me);
  return soundOn(choice, env, host);
}

const isOn = () => {
  const v = useRoom.getState().view;
  return soundOn(useSoundPref.getState().choice, v?.settings.environment, !v || v.hostId === v.me);
};

const ONLINE_LEVEL = 0.5;
const TALKING_LEVEL = 0.1;

const backend = createBackend();
let releaseTimer: ReturnType<typeof setTimeout> | undefined;
let wantedLoop: { name: SoundName; gain: number } | null = null;

const someoneTalking = () => {
  const s = useVoice.getState().speaking;
  return s.main.length > 0 || s.night.length > 0;
};

/** Konuşma başlayınca hemen kıs; cümle aralarında inip çıkmasın diye 1,2 sn sonra aç. */
function applyLevel() {
  clearTimeout(releaseTimer);
  const online = useRoom.getState().view?.settings.environment === 'ONLINE';
  if (!online) return backend.setMaster(1);
  if (someoneTalking()) return backend.setMaster(TALKING_LEVEL);
  releaseTimer = setTimeout(() => backend.setMaster(ONLINE_LEVEL), 1_200);
}

useVoice.subscribe((s, prev) => {
  if (s.speaking !== prev.speaking) applyLevel();
});
useRoom.subscribe((s, prev) => {
  if (s.view?.settings.environment !== prev.view?.settings.environment) {
    clearTimeout(releaseTimer);
    backend.setMaster(s.view?.settings.environment === 'ONLINE' ? ONLINE_LEVEL : 1);
  }
});

export function playSound(name: SoundName, gain = 1) {
  if (isOn()) backend.play(name, gain);
}

/** Arka plan döngüsü; ses kapalıysa hatırlanır ve açılınca başlar. */
export function setLoop(name: SoundName | null, gain = 1) {
  wantedLoop = name ? { name, gain } : null;
  backend.loop(isOn() ? name : null, gain);
}

export function toggleSound(currentlyOn: boolean) {
  const next = !currentlyOn;
  useSoundPref.setState({ choice: next });
  void saveItem('gy.sound', next ? 'on' : 'off');
  if (!next) backend.stopAll();
  else {
    playSound('pop');
    if (wantedLoop) backend.loop(wantedLoop.name, wantedLoop.gain);
  }
}
