# SwiftShip | November operations review
*Working draft for the VP of Operations · Synthetic November 2026 data · USD*

## Where to start

Dispatch should call the six overdue shipments’ carriers today. Finance should challenge the four second invoices before the next payment run. Those four invoices alone account for **$1,650**.

The review found **$13,058.30 at risk** across 48 flags. Missed delivery promises account for $8,201.30. Of 69 active orders, 13 arrived late and six had no delivery scan by month-end. Beacon has the largest overall exposure at $4,697.95. Ask its account manager to review missed departures and outstanding deliveries.

Finance has 20 bills worth checking for **$4,251** in excess charges, including second invoices, above-rate charges and cancelled shipments. Hold the unmatched $456 invoice separately until its order is confirmed. The remaining $150 covers tracing costs. A shipment may incur both a service credit and tracing work.

**Savings opportunity.** At November volumes, avoiding 20% of estimated late-delivery costs would save about **$1,640.26 per month**. Collecting 75% of the disputed November charges would bring back **$3,188.25 once**. These are planning targets. Finance should confirm contract terms and posted credits before counting savings. We have no measured labour savings yet.

## First 30 days

- **Day 1.** Assign the six open deliveries to Dispatch. Start with SS-1066 and verify its address with the customer. Finance should compare INV-68 and COPY-68 before approving payment. Use the dashboard to inspect evidence and prepare messages. Each browser has an independent demo database. Keep the official follow-up list in the team's existing shared system.
- **Days 2–7.** Review open shipments every morning. Finance checks disputes daily and matches credit references to the ledger each Friday. Agree on carrier escalation contacts and service-credit rules.
- **Week 2.** Ask IT for read-only order, invoice and tracking access. Confirm time zones, exchange rates, cancellation rules and which shipments allow multiple charges.
- **Week 3.** Pilot Beacon alongside the current process. Compare daily counts and amounts. Have IT set up shared storage, named access and backups before multiple teams enter decisions.
- **Week 4.** Review discrepancies with Finance and Dispatch. Expand only after two consecutive daily reconciliations match and both teams can recover a failed feed.

## When something breaks

**Carrier feed stops.** If an expected update is 30 minutes late, Dispatch records the last verified scan and lists open orders. Call the carrier for locations and revised delivery times. Tell Customer Care which promises are at risk. Escalate to IT and the carrier lead after one hour. When service returns, replay from the last verified scan, compare event IDs and counts, and confirm that no duplicate charges appeared before closing the incident.

**Rejected records build up.** At five waiting records or any item older than two hours, Data Operations groups them by source and reason. Check originals with the source owner. Correct only verified fields, replay one example and check its order, financial change and audit entry. If it fails again, stop that batch and contact IT. Once verified, replay the rest and reconcile accepted, repeated and held counts.

## Day 30 scorecard

| Owner | Target | Evidence |
|---|---|---|
| Dispatch | Reduce late orders from 27.5% to 22% or less | Weekly delivery timestamps against promises |
| Finance | Confirm $3,188.25 in November credits | Unique receipts matched to posted ledger entries |
| Operations | Reduce stalled shipments from six to two or fewer | End-of-day tracking report |
| Data Operations | No rejected record waits over one business day | Daily queue and replay log |
