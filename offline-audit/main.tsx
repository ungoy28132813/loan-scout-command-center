import { createRoot } from "react-dom/client";
import { SmartCreditGoldenAudit } from "@/components/SmartCreditGoldenAudit";
import "./style.css";
import { RecommendationSmoke } from "./RecommendationSmoke";

const allowed = ["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname);
const root = document.getElementById("root");
if (!root) throw new Error("Audit root is missing");

createRoot(root).render(
  <>
    <h1>Loan Scout local PDF accuracy audit</h1>
    {allowed &&
    new URLSearchParams(window.location.search).has("synthetic-recommendation-smoke") ? (
      <RecommendationSmoke />
    ) : allowed ? (
      <>
        <p>
          This separate local page uses the exact shared production SmartCredit extraction code. It
          has no login, database client, upload endpoint, or remote AI. Only use independently
          labeled original text-layer SmartCredit PDFs. No scanned or other-provider audit.
        </p>
        <SmartCreditGoldenAudit />
      </>
    ) : (
      <p role="alert">
        File selection is disabled unless this bundle is served from your local loopback address.
      </p>
    )}
  </>,
);
