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

function mockReads(secondFields: unknown[] = [field], products: unknown[] = []) {
  const tables = new Map<string, unknown[][]>([
    ["credit_reports", [[report], [report]]],
    ["report_fields", [[field], secondFields]],
    ["lender_products", [products, products]],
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
    expect(mocks.research).toHaveBeenCalledWith(true);
  });

  it("returns live product estimation status and stored lender destination without fabricated numbers", async () => {
    mockReads(
      [field],
      [
        {
          id: "synthetic-product",
          name: "Synthetic product",
          product_type: "personal_loan",
          amount_kind: "loan_cash",
          research_status: "verified",
          channel_scope: "synthetic-channel",
          application_url: "https://example.com/apply",
          application_url_verified_on: "2025-01-01",
        },
      ],
    );
    mocks.research.mockResolvedValue([
      {
        id: "synthetic-note",
        product_id: "synthetic-product",
        review_status: "kept_as_note",
        evidence_status: "primary_source_pending_owner",
        representable: false,
      },
    ]);
    const result = await loadReportOnlyScreening("synthetic-client");
    expect(result.rows[0]?.storedResearchCount).toBe(1);
    expect(result.rows[0]?.pending).toBe(0);
    expect(result.rows[0]?.compatibility.met).toEqual([]);
    expect(result.rows[0]?.estimation).toMatchObject({
      status: "scope_unavailable",
      approvalProbability: null,
      estimatedLoanAmount: null,
      estimatedCreditLimit: null,
    });
    expect(result.individualScenario[0]?.product.application_url).toBe("https://example.com/apply");
  });

  it("does not return a recommendation after a verified credit field changes", async () => {
    mockReads([{ ...field, value: 710 }]);
    await expect(loadReportOnlyScreening("synthetic-client")).rejects.toThrow("evidence changed");
  });
});
