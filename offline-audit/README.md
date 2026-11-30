# Local SmartCredit PDF audit

This is a standalone build of the **same** browser extraction pipeline used by Loan Scout. It does not connect to Supabase or require an account. Only original text-layer SmartCredit Classic/Ultra PDFs are in scope.

1. Extract the CI artifact into a private folder. Do not put reports or labels in the extracted build folder or the Git repository.
2. Open a terminal in that folder and run `python -m http.server 8765 --bind 127.0.0.1` (Windows: `py -m http.server 8765 --bind 127.0.0.1`).
3. Open `http://127.0.0.1:8765/` in your browser. Keep the server bound to loopback. Use a private or clean browser profile.
4. Select the original PDF and independently transcribed golden labels JSON. Use the label schema documented in `SMARTCREDIT_PDF_VERIFICATION.md`. Never generate expected readings from the parser output.
5. Run each distinct PDF. Export counts-only results. Do not share PDFs, labels, hashes, private values, or screenshots containing account information. Stop the local server when finished.

The CSP restricts page requests to its own local origin. No private data belongs in GitHub CI or this artifact. The artifact is code and synthetic test material only. A passing synthetic smoke test is not real-report accuracy certification. A completed sample benchmark does not establish future accuracy.
