# SwiftShip | November shipment review

[Dashboard](https://swiftship-lac.vercel.app/) · [Repository](https://github.com/Ritanshu-Raj/swiftship) · [Customer handover](CUSTOMER_HANDOVER.md) · [Evidence and emails](RECONCILIATION.md)

**[Watch the 2:14 captioned walkthrough](walkthrough.webm)**. Recorded on the previous layout. Action desk now separates recurring savings and one-time collections. Download the WebM if the preview is unavailable.

## Try these cases

1. Open Quick tour and select SS-1070. The $507 bill matches the contract. The $900 exposure comes from late delivery on a $9,000 Enterprise order.
2. Compare INV-68 with COPY-68. Approve a dispute, reopen the case and enter a sample reference for a $100 receipt. Recovery shows $440 left on that $540 charge. The historical gross exposure stays unchanged.
3. Simulate dirty feed. In Quarantine, edit the newest malformed bill. Try replaying unchanged, then enter 220 USD for this exercise. Check Audit log and refresh. The corrected bill is a second charge, so outstanding billing rises by $220.
4. In Action desk, run a carrier drill and restore the saved scans. Reset demo when done. Reset only clears this browser's demo.

![November overview](dashboard.png)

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

seed.js creates the feeds in data/. engine.js validates fields, normalises dates and compares IDs and canonical JSON. schema.js defines the views. app.js and desk.js render the results. The bundled sql.js library runs locally. Each origin and browser profile has separate storage. Use one tab. A stale snapshot or failed write triggers rollback. Damaged storage requires an explicit reset. Export before clearing browser data.

Briefing includes three prewritten AI-assisted explanations, checked against baseline.js. Different evidence uses a database template. The optional browser model can reorder approved text only. No external API or free-form generation is used. Unsupported browsers retain the source evidence.

## Run and deploy

Open index.html directly for a quick demo. For consistent browser storage, serve the folder at a stable HTTP origin. Upload the folder contents with index.html at the repository root. In Vercel import that repository as a static site using Other with no build command or custom output directory. Keep vendor/, data/ and the root scripts together. Check the public link in a private window. Expect 48 flags and $13,058.30 before simulation.

## Tests

With Node 24 run `node verify.cjs` and `node diagnosis-test.cjs`. The first regenerates the synthetic exports and report. For browser tests install Chrome and run `npm install --no-save playwright@1.66.1` then `node browser-test.cjs`. Set CHANNEL to msedge or firefox for other browsers. Install Playwright Firefox first with `npx playwright install firefox`.

## Limits

No shared database, live ERP, actual outbound email, continuous feed monitoring or payment processing. The outage exercise replays saved events. Multi-user deployment needs a server-side ledger, permissions, reconciliation against actual receipts and agreed commercial rules. Use sample records only.
