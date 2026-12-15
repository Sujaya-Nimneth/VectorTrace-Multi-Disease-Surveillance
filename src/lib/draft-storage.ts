export const key = (owner: string) => "vectortrace_intake_v2:" + owner;
export function clearDraft(owner: string) {
  try {
    sessionStorage.removeItem(key(owner));
  } catch {
    /* Storage is optional. */
  }
}
