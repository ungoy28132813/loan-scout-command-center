import { describe, expect, it } from "vitest";
import { productPreparationPlan } from "./preparation-plan";
import { PREPARATION_NOTES } from "./priority-preparation";
import { classifyPreparation, CONDITIONAL_SCOPES } from "./lender-rule-workflow";

const now = new Date("2026-12-01T12:00:00Z");
const request = PREPARATION_NOTES.find(
  (note) => note.seed === "bestegg-2025-11-state-amount-minima",
)!;
const application = PREPARATION_NOTES.find(
  (note) => note.seed === "bestegg-2026-02-prequal-stage",
)!;
const otherProduct = PREPARATION_NOTES.find(
  (note) => note.seed === "fifththird-truly-simple-2026-launch-terms",
)!;

function record(note: (typeof PREPARATION_NOTES)[number]) {
  return {
    seed_key: note.seed,
    product_id: note.product,
    source_url: note.source,
    version_label: note.version,
    criterion: note.exactCriterion ?? "",
    evidence_status: "primary_source_pending_owner",
    review_status: "pending",
    representable: false,
    verified_on: "2026-11-30",
    stale_after_days: 30,
    effective_date: null as string | null,
  };
}

describe("product preparation plan", () => {
  it("orders product-specific advisory actions by phase and excludes other products", () => {
    const plan = productPreparationPlan(
      request.product,
      [record(application), record(otherProduct), record(request)],
      now,
    );
    expect(plan.map((entry) => entry.seed)).toEqual([request.seed, application.seed]);
    expect(plan.map((entry) => entry.status)).toEqual(["available", "available"]);
    expect(plan[0]).toMatchObject({ action: request.action, limitation: request.limitation });
    expect(plan[0]).not.toHaveProperty("outcome");
  });

  it("withholds old guidance after a version change, expiration or future effective date", () => {
    for (const [patch, reason] of [
      [{ version_label: "updated" }, "version_changed"],
      [{ version_label: null }, "version_changed"],
      [{ verified_on: "2026-09-01" }, "outside_review_window"],
      [{ effective_date: "2026-12-02" }, "outside_review_window"],
      [{ stale_after_days: 0 }, "outside_review_window"],
    ] as const) {
      const [entry] = productPreparationPlan(
        request.product,
        [{ ...record(request), ...patch }],
        now,
      );
      expect(entry).toMatchObject({ status: "review_due", reason });
      expect(entry).not.toHaveProperty("action");
      expect(entry).not.toHaveProperty("limitation");
    }
  });

  it("withholds contradictory duplicate source rows and rejects ineligible notes", () => {
    const candidate = record(request);
    const [entry] = productPreparationPlan(request.product, [candidate, candidate], now);
    expect(entry).toMatchObject({ status: "review_due", reason: "duplicate" });
    expect(entry).not.toHaveProperty("action");
    for (const patch of [
      { source_url: "https://example.com" },
      { representable: true },
      { review_status: "rejected" },
      { evidence_status: "secondary_source_pending_owner" },
    ]) {
      expect(productPreparationPlan(request.product, [{ ...candidate, ...patch }], now)).toEqual(
        [],
      );
    }
  });
});

describe("three-tier workflow separation", () => {
  it("classifies all 99 registered sources without producing enforced rules", () => {
    expect(Object.keys(CONDITIONAL_SCOPES)).toHaveLength(40);
    const classes = PREPARATION_NOTES.map(classifyPreparation);
    expect(classes.filter((entry) => entry.ruleType === "conditional")).toHaveLength(40);
    expect(classes.filter((entry) => entry.ruleType === "advisory")).toHaveLength(59);
    for (const note of PREPARATION_NOTES) {
      const [entry] = productPreparationPlan(note.product, [record(note)], now);
      expect(entry?.ruleType).toBe(classifyPreparation(note).ruleType);
      expect(entry).not.toHaveProperty("outcome");
      expect(entry).not.toHaveProperty("score");
      if (entry?.status === "available" && entry.ruleType === "conditional") {
        expect(entry.confirmation).toBe("required");
        expect(entry.applicability.length).toBeGreaterThan(0);
      }
    }
  });

  it("keeps conditional applicability unknown and removes stale or changed guidance", () => {
    const [current] = productPreparationPlan(request.product, [record(request)], now);
    expect(current).toMatchObject({
      status: "available",
      ruleType: "conditional",
      confirmation: "required",
    });
    const [changed] = productPreparationPlan(
      request.product,
      [{ ...record(request), version_label: "changed" }],
      now,
    );
    expect(changed).toMatchObject({ ruleType: "conditional", status: "review_due" });
    expect(changed).not.toHaveProperty("applicability");
    expect(changed).not.toHaveProperty("confirmation");
    expect(changed).not.toHaveProperty("outcome");
  });
});
