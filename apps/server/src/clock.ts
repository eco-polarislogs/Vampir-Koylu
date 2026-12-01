/** Zaman soyutlaması: sunucu gerçek saatle, testler elle ilerletilen saatle çalışır. */
export interface Clock {
  now(): number;
  /** `at` anında (ms, epoch) `fn`'i çalıştırır; dönen fonksiyon iptal eder. */
  schedule(at: number, fn: () => void): () => void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  schedule(at, fn) {
    const t = setTimeout(fn, Math.max(0, at - Date.now()));
    return () => clearTimeout(t);
  },
};

/** Testler için: zaman yalnızca `advance` ile ilerler, vadesi gelen işler sırayla çalışır. */
export class ManualClock implements Clock {
  private t: number;
  private seq = 0;
  private jobs: { at: number; seq: number; fn: () => void }[] = [];

  constructor(start = 1_000_000) {
    this.t = start;
  }

  now() {
    return this.t;
  }

  schedule(at: number, fn: () => void) {
    const job = { at, seq: this.seq++, fn };
    this.jobs.push(job);
    return () => {
      this.jobs = this.jobs.filter((j) => j !== job);
    };
  }

  /** Bekleyen en erken işin anı (yoksa null). */
  nextAt(): number | null {
    return this.jobs.length ? Math.min(...this.jobs.map((j) => j.at)) : null;
  }

  advance(ms: number) {
    const target = this.t + ms;
    for (;;) {
      const due = this.jobs
        .filter((j) => j.at <= target)
        .sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
      if (!due) break;
      this.jobs = this.jobs.filter((j) => j !== due);
      this.t = Math.max(this.t, due.at);
      due.fn();
    }
    this.t = target;
  }

  /** Bir sonraki işe kadar ilerler; iş yoksa false. */
  advanceToNext(): boolean {
    const at = this.nextAt();
    if (at === null) return false;
    this.advance(Math.max(0, at - this.t));
    return true;
  }
}
