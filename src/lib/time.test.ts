import { describe, expect, it } from "vitest";
import { formatClock } from "./time";

describe("formatClock", () => {
  it("formats local HH:MM:SS with zero padding", () => {
    const d = new Date(2026, 9, 23, 5, 7, 9);
    expect(formatClock(d.toISOString())).toBe("05:07:09");
  });
});
