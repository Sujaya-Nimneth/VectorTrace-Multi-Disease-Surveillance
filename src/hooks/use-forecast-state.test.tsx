// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor, act, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { useAllDiseaseNowcasts } from "./use-market-signals";
import { REGIONS } from "@/lib/mock-data";
import { DAY_MS } from "@/lib/time";
const db = vi.hoisted(() => ({ read: vi.fn(), cases: vi.fn() }));
vi.mock("@/lib/demo-mode", () => ({ isDemoMode: () => false }));
vi.mock("./use-surveillance", () => ({
  useCases: () => ({ allCases: [], loading: false, error: null, refetch: db.cases }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () =>
          table === "disease_ticker_mappings" || table === "pharma_tickers"
            ? db.read(table)
            : query,
        order: () => query,
        gte: () => query,
        eq: () => query,
        range: () => db.read(table),
      };
      return query;
    },
  },
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("withholds incomplete and stale results, then retries all dependencies", async () => {
  let state = "failed";
  const day = (age: number) => new Date(Date.now() - age * DAY_MS).toISOString().slice(0, 10);
  db.read.mockImplementation((table: string) => {
    const fixture: Record<string, unknown[]> = {
      disease_ticker_mappings: [{ disease_slug: "dengue", ticker: "TEST", weight: 1 }],
      pharma_tickers: [{ ticker: "TEST", company_name: "Fixture", sector_role: "diagnostics" }],
      market_daily_bars: Array.from({ length: 30 }, (_, i) => ({
        ticker: "TEST",
        trade_date: day(i),
        close_price: 10,
        volume: 10,
        return_1d: 0,
        abnormal_return_1d: 0,
        car_7d: i === 0 ? 0.01 : 0.1,
        volume_zscore: 0,
      })),
      disease_nowcast_signals: REGIONS.slice(state === "partial" ? 1 : 0).map((r) => ({
        region: r.name,
        disease_slug: "dengue",
        signal_date: day(state === "stale" ? 5 : 0),
        climate_suitability_score: 0,
        wiki_attention_zscore: 0,
      })),
    };
    const data = fixture[table];
    return Promise.resolve({
      data,
      count: data.length,
      error:
        state === "failed" && table === "disease_nowcast_signals" ? { message: "offline" } : null,
    });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(() => useAllDiseaseNowcasts(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.error?.message).toBe("offline"));
  expect(result.current.data).toEqual([]);
  for (const next of ["partial", "stale", "complete"]) {
    state = next;
    act(() => result.current.refetch());
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
      expect(result.current.error).toBeNull();
      expect(result.current.data.length).toBe(next === "complete" ? 1 : 0);
    });
  }
  expect(db.cases).toHaveBeenCalledTimes(3);
  expect(db.read).toHaveBeenCalledTimes(16);
  expect(result.current.data[0].tickerSummaries[0].car7d).toBe(0.01);
});
