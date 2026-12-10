import observations from "./community-observation-snapshot.json";

export function communityResearch(productId: string | null) {
  return observations.filter((row) => row.catalogProductId === productId);
}

export const communityResearchCount = observations.length;
