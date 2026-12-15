import { expect, it } from "vitest";
import { readPages } from "./pages";
it.each([0, 500, 501, 2501])(
  "returns all %i rows despite caps and timestamp ties",
  async (count) => {
    const rows = Array.from({ length: count }, (_, i) => ({ id: String(i), date: "2026-01-01" }));
    const result = await readPages(
      (from, to) =>
        Promise.resolve({
          data: rows.slice(from, Math.min(from + 239, to + 1)),
          count,
          error: null,
        }),
      (r) => r.id,
    );
    expect(result).toEqual(rows);
  },
);
it("rejects overlapping and incomplete reads", async () => {
  for (const second of [["1"], []])
    await expect(
      readPages(
        (from) => Promise.resolve({ data: from ? second : ["1"], count: 2, error: null }),
        (r) => r,
      ),
    ).rejects.toThrow();
});
