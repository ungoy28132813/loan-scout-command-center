import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyReleaseHtml, verifyProduction } from "./verify-production-build.mjs";

const commit = "a".repeat(40);
const release = "2026-12-01-synthetic";
const meta = `<meta name="loan-scout-release" content="${release}"><meta content='${commit}' name='loan-scout-build-commit'>`;
const html = (body) =>
  `<!doctype html><html><head>${body}</head><body>Public sign-in</body></html>`;
const response = (body, type = "text/html; charset=utf-8") =>
  new Response(body, { headers: { "content-type": type } });

test("requires the exact two unique head markers", () => {
  assert.deepEqual(verifyReleaseHtml(html(meta), commit, release), { release, commit });
  for (const bad of [
    "",
    html(meta + meta),
    html(meta.replace(commit, "b".repeat(40))),
    html(meta.replace(release, "different")),
    html("<!--" + meta + "-->"),
    html("<script>" + JSON.stringify(meta) + "</script>"),
    html("<template>" + meta + "</template>"),
    html(meta.replace('name="loan-scout-release"', 'name="other" name="loan-scout-release"')),
    "<html><head></head><body>" + meta + "</body></html>",
  ])
    assert.throws(() => verifyReleaseHtml(bad, commit, release));
});

test("uses fixed public origin without cookies or redirects", async () => {
  const result = await verifyProduction(commit, release, async (url, init) => {
    assert.equal(url, "https://app.loanscoutllc.com/auth");
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.equal(init.method, "GET");
    assert.equal(init.headers.Authorization, undefined);
    return response(html(meta));
  });
  assert.equal(result.commit, commit);
});

test("fails closed on HTTP, non-HTML, and oversized responses", async () => {
  for (const res of [
    new Response("Unavailable", { status: 503 }),
    response(html(meta), "application/json"),
    response(html(meta) + "x".repeat(512 * 1024)),
  ])
    await assert.rejects(verifyProduction(commit, release, async () => res));
});
