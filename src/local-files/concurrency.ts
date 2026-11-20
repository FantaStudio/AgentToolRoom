export async function mapLimited<T, U>(
  items: readonly T[],
  concurrency: number,
  visit: (item: T) => Promise<U>,
): Promise<U[]> {
  const results = new Array<U>(items.length);
  const iterator = items.entries();

  async function work(): Promise<void> {
    const next = iterator.next();
    if (next.done) return;
    const [index, item] = next.value;
    results[index] = await visit(item);
    return work();
  }

  await Promise.all(
    Array.from({ length: Math.min(items.length, concurrency) }, work),
  );
  return results;
}
