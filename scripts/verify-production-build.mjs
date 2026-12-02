import { pathToFileURL } from "node:url";

const PROD_AUTH = "https://app.loanscoutllc.com/auth";
const LIMIT = 512 * 1024;
const MARKER = "loan-scout-release";
const COMMIT = "loan-scout-build-commit";

export function verifyReleaseHtml(html, expectedCommit, expectedRelease) {
  if (!/^[a-f0-9]{40}$/.test(expectedCommit)) throw new Error("Expected exact Git commit");
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(expectedRelease)) throw new Error("Expected release marker");
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1];
  if (!head) throw new Error("Missing HTML head");
  const clean = head
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  const markers = new Map();
  for (const tag of clean.matchAll(/<meta\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = new Map();
    const duplicates = new Set();
    const body = tag[0].slice(5, -1);
    for (const match of body.matchAll(
      /\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+))/g,
    )) {
      const key = match[1].toLowerCase();
      if (attrs.has(key)) duplicates.add(key);
      attrs.set(key, match[2] ?? match[3] ?? match[4]);
    }
    const name = attrs.get("name");
    if (name !== MARKER && name !== COMMIT) continue;
    if (duplicates.has("name") || duplicates.has("content") || markers.has(name))
      throw new Error("Ambiguous release metadata");
    markers.set(name, attrs.get("content"));
  }
  if (markers.get(MARKER) !== expectedRelease || markers.get(COMMIT) !== expectedCommit)
    throw new Error("Production release identity did not match");
  return { release: expectedRelease, commit: expectedCommit };
}

export async function verifyProduction(expectedCommit, expectedRelease, fetcher = fetch) {
  const response = await fetcher(PROD_AUTH, {
    method: "GET",
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    headers: { Accept: "text/html", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || (response.url && response.url !== PROD_AUTH))
    throw new Error("Public sign-in response unavailable");
  if (!/^text\/html(?:\s*;|$)/i.test(response.headers.get("content-type") ?? ""))
    throw new Error("Expected public HTML response");
  const declaredLength = response.headers.get("content-length");
  if (declaredLength && Number(declaredLength) > LIMIT)
    throw new Error("Public response exceeds verification limit");
  if (!response.body) throw new Error("Empty public response");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let html = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > LIMIT) throw new Error("Public response exceeds verification limit");
      html += decoder.decode(value, { stream: true });
    }
    html += decoder.decode();
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
  return verifyReleaseHtml(html, expectedCommit, expectedRelease);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [commit, release] = process.argv.slice(2);
  try {
    // No authentication, private records, arbitrary URLs, or HTML logged.
    const result = await verifyProduction(commit, release);
    console.log("Verified production identity: " + JSON.stringify(result));
  } catch {
    console.error("Production build identity could not be verified. Do not infer deployment.");
    process.exitCode = 1;
  }
}
