# SwiftShip | Shipment reconciliation

SwiftShip compares orders, carrier tracking and invoices to find late deliveries and unexpected charges. Open any flagged shipment to see what happened, how much is at risk and what to check next.

**[Open the live dashboard](https://swiftship-lac.vercel.app/workspace)** · [Watch the 2:12 walkthrough](walkthrough.webm) · [Customer handover](CUSTOMER_HANDOVER.md) · [Financial report and email drafts](RECONCILIATION.md)

**No login, installation or API key needed to explore.** The dashboard opens with synthetic November 2026 data. Only cloud backup and sending a test email require an operator password.

## Explore in 60 seconds

1. Open the dashboard and click **Quick tour** at the top.
2. Choose **Trace a late delivery · SS-1070**. The carrier charged the agreed $507. The $900 at risk comes from missing the delivery deadline.
3. Close the case. Open **Quick tour → Compare duplicate invoices · COPY-68**. Compare the two $540 bills for the same shipment.
4. Open **Briefing & emails** to read the findings and see how the team would raise a dispute or update a customer.

![SwiftShip dashboard showing November shipment risks and financial exposure](dashboard.png)

The starting batch has **48 flags and $13,058.30 in gross exposure**. This is the amount under review. The starting ledger has no recorded recoveries.

The captioned video shows an earlier version. If GitHub does not play it, download the WebM file.

## Try these cases

1. Open Quick tour and select SS-1070. The $507 bill matches the contract. The $900 exposure comes from late delivery on a $9,000 Enterprise order.
2. Compare INV-68 with COPY-68. Approve a dispute, reopen the case and enter a sample reference for a $100 receipt. Recovery shows $440 left on that $540 charge. The historical gross exposure stays unchanged.
3. Simulate dirty feed. In Quarantine, edit the newest malformed bill. Try replaying unchanged, then enter 220 USD for this exercise. Check Audit log and refresh. The corrected bill is a second charge, so outstanding billing rises by $220.
4. In Quarantine → Batch checks, use Re-run November sample. On an untouched database expect 0 added, 418 skipped and 3 rejected. The three held records keep their first-seen times.
5. Each dirty feed sends seven records including a scan and bill for WAIT-n. Five load, one repeats and one is rejected. Filter Overview by Orphan or conflict, then use Quarantine → Receive delayed ERP orders. The matching WAIT records clear automatically. The original SS-9000 remains unmatched. The video shows the older five-record simulation.
6. In Action desk, run a carrier drill and restore the saved scans. Reset demo when done. Reset only clears this browser's demo.

## Import a sample batch

Use **Import data** in the header. Select a source, download its example and run Preview import. Confirm only after checking the row counts and projected exposure. Each file appends to this browser's synthetic November snapshot. Import history shows elapsed validation time and the number of rows that needed correction. Preview runs inside a rolled-back transaction.

Try [orders](example-orders.csv), then [scans](example-events.csv), then [bills](example-bills.csv). The order initially appears overdue until delivery evidence arrives. The scan file contains a duplicate and a contradictory scan. The invoices add $50 in excess charges and one unreadable amount. Reset demo restores the baseline. The previous v4 browser database is upgraded in memory on load. The next successful save persists the updated views.

Files must be UTF-8 CSV with a header or a JSON array of flat records. Use the sample headers. The importer supports November 2026 UTC timestamps, ISO or DD/MM/YYYY promise dates, Atlas, Beacon and Cobalt, and USD or EUR. Orders also accept carrier_name instead of carrier. Limit each file to 1,000 rows and 512 KiB. File structure errors block the batch. Invalid records go to Quarantine. Unique IDs identify new records. Use synthetic data only.

The $18,000 figure in the scenario is an estimate that includes spreadsheet work. The dashboard shows exposure under the sample rules. No time study or actual labour rate was supplied. On Action desk, enter comparable staff minutes for one batch and an optional hourly rate. The estimate is temporary and never changes the ledger.

## Match a credit ledger

In a clean demo, use Quick tour → Compare duplicate and approve the COPY-68 dispute. Open Recovery → Import credit ledger. Download [the synthetic credit file](example-credits.csv), choose it, preview and confirm. The $100 credit leaves $440 on COPY-68 and $4,151 outstanding overall. Gross exposure stays at $13,058.30. Refresh and check Recovery and Audit log.

CSV and JSON arrays use id (unique credit reference), invoice (exact invoice ID) and amount (positive USD). Only approved disputes with enough outstanding balance accept credits. An identical receipt is skipped. Conflicts and unmatched entries require review in Quarantine. After approval, replay a held credit there. This records supplied ledger entries locally without contacting a bank. The video predates this optional workflow.

## Interpreting the numbers

The synthetic month starts with 72 valid orders, 266 scans and 77 bills. Three repeats and three invalid rows account for the rest of the 421 inputs. The sidebar shows loaded counts. Replaying a correction updates the views automatically. Search narrows the table and its export. Carrier and tier filters affect the SLA denominator. Quarantine always counts all feeds.

- November closes on 1 December 2026 at 00:00 UTC. Promises end at 23:59:59 UTC. Late and overdue orders use 10% of Enterprise value or 5% of Standard value. Cancellations are excluded. More than 48 hours of silence before delivery adds a separate $25 tracing allowance.
- SQL uses integer USD cents. The sample converts EUR at 1.10 and rounds to cents. A difference above $1 flags the full excess. One shipment allows one bill. Later bills, cancelled charges and unmatched invoices count at face value once. Invalid scans carry no invented cost.
- Gross exposure of $13,058.30 includes $4,251 in billing flags. Approval and resolution are workflow decisions. Only recorded receipts reduce outstanding billing. The demo does not verify bank settlements. Refund requests are compared with existing allowances and excluded from gross exposure.
- Scenario sliders change assumptions only. One-time collections and avoided future costs have different time horizons.

## Data flow

```mermaid
flowchart LR
  A[Orders, scans, bills] --> B[Validate and deduplicate]
  B --> Q[Quarantine]
  Q -->|Correct and replay| B
  B --> D[(Browser SQLite)]
  D --> V[Timeline and invoice views]
  V --> C[Cases and evidence]
  C --> R[Audit log and receipts]
```

seed.js creates the feeds in data/. engine.js validates fields, normalises dates and compares IDs, normalised fields and optional customer or incident text. schema.js defines the views. app.js and desk.js render the results. The bundled sql.js library runs locally. Each origin and browser profile has separate storage. Use one tab. A stale snapshot or failed write triggers rollback. Damaged storage requires an explicit reset. Export before clearing browser data.

Briefing includes three prewritten AI-assisted explanations, checked against baseline.js. Different evidence uses a database template. When an on-device model is already available, it can choose between two follow-up requests for that exception. Other responses are rejected. The model never supplies dates, IDs or amounts. The on-device option needs no external API. Unsupported browsers retain the source evidence.

## Approval safeguards

An approval records the invoice, first bill, contract rate, reason, gross amount and timestamp. Importing an earlier first invoice withdraws the previous authority and writes an Evidence changed entry. Review required means Finance must inspect the new evidence and approve again before posting further credits. Existing receipts stay in the ledger. Older databases retain their history but any open approvals without this evidence require review. First-seen dates for older quarantine records remain unknown.

To reproduce, start fresh and approve INV-1 on SS-1001. Record a $4 credit with a unique reference. Import this billing JSON array.

```json
[{"id":"EARLY","order":"SS-1001","amount":"205","time":"2026-11-01T00:00:00Z"}]
```

INV-1 becomes a $209 second bill. The $4 receipt remains, $205 is outstanding and Record credit stays hidden until reapproval.

## Test an email

In Briefing & emails, select Preview test email below either draft. Check the message, use the operator sync password and confirm Send test copy. Only the owner’s fixed test inbox is allowed. The local Audit log records requests and acceptance separately. Acceptance does not prove delivery. Check Resend and the inbox. Identical messages reuse an idempotency key, so retries may return the same message ID.

On Vercel configure RESEND_API_KEY, RESEND_TEST_EMAIL (the email attached to your Resend account) and SWIFTSHIP_SYNC_PASSWORD (at least 24 characters) as Production variables. Redeploy with api/test-email.js. The test sender is onboarding@resend.dev. Only use synthetic records. No configuration is required to read the drafts.

## Optional cloud backup

The public demo runs locally without signing in. For a private transfer, the operator opens Cloud backup above the dashboard KPIs on the HTTPS deployment, enters the sync password and chooses Save to cloud. On a second browser choose Restore from cloud first. Saving replaces the one stored snapshot. Restoring replaces all local rows, credits and audit entries. Export any work you need before restoring. No automatic merging, live collaboration or revision archive. Reset demo only clears local data.

Configure SUPABASE_URL, SUPABASE_SECRET_KEY (server secret starting with sb_secret_) and SWIFTSHIP_SYNC_PASSWORD (random, at least 24 characters) on Vercel Production and redeploy. Never enter the database password or Supabase secret in the dashboard. Use only the sync password there. The server reads and writes a single row in public.swiftship_workspaces using the Supabase REST API. See workspace.sql for the one-time table setup. The browser sends a base64 SQLite snapshot, limited to 3 million characters. The server checks the previous version on update. A conflict requires reviewing local changes before restoring. Only share access with a trusted operator. This shared password and per-instance throttling are for synthetic demos only.

Run node cloud-test.cjs for the handler tests. The integration-test.cjs browser suite exercises save, restore, stale writes and invalid snapshots with simulated Supabase responses. Verify real connectivity on the deployed site before relying on backup. The walkthrough predates this optional feature.

## Optional Gemini triage

Open Briefing & emails or an individual case. Select **Prioritise checks with Gemini**. This sends only the issue category and three flags for scans, invoice and delivery evidence to /api/diagnose. Gemini ranks two next checks from a fixed list. The server and browser reject unknown or duplicate indexes. The diagnosis, monetary values and case references remain local. This is constrained decision support, not a free-form AI report.

On Vercel, set GEMINI_API_KEY in Production and deploy the entire project, including api/diagnose.js and baseline.js at their original paths. Keep the key out of Git. The function uses Gemini 3.1 Flash-Lite. No key is needed by visitors. On file URLs, missing credentials, timeouts or rejected output, the database summary stays visible. On success look for “Gemini suggestions for SS-1070”. The walkthrough predates this option.

Requests consume the project owner’s provider quota. The public endpoint allows only fixed categories, caches successful plans for one hour and limits upstream attempts to 12 per minute per warm function instance. This is not a global spending limit. Check provider quotas before public use. Run `node gemini-test.cjs` for simulated provider tests. The integration-test.cjs browser suite checks valid and rejected plans with simulated responses. A live provider call requires deployment.

## Run and deploy

Open index.html directly for a quick demo. For consistent browser storage, serve the folder at a stable HTTP origin. Upload the folder contents with index.html at the repository root. In Vercel import that repository using Other with a Node.js function in api/ and no build command or custom output directory. Keep vendor/, data/ and the root scripts together. Check the public link in a private window. Expect 48 flags and $13,058.30 before simulation.

## Tests

Use Node 24. The verification script regenerates the sample JSON and reconciliation report. Browser suites use Playwright and a local HTTPS fixture intercepted inside the browser. No public service is contacted. Use a Playwright Chromium installation or set CHROMIUM to a local executable path.

```sh
node verify.cjs
node import-test.cjs
node diagnosis-test.cjs
node cloud-test.cjs
node gemini-test.cjs
npm install --no-save playwright
npx playwright install chromium
CHANNEL=chromium node browser-test.cjs
node frontend-test.cjs
node integration-test.cjs
```

See [release checks](FRONTEND_REVIEW.md) for coverage and separate live checks.

## Assignment evidence

| Part | Where to check |
|---|---|
| A · Ingestion | Connected data, Import data and Quarantine. Run the same batch twice in verify.cjs. The audit entry retains the original row and its correction. |
| B · Reconciliation | Overview, filters, ranked categories and three-source detail. See schema.js and RECONCILIATION.md for the rules and totals. |
| C · Diagnosis | Briefing & emails. Compare the three largest flags to the timestamps, charges and contracts in the report. The carrier request uses the open invoice balance. |
| D · Handover | CUSTOMER_HANDOVER.md covers priorities, the rollout, both runbooks and day-30 targets. |
| Stretch | Replay, dirty feed with carrier_name, audit actions, captioned video and optional constrained local follow-up selection. |

## Decisions and limits

- A missing scan history creates a zero-dollar review. There is no start time to establish a 48-hour stall. A late promise still counts. Delivery uses the earliest delivery timestamp. Later movement and repeated deliveries need verification.
- SLA amounts round half-up to cents. Bare amounts are USD. A bill may include type=charge. Explicit adjustments and credits are held for Finance review. Do not relabel them as charges. Use Recovery for verified credits. Without a transaction type or service reference, a second invoice is a suspected duplicate.
- The queue marks open delivery gaps for immediate tracing and other balances of $500 or more as high priority. This is a review threshold. Assign a team and save a note to retain ownership. Billing closes at zero balance and can reopen if an earlier invoice changes the charge order.
- The drill withholds up to 12 recent scans inside a SQL savepoint. It compares counts and gross exposure, retries the batch and rolls back exercise data. Audit results persist. Avoid changing the underlying batch between drill steps.

## Limits

No real-time shared ledger, live ERP, direct customer or carrier email, continuous feed monitoring or payment processing. The outage exercise replays saved events. Multi-user deployment needs a server-side ledger, permissions, reconciliation against actual receipts and agreed commercial rules. Use sample records only.

