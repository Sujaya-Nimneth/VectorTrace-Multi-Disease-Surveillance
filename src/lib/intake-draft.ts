import { z } from "zod";
import { intakeFields, intakeSchema, type IntakeForm } from "./intake-schema";
import { DAY_MS } from "./time";

const key = (owner: string) => "vectortrace_intake_v2:" + owner;
const draftSchema = z.object({
  version: z.literal(2),
  owner: z.string(),
  savedAt: z.number(),
  id: z.uuid(),
  // Incomplete numeric fields can be saved while editing. Validate them before submitting.
  form: intakeFields.extend({ lat: z.string(), lng: z.string(), age: z.string() }),
});
export function clearDraft(owner: string) {
  try {
    sessionStorage.removeItem(key(owner));
  } catch {
    /* Storage is optional. */
  }
}
export function saveDraft(owner: string, id: string, form: IntakeForm) {
  sessionStorage.setItem(
    key(owner),
    JSON.stringify({ version: 2, owner, id, form, savedAt: Date.now() }),
  );
}
export function readDraft(owner: string) {
  try {
    const data = draftSchema.parse(JSON.parse(sessionStorage.getItem(key(owner)) ?? "null"));
    if (data.owner !== owner || data.savedAt > Date.now() || Date.now() - data.savedAt >= DAY_MS)
      return null;
    const check = intakeSchema.safeParse({ ...data.form, lat: "1", lng: "1", age: "" });
    return check.success ? data : null;
  } catch {
    return null;
  }
}
