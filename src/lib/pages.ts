import { DAY_MS } from "./time";
export function sinceDays(days: number) {
  return new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10);
}
type Page<T> = { data: T[] | null; error: { message: string } | null; count: number | null };

/** Use an exact count to detect server caps and concurrent changes. Never publish a partial page set. */
export async function readPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<Page<T>>,
  key: (row: T) => string,
): Promise<T[]> {
  const rows: T[] = [];
  const seen = new Set<string>();
  let expected: number | undefined;
  do {
    const { data, error, count } = await fetchPage(rows.length, rows.length + 499);
    if (error) throw new Error(error.message);
    if (
      !data ||
      count === null ||
      (expected !== undefined && expected !== count) ||
      (!data.length && rows.length < count)
    )
      throw new Error("Incomplete report. Refresh to retry.");
    expected = count;
    for (const row of data) {
      const id = key(row);
      if (seen.has(id)) throw new Error("Records changed while loading. Refresh to retry.");
      seen.add(id);
      rows.push(row);
    }
  } while (rows.length < expected);
  if (rows.length !== expected) throw new Error("Report size changed. Refresh to retry.");
  return rows;
}
