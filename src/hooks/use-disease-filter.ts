import { useNavigate, useRouterState } from "@tanstack/react-router";
import { isDiseaseSlug, type DiseaseSlug } from "@/lib/diseases";
export type DiseaseFilter = "all" | DiseaseSlug;
export function parseDisease(value: unknown): DiseaseSlug | undefined {
  return typeof value === "string" && isDiseaseSlug(value) ? value : undefined;
}
export function useDiseaseFilter() {
  const navigate = useNavigate();
  const disease = useRouterState({
    select: (s): DiseaseFilter =>
      parseDisease(s.location.search.disease) ??
      (s.location.pathname === "/predictions" ? "dengue" : "all"),
  });
  const path = useRouterState({ select: (s) => s.location.pathname });
  function setDisease(value: DiseaseFilter) {
    const disease = parseDisease(value);
    if (path === "/map")
      void navigate({ to: "/map", search: (prev) => ({ region: prev.region, disease }) });
    else if (path === "/predictions") void navigate({ to: "/predictions", search: { disease } });
    else void navigate({ to: "/dashboard", search: { disease } });
  }
  return { disease, setDisease };
}
