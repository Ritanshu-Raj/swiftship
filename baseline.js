const baseline = {
  "SS-1070":
    "SS-1070 • Delivered late\nThe carrier recorded delivery after the promised day.\nCarrier report at 2026-11-23T11:56:00Z: The shipment missed the final depot departure.\nPromise 2026-11-23T23:59:59Z • Contract $507.00\nDelivered 2026-11-24T18:14:00Z\nLatest Delivered 2026-11-24T18:14:00Z\nINV-2623-83590 • 2026-11-25T09:00:00Z • Invoiced $507.00\nExposure $900.00",
  "SS-1066":
    "SS-1066 • Still open past deadline\nThe promise expired without a delivery scan. The delay cause needs carrier confirmation.\nCarrier report at 2026-11-19T11:54:00Z: Freight held at the hub for a missing address confirmation.\nPromise 2026-11-19T23:59:59Z • Contract $270.00\nNo delivery recorded as of 2026-12-01T00:00:00Z\nLatest InTransit 2026-11-19T11:54:00Z\nINV-2619-83442 • 2026-11-21T09:00:00Z • Invoiced $473.00\nExposure $860.00",
  "SS-1060":
    "SS-1060 • Delivered late\nThe carrier recorded delivery after the promised day.\nCarrier report at 2026-11-13T11:58:00Z: Truck breakdown. Replacement vehicle booked for the next day.\nPromise 2026-11-13T23:59:59Z • Contract $231.00\nDelivered 2026-11-14T18:38:00Z\nLatest Delivered 2026-11-14T18:38:00Z\nINV-2613-83220 • 2026-11-15T09:00:00Z • Invoiced $322.00\nExposure $800.00",
};

const followUps = {
  "SLA breach": [
    "Ask dispatch for proof of delivery.",
    "Request the carrier’s exception report.",
  ],
  "Stalled shipment": [
    "Request a physical location check.",
    "Check for delayed scan uploads.",
  ],
  "Billing overcharge": [
    "Request an itemised invoice.",
    "Ask Finance to verify service authorisation.",
  ],
  "Orphan or conflict": [
    "Check the source order reference.",
    "Request the original carrier record.",
  ],
};

// Only these non-identifying categories may cross the browser boundary.
const checksByIssue = {
  late: [
    "Compare dispatch time with the promised window.",
    "Request proof of delivery.",
    "Check the carrier incident report.",
  ],
  overdue: [
    "Request a current location from dispatch.",
    "Ask whether delivery scans are delayed.",
    "Verify the delivery address.",
  ],
  silent: [
    "Check the last physical handoff.",
    "Verify that the scan feed is running.",
    "Ask dispatch for an updated ETA.",
  ],
  duplicate: [
    "Compare service references on both invoices.",
    "Check whether a second service was authorised.",
    "Ask for the original charge breakdown.",
  ],
  cancelled: [
    "Compare cancellation and dispatch times.",
    "Check cancellation terms.",
    "Request evidence of any service performed.",
  ],
  rate: [
    "Compare the invoice with the rate card.",
    "Verify currency and rounding.",
    "Request an itemised surcharge breakdown.",
  ],
  missing: [
    "Check the ERP reference.",
    "Verify the carrier feed is complete.",
    "Request the original source record.",
  ],
  conflict: [
    "Compare scan times with proof of delivery.",
    "Verify the event sequence with dispatch.",
    "Check for a repeated webhook.",
  ],
};
function validPlan(issue, plan) {
  return (
    Object.hasOwn(checksByIssue, issue) &&
    Array.isArray(plan) &&
    plan.length === 2 &&
    plan[0] !== plan[1] &&
    plan.every(
      (i) => Number.isInteger(i) && i >= 0 && i < checksByIssue[issue].length,
    )
  );
}
if (typeof module !== "undefined" && module.exports)
  module.exports = { checksByIssue, validPlan };
