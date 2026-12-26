// Finds the name somebody probably meant.
/** How many letters have to be added, removed, changed or swapped to get from one name to the other. */
export function distance(a: string, b: string): number {
  a = a.toLowerCase(); b = b.toLowerCase();
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1); // two letters swapped
    }
    before = last; last = row;
  }
  return last[b.length];
}
/** " Did you mean 'x'?" for the closest name, or nothing. */
export function didYouMean(name: string, names: Iterable<string>): string {
  let best = '', score = Math.max(1, Math.floor(name.length / 3)) + 0.5;
  for (const n of names) { if (n === name || n.includes('$')) continue; const d = distance(name, n) + (n[0] === name[0] ? 0 : 0.25); if (d < score) { score = d; best = n; } }
  return best ? ` Did you mean '${best}'?` : '';
}
