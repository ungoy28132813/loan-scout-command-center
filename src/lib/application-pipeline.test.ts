import { describe, expect, it } from "vitest";
import { APP_STATUSES } from "@/lib/labels";
import {
  guidanceItems,
  hasCurrentGuidance,
  matchLinkAllowed,
  hasVerifiedApplicationUrl,
  monthlyApplicationMetrics,
  shiftMonth,
} from "@/lib/application-pipeline";

describe("guided application pipeline", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  it("preserves exactly the five approved status labels", () => {
    expect(APP_STATUSES).toEqual([
      { value: "not_started", label: "Not Started" },
      { value: "submitted", label: "Submitted" },
      { value: "pending", label: "Pending" },
      { value: "approved", label: "Approved" },
      { value: "denied", label: "Denied" },
    ]);
  });

  it("calculates monthly metrics only from non-demo application records", () => {
    const result = monthlyApplicationMetrics(
      [
        {
          id: "a",
          status: "approved",
          statusDate: "2026-11-10T12:00:00Z",
          isDemo: false,
          outcomeVerification: "staff_verified",
          outcomeVerifiedAt: "2026-11-10T13:00:00Z",
        },
        {
          id: "b",
          status: "denied",
          statusDate: "2026-11-11T12:00:00Z",
          isDemo: false,
          outcomeVerification: "unverified",
        },
        {
          id: "c",
          status: "pending",
          statusDate: "2026-11-12T12:00:00Z",
          isDemo: true,
          outcomeVerification: "staff_verified",
        },
        { id: "d", status: "submitted", statusDate: "2026-10-01T12:00:00Z", isDemo: false },
        { id: "e", status: "invented", statusDate: "2026-11-12T12:00:00Z", isDemo: false },
      ],
      "2026-11",
      now,
    );
    expect(result.total).toBe(2);
    expect(result.counts.approved).toBe(1);
    expect(result.counts.denied).toBe(1);
    expect(result.counts.pending).toBe(0);
    expect(result.verifiedTotal).toBe(1);
    expect(result.verifiedCounts.approved).toBe(1);
    expect(result.verifiedCounts.denied).toBe(0);
  });

  it("withholds missing, invalid, earlier and future verification dates", () => {
    const base = {
      id: "synthetic",
      status: "denied",
      statusDate: "2026-11-12T12:00:00Z",
      isDemo: false,
      outcomeVerification: "staff_verified",
    };
    for (const outcomeVerifiedAt of [
      null,
      "invalid",
      "2026-11-11T12:00:00Z",
      "2026-12-02T12:00:00Z",
    ]) {
      const result = monthlyApplicationMetrics([{ ...base, outcomeVerifiedAt }], "2026-11", now);
      expect(result.total).toBe(1);
      expect(result.verifiedTotal).toBe(0);
    }
    expect(
      monthlyApplicationMetrics(
        [{ ...base, outcomeVerifiedAt: "2026-11-12T13:00:00Z" }],
        "2026-11",
        now,
      ).verifiedTotal,
    ).toBe(1);
  });

  it("uses UTC month boundaries and excludes future status dates", () => {
    const row = {
      id: "synthetic",
      status: "pending",
      statusDate: "2026-11-30T23:30:00-05:00",
      isDemo: false,
    };
    expect(monthlyApplicationMetrics([row], "2026-11", now).total).toBe(0);
    expect(monthlyApplicationMetrics([row], "2026-12", now).total).toBe(1);
    expect(
      monthlyApplicationMetrics([{ ...row, statusDate: "2026-12-02T00:00:00Z" }], "2026-12", now)
        .total,
    ).toBe(0);
  });

  it("keeps client self-reports out of verified outcome metrics", () => {
    const result = monthlyApplicationMetrics(
      [
        {
          id: "self",
          status: "approved",
          statusDate: "2026-11-01T00:00:00Z",
          isDemo: false,
          outcomeVerification: "unverified",
        },
      ],
      "2026-11",
      now,
    );
    expect(result.total).toBe(1);
    expect(result.verifiedTotal).toBe(0);
  });

  it("accepts a sourced application destination but rejects a home page or missing provenance", () => {
    const product = {
      official_url: "https://www.wellsfargo.com/personal-loans/",
      application_url:
        "https://icomplete.wellsfargo.com/oas/status/personal-loans-rate-checker/getting-started/",
      application_url_source_url: "https://www.wellsfargo.com/personal-loans/checklist/",
      application_url_verified_on: "2026-11-17",
    };
    expect(hasVerifiedApplicationUrl(product, new Date("2026-11-29T12:00:00Z"))).toBe(true);
    expect(
      hasVerifiedApplicationUrl({ ...product, application_url: "https://www.wellsfargo.com/" }),
    ).toBe(false);
    expect(hasVerifiedApplicationUrl({ ...product, application_url_verified_on: null })).toBe(
      false,
    );
    expect(
      hasVerifiedApplicationUrl({ ...product, application_url: "http://www.wellsfargo.com/apply" }),
    ).toBe(false);
  });

  it("reads only bounded string guidance and shifts months correctly", () => {
    expect(guidanceItems(["Gather pay stubs", "", 42, "If requested"])).toEqual([
      "Gather pay stubs",
      "If requested",
    ]);
    expect(guidanceItems({ text: "not an array" })).toEqual([]);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});

describe("application evidence freshness and scope", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const product = {
    official_url: "https://example.com/card",
    application_url: "https://example.com/apply",
    application_url_source_url: "https://example.com/terms",
    application_url_verified_on: "2026-11-01",
  };
  it("rejects future, rolled-over and stale source dates", () => {
    expect(hasVerifiedApplicationUrl(product, now)).toBe(true);
    for (const date of ["2026-12-01", "2026-09-31", "2026-01-01"])
      expect(
        hasVerifiedApplicationUrl({ ...product, application_url_verified_on: date }, now),
      ).toBe(false);
    expect(hasCurrentGuidance("https://example.com/terms", "2026-11-01", now)).toBe(true);
    expect(hasCurrentGuidance("https://user:pass@example.com/terms", "2026-11-01", now)).toBe(
      false,
    );
    expect(hasCurrentGuidance("https://example.com/terms", null, now)).toBe(false);
  });
  it("withholds unverified cross-domain routes and invalid evidence clocks", () => {
    for (const patch of [
      { official_url: null },
      { official_url: "https://other.example" },
      { application_url: "https://example.com.other.example/apply" },
      { application_url_source_url: "https://other.example/terms" },
    ]) {
      expect(hasVerifiedApplicationUrl({ ...product, ...patch }, now)).toBe(false);
    }
    expect(hasVerifiedApplicationUrl(product, new Date("invalid"))).toBe(false);
    expect(hasCurrentGuidance("https://example.com/terms", "2026-11-01", new Date("invalid"))).toBe(
      false,
    );
  });

  it("never links a different goal or unlisted product's match", () => {
    const match = { product_id: "p", goal_id: "g" };
    expect(matchLinkAllowed(match, "p", "g")).toBe(true);
    expect(matchLinkAllowed(match, "p", "other-goal")).toBe(false);
    expect(matchLinkAllowed(match, "p", "none")).toBe(false);
    expect(matchLinkAllowed(match, "other", "g")).toBe(false);
  });
});
