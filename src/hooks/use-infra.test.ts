import { expect, it } from "vitest";
import { isSlow, isStale } from "./use-infra";
import { MINUTE_MS } from "@/lib/time";
it("uses one inclusive SLO boundary", () => {
  expect(isSlow(220)).toBe(false);
  expect(isSlow(230)).toBe(true);
});
it("distinguishes stale, missing and recovered telemetry", () => {
  const now = Date.UTC(2026, 11, 15);
  expect(isStale("invalid")).toBe(true);
  expect(isStale(new Date(now - 16 * MINUTE_MS).toISOString(), undefined, now)).toBe(true);
  expect(isStale(new Date(now).toISOString(), undefined, now)).toBe(false);
});
