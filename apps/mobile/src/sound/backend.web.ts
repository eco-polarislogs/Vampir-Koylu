import { Asset } from 'expo-asset';
import { SOUNDS, type SoundBackend, type SoundName } from './sounds';

/**
 * Tarayıcı: tek AudioContext. Tarayıcılar kullanıcı dokunmadan ses çalmaz; ilk dokunuşta
 * bağlam açılır ve dosyalar o zaman indirilir (sayfa açılışını yavaşlatmaz).
 */
export function createBackend(): SoundBackend {
  type Win = Window & { webkitAudioContext?: typeof AudioContext };
  const Ctx =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ?? (window as Win).webkitAudioContext);
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let level = 1;
  const buffers = new Map<SoundName, AudioBuffer>();
  const live = new Set<AudioBufferSourceNode>();
  let wantedLoop: { name: SoundName; gain: number } | null = null;
  let current: { name: SoundName; src: AudioBufferSourceNode; g: GainNode } | null = null;

  async function load(c: AudioContext, name: SoundName) {
    try {
      const res = await fetch(Asset.fromModule(SOUNDS[name]).uri);
      const data = await res.arrayBuffer();
      // Eski Safari söz (promise) döndürmez: geri çağırmalı biçim her yerde çalışır.
      buffers.set(name, await new Promise((ok, no) => void c.decodeAudioData(data, ok, no)));
      if (wantedLoop?.name === name) syncLoop();
    } catch {
      // Ses gelmezse oyun sessiz sürer.
    }
  }

  function unlock() {
    if (!Ctx) return;
    if (!ctx) {
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = level;
      master.connect(ctx.destination);
      for (const name of Object.keys(SOUNDS) as SoundName[]) void load(ctx, name);
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  }

  if (Ctx) {
    for (const ev of ['pointerdown', 'pointerup', 'keydown'] as const)
      document.addEventListener(ev, unlock, { passive: true, capture: true });
    // Sekme arka plana gidince sus; dönünce sürdür.
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => undefined);
    });
  }

  function start(name: SoundName, gain: number, loop: boolean) {
    const buf = buffers.get(name);
    if (!ctx || !master || !buf) return null;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buf;
    src.loop = loop;
    g.gain.value = loop ? 0 : gain;
    src.connect(g).connect(master);
    src.start();
    live.add(src);
    src.onended = () => live.delete(src);
    return { src, g };
  }

  function syncLoop() {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (current && current.name !== wantedLoop?.name) {
      current.g.gain.setTargetAtTime(0, now, 0.4);
      current.src.stop(now + 2);
      current = null;
    }
    if (wantedLoop && !current) {
      const s = start(wantedLoop.name, 0, true);
      if (s) current = { name: wantedLoop.name, ...s };
    }
    if (wantedLoop && current) current.g.gain.setTargetAtTime(wantedLoop.gain, now, 0.8);
  }

  return {
    play: (name, gain) => {
      if (ctx?.state === 'running') start(name, gain, false);
    },
    loop(name, gain) {
      wantedLoop = name ? { name, gain } : null;
      syncLoop();
    },
    setMaster(v) {
      level = v;
      if (ctx && master) master.gain.setTargetAtTime(v, ctx.currentTime, v < 0.5 ? 0.06 : 0.35);
    },
    stopAll() {
      wantedLoop = null;
      current = null;
      for (const s of live) {
        try {
          s.stop();
        } catch {
          // Zaten bitmiş.
        }
      }
      live.clear();
    },
  };
}
