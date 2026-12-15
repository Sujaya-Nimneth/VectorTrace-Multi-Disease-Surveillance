import { isDiseaseSlug } from "./diseases";

/** TanStack expects a pathname and decoded search values separately. */
export function internalLink(href: string, current?: string) {
  const url = new URL(href, "https://vectortrace.invalid");
  const search = Object.fromEntries(url.searchParams);
  if (
    !search.disease &&
    isDiseaseSlug(current) &&
    ["/map", "/dashboard", "/predictions", "/intake"].includes(url.pathname)
  )
    search.disease = current;
  return { to: url.pathname, search, hash: url.hash.slice(1) };
}
