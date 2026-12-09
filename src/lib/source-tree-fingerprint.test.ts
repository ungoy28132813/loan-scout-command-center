import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { sourceTreeFingerprint } from "../../scripts/source-tree-fingerprint";

describe("build source tree fingerprint", () => {
  it("matches Git tree objects without requiring Git metadata in the source directory", () => {
    const directory = mkdtempSync(join(tmpdir(), "scout-source-"));
    try {
      const src = join(directory, "source.txt");
      writeFileSync(src, "synthetic fixture\n");
      const blob = execFileSync("git", ["hash-object", src], { encoding: "utf8" }).trim();
      const expected = execFileSync("git", ["hash-object", "-t", "tree", "--stdin"], {
        encoding: "utf8",
        input: Buffer.concat([Buffer.from("100644 source.txt\0"), Buffer.from(blob, "hex")]),
      }).trim();
      expect(sourceTreeFingerprint(directory)).toBe(expected);
      writeFileSync(src, "changed fixture\n");
      expect(sourceTreeFingerprint(directory)).not.toBe(expected);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
    expect(sourceTreeFingerprint(directory)).toBe("unknown");
  });
});
