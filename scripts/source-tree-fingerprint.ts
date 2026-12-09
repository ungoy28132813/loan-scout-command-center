import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

function gitObjectHash(type: "blob" | "tree", body: Buffer): Buffer {
  return createHash("sha1").update(`${type} ${body.length}\0`).update(body).digest();
}

function treeHash(directory: string): Buffer {
  const entries = readdirSync(directory).map((name) => {
    const path = join(directory, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      return { name, sortName: name + "/", mode: "40000", hash: treeHash(path) };
    }
    if (!stat.isFile()) throw new Error("Unsupported source tree entry");
    return {
      name,
      sortName: name,
      mode: stat.mode & 0o111 ? "100755" : "100644",
      hash: gitObjectHash("blob", readFileSync(path)),
    };
  });
  entries.sort((a, b) => Buffer.compare(Buffer.from(a.sortName), Buffer.from(b.sortName)));
  return gitObjectHash(
    "tree",
    Buffer.concat(
      entries.map((entry) =>
        Buffer.concat([Buffer.from(`${entry.mode} ${entry.name}\0`), entry.hash]),
      ),
    ),
  );
}

/** Actual src directory Git tree identity, even when the builder omits .git. */
export function sourceTreeFingerprint(directory: string): string {
  try {
    return treeHash(directory).toString("hex");
  } catch {
    return "unknown";
  }
}
