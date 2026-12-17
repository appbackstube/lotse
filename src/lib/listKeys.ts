export function withOccurrenceKeys<Item>(items: readonly Item[], identity: (item: Item) => string) {
  const occurrences = new Map<string, number>();
  return items.map((item) => {
    const base = identity(item);
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    return { item, key: JSON.stringify([base, occurrence]) };
  });
}
