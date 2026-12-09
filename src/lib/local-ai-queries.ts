import { benchmarkDiagnosisHistory } from "./benchmark-diagnostics.functions";
import { localAiState } from "./local-ai.functions";

export const benchmarkDiagnosisQuery = {
  queryKey: ["benchmark-diagnostics"],
  queryFn: () => benchmarkDiagnosisHistory(),
};

export const localAiQuery = {
  queryKey: ["local-ai"],
  queryFn: () => localAiState(),
  refetchInterval: 15_000,
};
