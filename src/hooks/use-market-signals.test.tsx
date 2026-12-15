// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor, cleanup } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { useMarketBars } from "./use-market-signals";
const { read } = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("@/lib/demo-mode", () => ({ isDemoMode: () => false }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      const query = {
        select: () => query,
        order: () => query,
        gte: () => query,
        limit: read,
        range: read,
      };
      return query;
    },
  },
}));
afterEach(cleanup);
it("never supplies demo bars for an empty live table", async () => {
  read.mockResolvedValue({ data: [], error: null, count: 0 });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result } = renderHook(() => useMarketBars(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.isPending).toBe(false));
  expect(result.current.data?.length).toBe(0);
});
