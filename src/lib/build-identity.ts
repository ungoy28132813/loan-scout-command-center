/** Public, non-secret release metadata only. Never expose arbitrary build environment values. */
export function normalizeBuildCommit(value: unknown): string {
  return typeof value === "string" && /^[a-f0-9]{40}$/i.test(value.trim())
    ? value.trim().toLowerCase()
    : "unknown";
}

// A release marker establishes presence of this code, not the exact deployed Git revision.
// Update deliberately for future release checkpoints.
export const RELEASE_MARKER = "2026-12-08-reconciliation-planning-143";

declare const __LOAN_SCOUT_BUILD_COMMIT__: string;

export const BUILD_COMMIT = normalizeBuildCommit(
  typeof __LOAN_SCOUT_BUILD_COMMIT__ === "undefined" ? null : __LOAN_SCOUT_BUILD_COMMIT__,
);

// Source tree identity is not a commit ID; it verifies the actual src contents only.
declare const __LOAN_SCOUT_SOURCE_TREE__: string;

export const SOURCE_TREE = normalizeBuildCommit(
  typeof __LOAN_SCOUT_SOURCE_TREE__ === "undefined" ? null : __LOAN_SCOUT_SOURCE_TREE__,
);
