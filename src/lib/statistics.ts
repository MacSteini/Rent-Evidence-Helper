export function sortNumbers(values: number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

export function median(values: number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = sortNumbers(values);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}
