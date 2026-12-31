# SwiftShip Logistics | Operations handover

VP of Operations • November 2026 • Synthetic records • USD

## 1. Tomorrow morning

**Dispatch** should trace all six overdue shipments, starting with SS-1066. On 19 November the hub put the freight on hold pending address confirmation. Customer Care should verify the address, get a new delivery estimate from the carrier and agree with the customer when to call back.

**Finance** should challenge the **$203 overcharge on SS-1066**. Invoice INV-2619-83442 lists $473 against a $270 contract. The potential $860 service credit relates to the delay and needs a separate review.

Hold four possible duplicate invoices worth $1,650. Cobalt charged $540 each on INV-68 and COPY-68 for SS-1068. Ask for proof of a second authorised service before paying COPY-68. Keep the unmatched $456 invoice on hold until Finance identifies the order.

## 2. November exposure

The review covered 72 orders, 266 tracking events and 77 invoices. At midnight UTC on 1 December, 19 of 69 active orders had missed their deadline (27.5%). Thirteen arrived late and six still lacked delivery confirmation.

**Gross exposure was $13,058.30 across 48 exceptions.** Late deliveries accounted for $8,201.30. The 20 billing flags totalled $4,251, including the four possible duplicates, $1,431 above contract and $1,170 on cancelled orders. Three unmatched or conflicting records added $456. Six shipments went over 48 hours without a scan, adding $150 in tracing costs.

Estimates allow 10% of order value for Enterprise service credits, 5% for Standard and $25 per trace. A shipment can require both a credit and a trace. Counting refund requests again would inflate the total.

## 3. Where to intervene

Check the departure list before the last truck leaves. SS-1070 missed that departure and arrived a day late, putting $900 at risk despite a correct invoice.

## 4. Savings and recovery

Preventing 20% of November’s delivery exposure would save $1,640.26 monthly at similar volumes. Recovering 75% of disputed charges would return $3,188.25 once. Finance has verified $0 so far. Measure spreadsheet time on comparable batches before relying on the original $18,000 monthly estimate.

## 5. First 30 days

**Week 1.** Assign each case an owner and a time for the next customer update. Review overdue orders every morning. Start with Beacon, which accounts for $4,697.95 in exposure. Compare shipment volumes and breach rates before judging carrier performance.

**Week 2.** IT should obtain read-only access to orders, scans and invoices. Finance should confirm rates, currency rules, cancellation terms and service credits against signed agreements.

**Week 3.** Run Beacon file imports alongside the existing process. Compare counts and dollar totals daily, investigate differences and time both workflows. Test corrections, replay and credit matching. Back up the workspace manually and test restoration in another browser.

**Week 4.** Run an outage drill and review open disputes. Before wider rollout, require matching totals, live connections, individual permissions and shared records. Test emails currently go only to the configured inbox.

## 6. Runbooks for the pilot

**Carrier feed stops.** After 30 minutes without an expected update, log the last good scan. Include orders with no scans in the trace. Confirm locations and estimates with dispatch and alert Customer Care. After an hour, escalate to IT and the carrier lead. On restoration, replay missing events, reconcile IDs, counts and exposure, then log the outcome.

**Rejected records build up.** Act at five records or when the oldest exceeds two hours. Group by source and error. Verify the fix with the source owner and replay one record. Check totals and audit history before replaying the rest. Escalate repeat failures to IT. Reconcile accepted, duplicate and rejected counts against receipts.

## 7. Day 30 targets

Operations should check weekly for a breach rate at or below 22%, at most two stalled shipments and no rejected record older than one business day. Finance should review every suspected duplicate before payment and match credits to invoices each Friday against the $3,188.25 target.

[Dashboard](https://swiftship-lac.vercel.app/workspace) · [Reconciliation](RECONCILIATION.md) · [Repository](https://github.com/Ritanshu-Raj/swiftship)
