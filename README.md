# SwiftShip | Shipment risk

[Public repository](https://github.com/Ritanshu-Raj/swiftship) · [Public dashboard](https://swiftship-lac.vercel.app/)

**[Watch the captioned customer walkthrough](walkthrough.webm)** · [Open the handover draft](CUSTOMER_HANDOVER.md)

The video follows one late delivery, a duplicate bill and a damaged invoice through correction and review. Download the WebM if GitHub shows a file preview instead of a player. Use Quick tour to try the same cases.

Each visitor works with a separate local database. Refresh keeps changes in the same browser profile. Reset demo asks for confirmation before it clears the local history.

[Open the demo](https://swiftship-lac.vercel.app/) · [Review the evidence](RECONCILIATION.md)

A carrier can bill exactly the agreed rate and still leave a shipment at risk. Open **SS-1070** in Quick tour. The invoice matches the $507 contract. The shipment missed its departure, and delivery came a day late. The $900 exposure comes from the service agreement.

## November at a glance

| What happened | Flags | Exposure |
|---|---:|---:|
| Delivery deadline missed | 19 | $8,201.30 |
| Billing discrepancy | 20 | $4,251.00 |
| Missing order or conflicting scans | 3 | $456.00 |
| Tracking silent for over 48 hours | 6 | $150.00 |
| **Total** | **48** | **$13,058.30** |

A shipment can appear more than once. For instance, SS-1066 has a late delivery, a silence in tracking and an invoice above contract. Each represents a different cost. Gross exposure is the amount to investigate. Finance still needs to confirm any recovery.

![November dashboard](dashboard.png)

## How the records fit together

```mermaid
flowchart TD
    A[ERP orders] --> V[Validate and normalize]
    B[Tracking events] --> V
    C[Invoice ledger] --> V
    V -->|Invalid or conflicting ID| Q[Quarantine with reason]
    Q -->|Correct and replay| V
    V -->|New ID| D[(SQLite)]
    V -->|Exact repeat| S[Skip and count]
    D --> T[Timeline and ledger views]
    T --> R[Reconciliation by order ID]
    R --> E[Evidence and ranked cases]
    E --> W[Review and confirm credits]
    W --> L[Local audit log]
    L --> F[Recovery report]
```

## Why these choices

A fixed clock makes the same shipment reproducible in an interview. The seeded generator varies account names, scan times, rates, invoices and delays. Raw JSON stays attached to each record so a reviewer can check exactly what came in.

SQLite runs on the reviewer's machine. This keeps a public demo isolated from other visitors. This release uses a new local storage key for the revised fixtures. Older demo actions stay in the previous key. If the saved database cannot be read, the app shows a warning and starts with clean data. The next saved action replaces the unreadable copy.

Before a real rollout, agree on credit rules with Finance, ingest authenticated feeds into shared storage, add role-based approvals and persist immutable credit receipts. Each partial or full credit has a unique reference and a fixed amount. Browser storage can still be edited or cleared by the user.

## Action desk

Open Action desk to compare the workload for Finance, Dispatch, Customer Care and Data Operations. Try the two sliders. At November volumes, preventing 20% of SLA costs and collecting 75% of outstanding charges gives a $4,828.51 scenario before credits. SQL rounds the two components separately. The first component is an avoided future cost and the second is a potential one-time collection. Do not report this sum as recurring savings.

The outage drill uses saved tracking data. Choose a carrier, simulate an interruption and follow the dispatch checklist. Restore to replay the original valid scans. The existing IDs should all be skipped. The drill writes to Audit log.

Three synthetic refund requests in schema.js cover an eligible claim, a request above the allowance and an unknown order. They are compared against the current order and SLA views. The requested amounts never increase gross exposure. No real refund is issued.

## Run locally

Open **index.html** in a modern browser. The app runs locally from files, with no server, build, login or API key. For Vercel use this folder as the root with the Other preset and no build command. Keep vendor/ next to index.html.

[November figures, diagnoses and email drafts](RECONCILIATION.md) · [Seed exports](data/)

## Demo

1. Start at the November baseline. Click SS-1070 and compare the promised day, carrier incident, delivery scan and invoice. The freight charge matches the contract. The exposure comes from late delivery.
2. Filter to Cobalt, Enterprise and Billing overcharge. Open SS-1068 to compare INV-68 with COPY-68. Approve Dispute and check Audit log. Actions record decisions locally. They never contact carriers or change the gross historical total.
3. Click Simulate dirty feed. Each click adds a new order using carrier_name, two identical webhooks, a valid invoice and a malformed one. The pipeline accepts three rows, skips one repeat and holds one bill.
4. In Quarantine, edit the newest bill. Replay unchanged to see validation, then replace $? with 220 USD and replay. The second invoice now appears as a duplicate shipment charge. Reload to verify persistence. Reset demo restores the original month.
5. Open Briefing & emails for the three largest individual risks and both messages. This view covers every carrier regardless of the Overview filters.

## Rules and assumptions

All records are synthetic. The clock is fixed at 1 December 2026 00:00 UTC. The scenario’s monthly loss estimate is background only. No amount is fitted to it.

- seed.js generates the three JSON feeds. engine.js validates source IDs, dates, status, tier and money. ISO and DD/MM/YYYY promises end at 23:59:59 UTC. All timestamps must fall in November. Exact ID repeats with identical JSON are skipped. Changed content under the same ID is held for review. Unreadable rows retain their source, original JSON and failure reason. Readable unmatched references remain visible exceptions.
- schema.js contains SQLite tables and views. Events sort by timestamp with ID as a tie breaker. The first delivery determines SLA. Later movement contradicts delivery. Active orders exclude cancellations. SLA rate uses all eligible orders in the selected carrier and tier, independent of exception filter. Quarantine is global.
- SQL uses USD cents. The demo fixes EUR 1 at USD 1.10 and rounds to cents. Enterprise late delivery costs 10% of order value and Standard costs 5%, truncated to cents. An active shipment with a scan, no delivery and over 48 hours of silence carries a separate $25 tracing cost. Both can apply because they cover different costs.
- One shipment and one allowed invoice per order. The first bill by time and ID is checked against contract. Excess above a $1 tolerance triggers the entire difference. Cancelled orders and subsequent bills count at full face value. Unmatched invoices count once at face value pending verification. Unmatched and contradictory scans add zero without financial evidence.
- Exposure means potential costs and disputed charges. Actual savings require credits or validated avoided costs. The top fixes group by exception family. Individual cases rank by cents descending, then reference.
- app.js renders the dashboard. SQLite runs via bundled sql.js 1.17.0 with WebAssembly and its license in vendor/. Writes persist in browser local storage, isolated by origin and browser profile. Use one tab. This is a synthetic demo with no shared backend, authentication, actual ERP connection or outbound email. Use synthetic data only.

## Verification

Run `node verify.cjs` with Node 24 to regenerate the JSON snapshots and report, check baseline totals, repeat ingestion, FX, out-of-order events, cancellation, duplicate charges, orphans, contradictions, replay rollback, schema drift and exact thresholds. No install required.

For the optional UI suite, install Chrome and run `npm install --no-save playwright@1.66.1` then `node browser-test.cjs`. It uses a fresh browser profile and writes preview.png. Keep test dependencies out of deployment.

For live debugging, trace a failing row from seed.js through normalize and insert in engine.js to the timeline or ledger view in schema.js. Inspect the resulting cases view and evidence function. A missing ERP link belongs in the exception queue. A malformed timestamp belongs in quarantine.

## Operations review

Open Quick tour to jump straight to a late delivery, duplicate bill or stalled shipment. Click a chart to narrow the queue. Search by invoice or order, then open a row to compare the contract, dated scans and invoices. Source JSON stays available under each panel. Search narrows the table and its CSV only. The KPI cards use the dropdown filters.

For a billing example, search COPY-68. Compare both invoices, approve the dispute and open Recovery. Approval alone leaves outstanding exposure unchanged. Reopen the case, enter a sample credit reference and record $100 of the $540 charge. The remaining balance should be $440. Try the same reference again to verify duplicate protection. Notes and team assignments appear in case history. Reset before a fresh presentation.

Recovery also compares carrier performance. Briefing supports printing and email downloads. Use CSV exports from Overview, Recovery, Audit log or Quarantine. All exports reflect local demo data. No automated messages or remote model calls run.

The browser test covers search, CSV download, the three tour shortcuts, credit validation, persisted activity and all six views at widths from 360 to 1440 pixels.


### Regression checks

Use Node 24 and Chrome for the default browser test. Set CHANNEL to msedge for Edge or firefox for Playwright Firefox. Install the latter with npx playwright install firefox. Tests use a temporary browser profile. The local storage version changed with the credit ledger. Previous local demo history stays separate.

Key regression: a $245 confirmed credit must remain $245 if replaying an earlier bill changes the flagged amount to $450. The $205 difference remains outstanding. The SQL suite also checks reordered JSON keys, replayed corrections, partial receipts, repeated references and contradictory delivery scans.

## Evidence checks

Briefing uses three AI-written summaries bundled with the November demo. Each is shown only if the current SQL evidence matches the reviewed snapshot in baseline.js and the carrier incident matches exactly. Amounts and IDs come from the evidence panel. Any change falls back to the database explanation.

The optional on-device button uses an already available browser language model. It accepts only approved incident text and a checked explanation. No key, model download or remote call is needed. Unsupported browsers, timeouts and rejected responses keep the evidence visible. Run node diagnosis-test.cjs to test matching, changed evidence and model failure paths.
