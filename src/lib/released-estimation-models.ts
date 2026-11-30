import type { AggregateModelRelease } from "./aggregate-estimation-release";

// Review-controlled aggregate models only. Never add individual observations,
// applicant identifiers, exact credit profiles, or synthetic training results.
// No reviewed production model has been supplied yet.
export const releasedEstimationModels: readonly AggregateModelRelease[] = [];
