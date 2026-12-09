// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { sourceTreeFingerprint } from "./scripts/source-tree-fingerprint";
import { normalizeBuildCommit } from "./src/lib/build-identity";

function checkoutRevision(): string {
  try {
    return normalizeBuildCommit(
      execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
        timeout: 1000,
        stdio: ["ignore", "pipe", "ignore"],
      }),
    );
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  vite: {
    define: {
      __LOAN_SCOUT_BUILD_COMMIT__: JSON.stringify(checkoutRevision()),
      __LOAN_SCOUT_SOURCE_TREE__: JSON.stringify(sourceTreeFingerprint(resolve("src"))),
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
