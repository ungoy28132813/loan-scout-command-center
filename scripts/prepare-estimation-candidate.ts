import { readFile, realpath, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { prepareAggregateModelCandidate } from "../src/lib/aggregate-model-candidate";

const inside = (root: string, file: string) => {
  const rel = relative(root, file);
  return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`));
};

async function main() {
  const [source, destination, ...extra] = process.argv.slice(2);
  if (!source || !destination || extra.length) {
    console.error("Usage: bun run scripts/prepare-estimation-candidate.ts INPUT.json OUTPUT.json");
    process.exitCode = 1;
    return;
  }
  const repository = await realpath(fileURLToPath(new URL("../", import.meta.url)));
  const input = await realpath(resolve(source));
  const outputParent = await realpath(dirname(resolve(destination)));
  const output = resolve(outputParent, basename(destination));
  const details = await stat(input);
  if (
    inside(repository, input) ||
    inside(repository, output) ||
    !details.isFile() ||
    details.size > 50 * 1024 * 1024 ||
    !output.endsWith(".json")
  ) {
    console.error("Use private files outside the repository and an input smaller than 50 MB.");
    process.exitCode = 1;
    return;
  }
  const result = prepareAggregateModelCandidate(
    JSON.parse(await readFile(input, "utf8")),
    new Date(),
  );
  if (!result.candidate) {
    console.error("Candidate withheld: invalid or insufficient scoped observations.");
    process.exitCode = 1;
    return;
  }
  await writeFile(output, JSON.stringify(result.candidate, null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  console.log("Pending-review aggregate candidate created locally. No release was authorized.");
}

main().catch(() => {
  console.error("Candidate preparation failed. No source values are printed.");
  process.exitCode = 1;
});
