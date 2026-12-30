# SwiftShip | Shipment risk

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

For a billing example, search COPY-68. Compare both invoices, approve the dispute and open Recovery. Approval alone leaves outstanding exposure unchanged. Reopen the case, enter a sample credit reference and confirm full credit only to simulate a posted credit. Recovery counts the full flagged amount once per approved bill. Partial credits and real banking integrations are outside this demo. Notes and team assignments appear in case history. Reset before a fresh presentation.

Recovery also compares carrier performance. Briefing supports printing and email downloads. Use CSV exports from Overview, Recovery, Audit log or Quarantine. All exports reflect local demo data. No automated messages, external tracking requests or AI services run.

The browser test covers search, CSV download, the three tour shortcuts, credit validation, persisted activity and the five views at widths from 360 to 1440 pixels.
