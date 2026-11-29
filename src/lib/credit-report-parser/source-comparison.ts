import type { ParseResult } from "./types";

export interface SourceComparison {
  matched: number;
  conflicts: number;
  unknown: number;
  missingOrDuplicate: number;
}

/**
 * Counts-only comparison of two local reads of the same intended report.
 * Agreement is not independent accuracy or proof of source identity.
 * Account keys are report-local block identifiers, not cross-report identities.
 */
export function compareReportReadings(a: ParseResult, b: ParseResult): SourceComparison {
  const counts: SourceComparison = {
    matched: 0,
    conflicts: 0,
    unknown: 0,
    missingOrDuplicate: 0,
  };

  function check(left: unknown, right: unknown) {
    if (left == null || right == null) {
      if (left == null && right == null) counts.unknown++;
      else counts.conflicts++;
    } else if (left === right) counts.matched++;
    else counts.conflicts++;
  }

  function group<T>(
    left: T[],
    right: T[],
    key: (item: T) => string,
    compare: (x: T, y: T) => void,
  ) {
    const index = (items: T[]) => {
      const out = new Map<string, T[]>();
      for (const item of items) {
        const k = key(item);
        const entries = out.get(k) ?? [];
        entries.push(item);
        out.set(k, entries);
      }
      return out;
    };
    const l = index(left);
    const r = index(right);
    for (const k of new Set([...l.keys(), ...r.keys()])) {
      const x = l.get(k);
      const y = r.get(k);
      if (x?.length !== 1 || y?.length !== 1) {
        counts.missingOrDuplicate++;
        continue;
      }
      compare(x[0]!, y[0]!);
    }
  }

  check(a.provider, b.provider);
  check(a.reportType, b.reportType);
  check(a.pageCount, b.pageCount);
  check(a.reportDate, b.reportDate);
  group(
    a.scores,
    b.scores,
    (s) => s.bureau,
    (x, y) => {
      check(x.value, y.value);
      check(x.model, y.model);
      check(x.scoreDate, y.scoreDate);
    },
  );
  group(
    a.fields,
    b.fields,
    (f) => JSON.stringify([f.bureau, f.key]),
    (x, y) => check(x.value, y.value),
  );
  group(
    a.tradelines,
    b.tradelines,
    (t) => JSON.stringify([t.bureau, t.reconcileKey]),
    (x, y) => {
      check(x.creditor, y.creditor);
      check(x.last4, y.last4);
      check(x.accountType, y.accountType);
      check(x.balance, y.balance);
      check(x.creditLimit, y.creditLimit);
      check(x.isOpen, y.isOpen);
      check(x.lateCount, y.lateCount);
      check(x.isCollection, y.isCollection);
      check(x.isChargeoff, y.isChargeoff);
    },
  );
  return counts;
}
