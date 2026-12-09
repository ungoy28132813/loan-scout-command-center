// Synthetic-only Chrome smoke of the exact shared production PDF pipeline.
import { createServer } from "node:http";
import { readFile, writeFile, mkdtemp, rm, copyFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, extname, join, sep } from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { PDFDocument, StandardFonts } from "pdf-lib";
import assert from "node:assert/strict";

const root = resolve("dist-offline-audit");
const temp = await mkdtemp(join(tmpdir(), "loan-scout-synthetic-"));
const profile = join(temp, "profile");
await mkdir(profile);
const pdfPath = join(temp, "synthetic.pdf");
const labelPath = join(temp, "synthetic.json");
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.addPage([612, 792]);
const text = (value, x, y) => page.drawText(value, { x, y, size: 9, font });
const row = (y, label, a, b, c) => {
  if (label) text(label, 40, y);
  for (const [value, x] of [
    [a, 220],
    [b, 350],
    [c, 480],
  ])
    text(value, x, y);
};
const headers = (y) => row(y, "", "TransUnion", "Experian", "Equifax");
text("SmartCredit Classic 3B Report", 40, 770);
text("Credit Scores", 40, 740);
headers(720);
row(700, "", "701", "702", "703");
text("VantageScore 3.0", 40, 680);
text("Personal Information", 40, 660);
headers(640);
row(620, "Name", "SYNTHETIC PERSON", "SYNTHETIC PERSON", "SYNTHETIC PERSON");
row(600, "Credit Report Date", "06/15/2026", "06/15/2026", "06/15/2026");
text("Summary", 40, 570);
headers(550);
row(530, "Total Accounts", "1", "1", "1");
row(510, "Open Accounts", "1", "1", "1");
row(490, "Closed Accounts", "0", "0", "0");
row(470, "Delinquent", "0", "0", "0");
row(450, "Inquiries (2 Years)", "1", "0", "0");
text("Revolving Accounts", 40, 410);
text("SYNTHETIC BANK", 40, 390);
headers(370);
row(350, "Account Number", "****1111", "****1111", "****1111");
row(330, "Balance Owed", "$1,234", "$2,000", "$3,000");
row(310, "Credit Limit", "$5,000", "$6,000", "$7,000");
row(290, "Account Status", "Open", "Open", "Open");
row(270, "Account Type", "Credit Card", "Credit Card", "Credit Card");
row(250, "Account Description", "Individual", "Individual", "Individual");
text("Inquiries", 40, 220);
text("We found 1 inquiries in the past 2 years", 40, 200);
text("01/01/2026", 40, 180);
text("SYNTHETIC BANK", 120, 180);
text("TransUnion", 350, 180);
const bytes = await pdf.save();
await writeFile(pdfPath, bytes);
// Independent expected values are specified directly from the synthetic source above.
// Intentionally only a targeted subset, not a full golden corpus.
const readings = {
  scoreModel: "VantageScore 3.0",
  "scores/transunion": 701,
  "scores/experian": 702,
  "scores/equifax": 703,
  "reportDate/transunion": "2026-06-15",
  "reportDate/experian": "2026-06-15",
  "reportDate/equifax": "2026-06-15",
  "summary/transunion/Total Accounts": "1",
  "accounts/1/transunion/Balance Owed": "$1,234",
  "accounts/1/equifax/Credit Limit": "$7,000",
};
await writeFile(
  labelPath,
  JSON.stringify({
    schemaVersion: 1,
    pdfSha256: createHash("sha256").update(bytes).digest("hex"),
    independentlyLabeled: true,
    readings,
  }),
);
const mime = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
};
const server = createServer(async (req, res) => {
  try {
    const path = resolve(
      root,
      "." +
        (new URL(req.url ?? "/", "http://127.0.0.1").pathname === "/"
          ? "/index.html"
          : new URL(req.url ?? "/", "http://127.0.0.1").pathname),
    );
    if (!path.startsWith(root + sep)) {
      res.writeHead(403).end();
      return;
    }
    res.writeHead(200, { "Content-Type": mime[extname(path)] ?? "application/octet-stream" });
    res.end(await readFile(path));
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
const chrome = spawn(
  process.env.CHROME_BIN ?? "google-chrome",
  [
    "--headless",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { stdio: "ignore" },
);
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(read, predicate, ms = 30000) {
  const end = Date.now() + ms;
  let value;
  while (Date.now() < end) {
    try {
      value = await read();
      if (predicate(value)) return value;
    } catch {
      /* starting */
    }
    await delay(150);
  }
  throw new Error("Synthetic browser smoke timed out");
}
let socket;
try {
  const port = await until(
    async () => (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0],
    Boolean,
  );
  const pages = await until(
    async () => (await fetch("http://127.0.0.1:" + port + "/json/list")).json(),
    (value) => Array.isArray(value) && value.some((p) => p.type === "page"),
  );
  socket = new WebSocket(pages.find((p) => p.type === "page").webSocketDebuggerUrl);
  await new Promise((done, reject) => {
    socket.addEventListener("open", done, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  const external = new Set();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { done, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else done(message.result);
    }
    if (message.method === "Network.requestWillBeSent") {
      const url = message.params.request.url;
      if (/^https?:/.test(url) && !url.startsWith(origin + "/")) external.add(new URL(url).origin);
    }
  });
  const call = (method, params = {}) =>
    new Promise((done, reject) => {
      const callId = ++id;
      pending.set(callId, { done, reject });
      socket.send(JSON.stringify({ id: callId, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error("Synthetic browser evaluation failed");
    return result.result.value;
  };
  await call("Network.enable");
  await call("Page.enable");
  await call("Page.navigate", { url: origin + "/" });
  await until(
    () => evaluate("document.querySelectorAll('input[type=file]').length"),
    (n) => n === 2,
  );
  const { root: doc } = await call("DOM.getDocument");
  const { nodeIds } = await call("DOM.querySelectorAll", {
    nodeId: doc.nodeId,
    selector: "input[type=file]",
  });
  await call("DOM.setFileInputFiles", { nodeId: nodeIds[0], files: [pdfPath] });
  await call("DOM.setFileInputFiles", { nodeId: nodeIds[1], files: [labelPath] });
  await until(
    () =>
      evaluate(
        "Array.from(document.querySelectorAll('button')).some(b=>!b.disabled && b.textContent.includes('Run independent'))",
      ),
    Boolean,
  );
  await evaluate(
    "Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Run independent')).click()",
  );
  const result = await until(
    () => evaluate("document.body.innerText"),
    (value) =>
      value.includes("Distinct PDFs: 1") ||
      value.includes("Local verification failed") ||
      value.includes("lacks a complete SmartCredit"),
  );
  assert.match(result, /Distinct PDFs: 1/);
  assert.match(result, /Correct known fields: 10\b/);
  assert.match(result, /Incorrect: 0\b/);
  assert.match(result, /Missing: 0\b/);
  assert.match(result, /sample target not established/);
  assert.equal(external.size, 0, "No external network requests permitted");
  console.log(
    "Synthetic browser smoke: 10/10 targeted source readings passed; zero external requests. Not a full-report benchmark.",
  );
  await call("Page.navigate", { url: origin + "/?synthetic-recommendation-smoke" });
  await until(
    () => evaluate("document.querySelectorAll('input[type=file]').length"),
    (n) => n === 1,
  );
  const { root: recommendationDoc } = await call("DOM.getDocument");
  const { nodeId: reportInput } = await call("DOM.querySelector", {
    nodeId: recommendationDoc.nodeId,
    selector: "input[type=file]",
  });
  await call("DOM.setFileInputFiles", { nodeId: reportInput, files: [pdfPath] });
  const recommendation = await until(
    () => evaluate("document.body.innerText"),
    (value) =>
      value.includes("Automatic funding recommendations") ||
      value.includes("Synthetic extraction failed"),
  );
  assert.match(recommendation, /Automatic funding recommendations/);
  assert.match(recommendation, /1 products screened/);
  assert.match(recommendation, /Synthetic test lender/);
  assert.match(recommendation, /Synthetic test card/);
  assert.match(recommendation, /701/);
  assert.match(recommendation, /VantageScore 3.0/);
  assert.match(recommendation, /Planning estimate/);
  assert.match(recommendation, /\$5,000 – \$5,000/);
  assert.equal(external.size, 0, "No external requests in synthetic recommendation smoke");
  console.log("Synthetic PDF selection to recommendation output passed without extra input.");
  await call("Page.navigate", {
    url: origin + "/?synthetic-recommendation-smoke&catalog-context-check=1",
  });
  await until(
    () => evaluate("document.querySelectorAll('input[type=file]').length"),
    (n) => n === 1,
  );
  const { root: catalogDoc } = await call("DOM.getDocument");
  const { nodeId: catalogInput } = await call("DOM.querySelector", {
    nodeId: catalogDoc.nodeId,
    selector: "input[type=file]",
  });
  await call("DOM.setFileInputFiles", { nodeId: catalogInput, files: [pdfPath] });
  const catalog = await until(
    () => evaluate("document.body.innerText"),
    (value) => value.includes("63 products screened"),
  );
  assert.match(catalog, /82 sources/);
  assert.match(catalog, /Historical lender research/);
  const renderedRows = await evaluate(
    "Array.from(document.querySelectorAll('summary')).filter(s=>s.textContent.includes('Historical lender research')).length",
  );
  assert.equal(renderedRows, 63);
  assert.equal(external.size, 0, "No external requests in full catalog context smoke");
  console.log("Synthetic PDF to all 63 catalog context rows passed; no external requests.");
  await copyFile("offline-audit/README.md", join(root, "README.md"));
  await copyFile(
    "docs/SMARTCREDIT_PDF_VERIFICATION.md",
    join(root, "SMARTCREDIT_PDF_VERIFICATION.md"),
  );
} finally {
  socket?.close();
  chrome.kill();
  server.close();
  await delay(500);
  await rm(temp, { recursive: true, force: true });
}
