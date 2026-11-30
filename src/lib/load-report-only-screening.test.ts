import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadReportOnlyScreening } from "./load-report-only-screening";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), research: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc },
}));
vi.mock("./pending-research", () => ({ loadPendingResearchReview: mocks.research }));

const report = {
  id: "synthetic-report",
  report_type: "tri_merge",
  report_date: "2025-01-01",
  created_at: "2025-01-01",
  extraction_status: "verified",
};
const field = {
  report_id: report.id,
  bureau: "transunion",
  field_key: "score",
  score_model: "FICO 8",
  value: 700,
  needs_review: false,
  status: "verified",
  confidence: "high",
};

function mockReads(secondFields: unknown[] = [field]) {
  const tables = new Map<string, unknown[][]>([
    ["credit_reports", [[report], [report]]],
    ["report_fields", [[field], secondFields]],
    ["lender_products", [[], []]],
    ["lender_rules", [[], []]],
  ]);
  mocks.from.mockImplementation((table: string) => {
    const data = tables.get(table)?.shift();
    if (!data) throw new Error("Unexpected database read");
    const result = Promise.resolve({ data, count: data.length, error: null });
    const query = {
      select: () => query,
      eq: () => query,
      then: result.then.bind(result),
    };
    return query;
  });
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.research.mockResolvedValue([]);
}

beforeEach(() => vi.resetAllMocks());

describe("report-only evidence recheck integration", () => {
  it("returns the verified profile when both independent reads agree", async () => {
    mockReads();
    const result = await loadReportOnlyScreening("synthetic-client");
    expect(result.creditProfile[0]?.scores).toEqual([{ model: "FICO 8", value: 700 }]);
    expect(mocks.from).toHaveBeenCalledTimes(8);
    expect(mocks.rpc).toHaveBeenCalledTimes(6);
  });

  it("does not return a recommendation after a verified credit field changes", async () => {
    mockReads([{ ...field, value: 710 }]);
    await expect(loadReportOnlyScreening("synthetic-client")).rejects.toThrow("evidence changed");
  });
});
