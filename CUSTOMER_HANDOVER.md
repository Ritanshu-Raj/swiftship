# SwiftShip Logistics | November operations handover

For the VP of Operations · November 2026 sample data · USD

## Decisions for day one

**Dispatch should call the carriers for six overdue orders.** Start with SS-1066. The hub reported a missing address confirmation. Verify the address with the customer and ask for a new delivery time. Customer Care should give each affected customer a time for the next update.

**Finance should check four second invoices worth $1,650 before payment.** For example, Cobalt billed $540 on both INV-68 and COPY-68 for SS-1068. Check whether a second service was authorised before requesting a credit. Keep the unmatched $456 invoice on hold until the order is identified.

## November exposure

The sample has **$13,058.30 at risk across 48 flags**. One order can have several distinct costs. No recovery is confirmed in the starting data.

| Finding | Flags | Amount | What it means |
|---|---:|---:|---|
| Late or overdue | 19 | $8,201.30 | Estimated service credits on 13 late deliveries and six open orders |
| Billing | 20 | $4,251.00 | $1,650 second bills, $1,431 above rate and $1,170 on cancelled orders |
| Unmatched or conflicting records | 3 | $456.00 | One invoice at face value. Two scans carry no dollar estimate. |
| Tracking silent over 48 hours | 6 | $150.00 | Separate allowance for staff time spent tracing shipments |

Beacon has the largest exposure at $4,697.95. Review its missed departures and open deliveries first. Compare rates as well as dollars before judging carrier performance.

**Planning assumptions.** The sample uses service credits of 10% for Enterprise and 5% for Standard, plus $25 per stalled shipment. At November volumes, preventing 20% of late-delivery costs could avoid **$1,640.26 per month**. Collecting 75% of disputed charges could return **$3,188.25 once**. Validate these assumptions against contracts and finance records. Refund requests may cover the same service credits and are excluded from the total.

## Next 30 days

- **Week 1.** Assign each exception an owner. Review open orders each morning and match receipts to Finance records every Friday. The demo supports investigation and replay. Each browser keeps separate data, so use the team's shared register for actual decisions.
- **Week 2.** Ask IT for read-only order, invoice and tracking access. Finance confirms contract rates, currency conversion, cancellation terms and exceptions to the one-invoice rule.
- **Week 3.** Pilot Beacon alongside the current process. Compare shipment counts and dollar totals daily. Require shared storage, backups and named access before multiple teams enter decisions.
- **Week 4.** Review mismatches, credits and delivery performance. Expand after two matching daily reconciliations and a successful outage drill.

## Proposed operating procedures

**Carrier feed outage.** If an expected update is 30 minutes late, Dispatch records the last reliable scan, lists affected orders and calls the carrier. Flag at-risk promises to Customer Care. Escalate to IT and the carrier lead after one hour. On restoration, replay from the last verified scan, reconcile IDs and counts, check for duplicate charges and log the outcome.

**Quarantine backlog.** At five waiting records or one older than two hours, Data Operations groups failures by source. Verify corrections with the source owner. Replay one record and check its financial impact and audit entry. Stop and contact IT if it fails again. Otherwise replay the rest and reconcile received, accepted, repeated and rejected counts.

## Day 30 review

| Owner | Proposed target | Evidence |
|---|---|---|
| Operations | Reduce the breach rate from 19 of 69 (27.5%) to 22% or less | Weekly comparison of promises and delivery scans |
| Dispatch | Reduce stalled orders from six to two or fewer | Daily tracking report |
| Finance | Verify $3,188.25 in credits and review every duplicate before payment | Unique receipts matched to the ledger |
| Data Operations | No rejected record older than one business day | Daily queue and replay history |

[Dashboard](https://swiftship-lac.vercel.app/) · [Reconciliation details](RECONCILIATION.md)
