import { afterEach, expect, it, vi } from "vitest";
import { loadPendingResearchReview } from "./pending-research";

const { from, statuses } = vi.hoisted(() => ({ from: vi.fn(), statuses: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));

afterEach(() => {
  vi.resetAllMocks();
});

it("includes approved source evidence only when explicitly requested", async () => {
  const row = { id: "synthetic-approved", review_status: "approved_active" };
  statuses.mockResolvedValueOnce({ data: [row], count: 1, error: null });
  statuses.mockResolvedValueOnce({ data: [], count: 0, error: null });
  from.mockReturnValue({ select: () => ({ in: statuses }) });
  expect(await loadPendingResearchReview(true, true)).toEqual([row]);
  expect(await loadPendingResearchReview(true)).toEqual([]);
  expect(statuses.mock.calls).toEqual([
    ["review_status", ["pending", "kept_as_note", "approved_active"]],
    ["review_status", ["pending", "kept_as_note"]],
  ]);
});
