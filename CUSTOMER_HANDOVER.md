# SwiftShip Logistics | Operations Handover

**Prepared for:** VP of Operations  
**Review period:** November 2026  
**Reporting currency:** USD  
**Data source:** Synthetic shipment, tracking and billing records

---

## 1. Two decisions for tomorrow morning

**Dispatch should trace six overdue shipments.**

Start with SS-1066. The hub reported that it needed address confirmation on 19 November. Ask Customer Care to verify the address, obtain a revised delivery estimate from the carrier and agree on a time to update the customer.

**Finance should hold four second invoices worth $1,650 for review.**

Cobalt billed $540 twice for SS-1068, under INV-68 and COPY-68. Ask what additional service the second invoice covers. If none was authorised, dispute COPY-68. Keep the separate $456 unmatched invoice on hold until its order is identified.

## 2. November financial exposure

The review matched 72 orders, 266 tracking events and 77 invoices. At 00:00 UTC on 1 December, 19 of 69 active orders had missed their delivery deadline (27.5%). Thirteen arrived late and six still had no confirmed delivery.

| Finding | Exceptions | Financial Exposure |
|---|---:|---:|
| Late or overdue deliveries | 19 | $8,201.30 |
| Billing discrepancies | 20 | $4,251.00 |
| Unmatched or conflicting records | 3 | $456.00 |
| Tracking silent for over 48 hours | 6 | $150.00 |
| **Total** | **48** | **$13,058.30** |

A shipment can incur both a service credit and a separate tracing cost. The sample calculations allow 10% of order value for Enterprise breaches, 5% for Standard and $25 per stalled shipment. Refund requests are excluded to avoid counting the same credit twice.

## 3. Where to intervene

### Delivery performance

SS-1070 missed the final depot departure and arrived a day late. Its $507 invoice matched the contract. The $900 exposure came from the missed delivery promise. Dispatch should flag shipments at risk before the final departure.

SS-1060 illustrates why Finance needs a separate check. A vehicle breakdown delayed delivery, creating $800 in service credit exposure. The carrier invoiced $322 against a contracted rate of $231. The $91 difference is already included in the billing total.

### Billing discrepancies

The $4,251 in billing exposure consists of:

- **$1,650** in second invoices.
- **$1,431** in charges above contracted rates.
- **$1,170** in charges against cancelled shipments.

Finance should verify these charges against the original service agreements before approving payment or requesting credits.

## 4. Savings and recovery opportunity

| Opportunity | Planning assumption | Potential benefit |
|---|---|---:|
| Reduce late-delivery costs | Prevent 20% of current SLA exposure | $1,640.26 per month |
| Recover disputed charges | Collect 75% of flagged billing exposure | $3,188.25 once |

Both figures are planning scenarios based on November volumes. The starting ledger contains **$0 in confirmed recoveries**.

Finance should recognise recovery only after matching a credit receipt to the relevant invoice.

The original $18,000 monthly estimate includes spreadsheet work. Measure staff time on comparable batches before assigning a dollar value to that work.

## 5. The first 30 days

Begin with Beacon, which has the largest exposure at $4,697.95. Compare its breach rate and shipment volume with other carriers before drawing conclusions about overall reliability.

| Timeline | Owner | Recommended action |
|---|---|---|
| Day 1 | Dispatch and Finance | Trace the six open deliveries and review disputed invoices before payment. |
| Week 1 | Operations | Assign an owner to every open case. Review overdue orders each morning and record the next customer update. |
| Week 2 | IT and Finance | Obtain read-only access to order, tracking and billing systems. Confirm rates, currency rules, cancellation terms and service credits. |
| Week 3 | Operations and IT | Run Beacon alongside the current process. Compare daily counts and financial totals, investigate differences and measure staff time. |
| Week 4 | Operations Lead | Review verified credits, unresolved cases and delivery performance. Expand after totals agree and the team completes an outage drill. |

### What the team can use today

The current workspace supports file imports, shipment investigation, correction and replay, dispute management, credit matching and audit history.

Password-protected cloud backup allows authorised operators to save and restore a workspace across browsers. Synchronisation is manual. Test emails are restricted to the configured inbox.

Live system connections, individual user permissions and shared operational records are required before wider deployment.

## 6. Operational runbooks

### When a carrier feed stops

1. After 30 minutes without an expected update, record the last reliable scan and identify affected shipments, including orders with no tracking records.
2. Contact carrier dispatch to confirm shipment locations and revised delivery estimates.
3. Alert Customer Care to delivery commitments at risk.
4. Escalate to IT and the carrier lead if the interruption exceeds one hour.
5. When the feed returns, replay missing records from the last reliable scan.
6. Compare event IDs, record counts and financial exposure before and after replay.
7. Investigate unexplained differences and record the outcome in the audit log.

### When quarantined records accumulate

Start a review when five records are waiting or the oldest unresolved record exceeds two hours.

1. Group rejected records by source and failure reason.
2. Verify corrections with the original source owner.
3. Correct and replay one record before processing the remaining queue.
4. Confirm successful ingestion, financial recalculation and the corresponding audit entry.
5. Escalate repeated failures to IT.
6. Reconcile received, accepted, duplicate and rejected record counts before closing the backlog.

These thresholds are proposed operating procedures and should be reviewed after the initial pilot.

## 7. Day 30 scorecard

| Performance measure | November baseline | Proposed target |
|---|---:|---:|
| SLA breach rate | 27.5% | 22% or lower |
| Stalled shipments | 6 | 2 or fewer |
| Verified billing credits | $0.00 | $3,188.25 |
| Suspected duplicate invoices reviewed before payment | Unmeasured | 100% |
| Quarantined records older than one business day | Unmeasured | Zero |

Operations should review delivery performance every week. Finance should reconcile recorded credits against supporting documents each Friday.

At the end of 30 days, the decision to expand should depend on three outcomes: fewer missed delivery commitments, fewer incorrect payments and credits that Finance can verify.

---

## Supporting Resources

- [Operations Dashboard](https://swiftship-lac.vercel.app/workspace)
- [Financial Reconciliation Report](RECONCILIATION.md)
- [Project Repository](https://github.com/Ritanshu-Raj/swiftship)
