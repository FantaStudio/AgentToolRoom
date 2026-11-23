export class MarketplaceRequestQueue {
  private readonly waiting: (() => void)[] = [];
  private active = 0;

  constructor(
    private readonly concurrency: number,
    private readonly capacity: number,
  ) {}

  start<T>(operation: () => Promise<T>): Promise<T> | null {
    if (this.active >= this.concurrency && this.waiting.length >= this.capacity)
      return null;
    return this.run(operation);
  }

  private async run<T>(operation: () => Promise<T>) {
    if (this.active >= this.concurrency)
      await new Promise<void>((resolve) => {
        this.waiting.push(resolve);
      });
    else this.active += 1;

    try {
      return await operation();
    } finally {
      const next = this.waiting.shift();
      if (next) next();
      else this.active -= 1;
    }
  }
}
