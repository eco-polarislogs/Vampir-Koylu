import { AppState } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { SOUNDS, type SoundBackend, type SoundName } from './sounds';

/**
 * Uygulama (Android): expo-audio. `mixWithOthers` şart — ses odağını istemez, böylece
 * sesli odadaki konuşmaları ya da arkada çalan müziği kesmez.
 */
export function createBackend(): SoundBackend {
  const players = new Map<SoundName, { p: AudioPlayer; gain: number }>();
  let level = 1;
  let looping: SoundName | null = null;

  void setAudioModeAsync({
    interruptionMode: 'mixWithOthers',
    playsInSilentMode: false,
    shouldPlayInBackground: false,
  }).catch(() => undefined);

  function get(name: SoundName) {
    let e = players.get(name);
    if (!e) {
      e = { p: createAudioPlayer(SOUNDS[name]), gain: 1 };
      players.set(name, e);
    }
    return e;
  }

  AppState.addEventListener('change', (s) => {
    if (!looping) return;
    const e = get(looping);
    if (s === 'active') e.p.play();
    else e.p.pause();
  });

  /** Ses hiçbir zaman oyunu çökertmesin. */
  const safe = (f: () => void) => {
    try {
      f();
    } catch (e) {
      console.warn('[ses]', e);
    }
  };

  return {
    play: (name, gain) =>
      safe(() => {
        const e = get(name);
        e.gain = gain;
        e.p.volume = gain * level;
        void e.p.seekTo(0).catch(() => undefined);
        e.p.play();
      }),
    loop: (name, gain) =>
      safe(() => {
        if (looping && looping !== name) get(looping).p.pause();
        looping = name;
        if (!name) return;
        const e = get(name);
        e.gain = gain;
        e.p.loop = true;
        e.p.volume = gain * level;
        if (!e.p.playing) e.p.play();
      }),
    setMaster: (v) =>
      safe(() => {
        level = v;
        for (const e of players.values()) e.p.volume = e.gain * v;
      }),
    stopAll: () =>
      safe(() => {
        looping = null;
        for (const e of players.values()) e.p.pause();
      }),
  };
}
