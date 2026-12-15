// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useAlerts, useReportCounts } from "./use-surveillance";

const db = vi.hoisted(() => ({
  rows: [] as {
    date: string;
    region: string;
    disease_slug: string;
    status: string;
    total: number;
  }[],
  alerts: Array.from({ length: 31 }, (_, i) => ({
    id: String(i),
    disease_slug: i === 30 ? "mpox" : "dengue",
  })),
  changed: () => {},
  status: (_value: string) => {},
  fail: false,
}));
vi.mock("@/lib/demo-mode", () => ({ isDemoMode: () => false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: () => {
      const channel = {
        on: (_event: string, _options: unknown, fn: () => void) => {
          db.changed = fn;
          return channel;
        },
        subscribe: (fn: (status: string) => void) => {
          db.status = fn;
        },
      };
      return channel;
    },
    from: () => {
      let selected = db.alerts;
      const query = {
        select: () => query,
        order: () => query,
        eq: (_key: string, value: string) => {
          selected = selected.filter((a) => a.disease_slug === value);
          return query;
        },
        limit: (n: number) => ({ data: selected.slice(0, n), error: null }),
        range: () => ({
          data: db.rows,
          count: db.rows.length,
          error: db.fail ? { message: "offline" } : null,
        }),
      };
      return query;
    },
  },
}));
function renderQuery<T>(hook: () => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(hook, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
afterEach(cleanup);
it("applies the selected filter before the latest 30 alert limit", async () => {
  const { result } = renderQuery(() => useAlerts("mpox"));
  await waitFor(() => expect(result.current.data.map((r) => r.id)).toEqual(["30"]));
});
it("recovers after a failed aggregate read and refreshes changes and reconnects", async () => {
  db.fail = true;
  const { result } = renderQuery(() => useReportCounts("all"));
  await waitFor(() => expect(result.current.error?.message).toBe("offline"));
  db.fail = false;
  const row = {
    date: "2026-12-01",
    region: "A",
    disease_slug: "example",
    status: "Pending",
    total: 501,
  };
  db.rows = [row];
  await act(async () => {
    await result.current.refetch();
  });
  await waitFor(() => expect(result.current.data[0]?.total).toBe(501));
  db.rows = [{ ...row, total: 502 }];
  act(() => db.changed());
  await waitFor(() => expect(result.current.data[0]?.total).toBe(502));
  db.rows = [];
  act(() => db.status("SUBSCRIBED"));
  await waitFor(() => expect(result.current.data).toEqual([]));
});
