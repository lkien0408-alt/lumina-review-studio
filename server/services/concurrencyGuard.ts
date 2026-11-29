/**
 * Bounded FIFO Promise Semaphore so heavy CPU tasks (such as cloud FFmpeg video renders
 * across multiple concurrent users) queue orderly without spawning overlapping processes
 * that would saturate CPU or trigger OOM on constrained hosts.
 */
export class BoundedSemaphore {
  private active = 0;
  private readonly queue: Array<() => void> = [];

  constructor(private readonly maxConcurrent: number) {}

  get pendingCount(): number {
    return this.queue.length;
  }

  get activeCount(): number {
    return this.active;
  }

  async run<T>(fn: () => Promise<T>, onQueued?: (queuePosition: number) => void): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      const position = this.queue.length + 1;
      onQueued?.(position);
      await new Promise<void>((resolve) => {
        this.queue.push(resolve);
      });
    }
    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}
