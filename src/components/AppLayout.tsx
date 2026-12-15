import { lazy, Suspense } from "react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { Spinner } from "@astryxdesign/core/Spinner";
const Workspace = lazy(() => import("./Workspace"));
const UNCHROMED_ROUTES = new Set(["/", "/login"]);

export function AppLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  if (UNCHROMED_ROUTES.has(pathname)) {
    return <Outlet />;
  }

  return (
    <Suspense fallback={<Spinner label="Loading workspace…" />}>
      <Workspace />
    </Suspense>
  );
}
