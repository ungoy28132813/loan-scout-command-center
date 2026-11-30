// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReportOnlyScreeningPanel } from "./ReportOnlyScreeningPanel";

const load = vi.hoisted(() => vi.fn());
vi.mock("@/lib/load-report-only-screening", () => ({ loadReportOnlyScreening: load }));

afterEach(() => {
  cleanup();
  load.mockReset();
});

it("automatically screens on opening and hides an earlier result when refresh fails", async () => {
  load.mockResolvedValueOnce({
    reportDate: "2026-11-29",
    warnings: [],
    rows: [],
    individualScenario: [],
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReportOnlyScreeningPanel clientId="synthetic-client" />
    </QueryClientProvider>,
  );
  expect(await screen.findByText(/Report date: 2026-11-29/)).toBeTruthy();
  expect(load).toHaveBeenCalledWith("synthetic-client");
  load.mockRejectedValueOnce(new Error("Evidence changed"));
  screen.getByRole("button", { name: "Refresh screening" }).click();
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Evidence changed"));
  expect(screen.queryByText(/Report date: 2026-11-29/)).toBeNull();
  client.clear();
});

it("shows only the evidence shortlist by default and filters all four product families", async () => {
  const row = (id: string, product_type: string, supported: boolean) => ({
    product: {
      id,
      product_type,
      name: id,
      lenders: { name: "Synthetic lender" },
      fundingEvidence: { kind: "credit_limit", catalogBounds: null },
    },
    compatibility: {
      group: supported ? 0 : 2,
      met: supported ? ["Credit score"] : [],
      partial: [],
      unknown: [],
      unmet: [],
      notDocumented: supported ? [] : ["Credit score"],
    },
    conditions: [],
    passes: supported ? 1 : 0,
    failures: 0,
    unknowns: 0,
    pending: 0,
    storedResearchCount: id === "Synthetic unsupported card" ? 1 : 0,
  });
  const rows = [
    row("Synthetic supported card", "credit_card", true),
    row("Synthetic unsupported card", "credit_card", false),
    row("Synthetic unsupported loan", "personal_loan", false),
  ];
  load.mockResolvedValue({
    reportDate: "2026-11-29",
    warnings: [],
    rows,
    individualScenario: rows,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReportOnlyScreeningPanel clientId="synthetic-client" />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Credit evidence rank 1")).toBeTruthy();
  expect(screen.queryByText(/Synthetic unsupported card/)).toBeNull();
  expect(screen.getByText("Approval odds")).toBeTruthy();
  expect(screen.getByText("Estimated credit limit")).toBeTruthy();
  expect(screen.getAllByText("Not available")).toHaveLength(2);
  expect(
    (screen.getByRole("button", { name: "Highest historical approval estimate" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  screen.getByRole("button", { name: "Browse unranked products with saved research (1)" }).click();
  await waitFor(() => expect(screen.getByText(/Synthetic unsupported card/)).toBeTruthy());
  expect(screen.queryByText(/Synthetic unsupported loan/)).toBeNull();
  screen.getByRole("button", { name: "Show unranked products (2)" }).click();
  await waitFor(() => expect(screen.getByText(/Synthetic unsupported card/)).toBeTruthy());
  screen.getByRole("button", { name: "Personal loans" }).click();
  await waitFor(() => expect(screen.queryByText(/Synthetic supported card/)).toBeNull());
  expect(screen.getByText(/Synthetic unsupported loan/)).toBeTruthy();
  expect(screen.getByText("Not ranked")).toBeTruthy();
  client.clear();
});
