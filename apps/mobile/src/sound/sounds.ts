/** Oyunun ses dosyaları (assets/sounds/gen.py ile üretilir — telifsiz, bize ait). */
export const SOUNDS = {
  night: require('../../assets/sounds/night.mp3') as number,
  nightloop: require('../../assets/sounds/nightloop.mp3') as number,
  dawn: require('../../assets/sounds/dawn.mp3') as number,
  death: require('../../assets/sounds/death.mp3') as number,
  saved: require('../../assets/sounds/saved.mp3') as number,
  vote: require('../../assets/sounds/vote.mp3') as number,
  heart: require('../../assets/sounds/heart.mp3') as number,
  lock: require('../../assets/sounds/lock.mp3') as number,
  banish: require('../../assets/sounds/banish.mp3') as number,
  shot: require('../../assets/sounds/shot.mp3') as number,
  card: require('../../assets/sounds/card.mp3') as number,
  pop: require('../../assets/sounds/pop.mp3') as number,
  tick: require('../../assets/sounds/tick.mp3') as number,
  win_village: require('../../assets/sounds/win_village.mp3') as number,
  win_vampire: require('../../assets/sounds/win_vampire.mp3') as number,
  win_jester: require('../../assets/sounds/win_jester.mp3') as number,
} as const;

export type SoundName = keyof typeof SOUNDS;

/** Çalma katmanı (web: Web Audio, uygulama: expo-audio) bunu uygular. */
export interface SoundBackend {
  /** Bir kez çalar. */
  play(name: SoundName, gain: number): void;
  /** Döngüdeki sesi değiştirir (null = durdur); geçiş yumuşaktır. */
  loop(name: SoundName | null, gain: number): void;
  /** Çalmakta olan HER ŞEYİN düzeyi (0–1): biri konuşurken kısılır. */
  setMaster(level: number): void;
  /** Çalan her şeyi keser (ses kapatıldı). */
  stopAll(): void;
}
