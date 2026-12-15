// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { newIntake } from "./intake-schema";
import { saveDraft, readDraft, clearDraft } from "./intake-draft";
import { DAY_MS } from "./time";
it("scopes valid drafts to a user and expires them", () => {
  const form = newIntake("dengue"),
    id = crypto.randomUUID();
  saveDraft("one", id, form);
  expect(readDraft("two")).toBeNull();
  expect(readDraft("one")).toMatchObject({ id, form });
  vi.useFakeTimers();
  try {
    vi.setSystemTime(Date.now() + DAY_MS);
    expect(readDraft("one")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
  clearDraft("one");
  expect(readDraft("one")).toBeNull();
  sessionStorage.setItem("vectortrace_intake_v2:one", "{");
  expect(readDraft("one")).toBeNull();
  saveDraft("one", id, { ...form, syndrome: "unknown" });
  expect(readDraft("one")).toBeNull();
});
