// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";
import { Route } from "@/routes/intake";
import { readDraft } from "@/lib/intake-draft";
const { insert, single, navigate } = vi.hoisted(() => ({
  insert: vi.fn(),
  single: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navigate,
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: { id: "operator" } }) }));
vi.mock("@/hooks/use-roles", () => ({ useRoles: () => ({ isClinician: true }) }));
vi.mock("@/hooks/use-disease-filter", () => ({ useDiseaseFilter: () => ({ disease: "cholera" }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ insert, select: () => ({ eq: () => ({ single }) }) }) },
}));
function mount() {
  const Intake = Route.options.component as ComponentType;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Intake />
    </QueryClientProvider>,
  );
}
function next() {
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.clearAllMocks();
});
it("keeps invalid numeric input on the first step", async () => {
  mount();
  fireEvent.change(screen.getByLabelText(/Latitude/), { target: { value: " " } });
  next();
  await screen.findByText(/Latitude must be between/);
  expect(insert).not.toHaveBeenCalled();
});
it("reuses the saved identifier after a lost response and verifies the existing row", async () => {
  mount();
  next();
  next();
  next();
  insert
    .mockRejectedValueOnce(new Error("Lost response"))
    .mockResolvedValueOnce({ error: { code: "23505" } });
  const send = screen.getByRole("button", { name: "Submit notification" });
  fireEvent.click(send);
  fireEvent.click(send);
  await screen.findByText("Lost response");
  expect(insert).toHaveBeenCalledTimes(1);
  const payload = insert.mock.calls[0][0];
  expect(payload).toMatchObject({ disease_slug: "cholera", symptoms: [], onset_date: null });
  expect(readDraft("operator")?.id).toBe(payload.case_id.slice(4));
  single.mockResolvedValueOnce({ data: payload });
  cleanup();
  mount();
  next();
  next();
  next();
  fireEvent.click(screen.getByRole("button", { name: "Submit notification" }));
  await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
  expect(insert.mock.calls[1][0]).toEqual(payload);
  expect(readDraft("operator")).toBeNull();
});
