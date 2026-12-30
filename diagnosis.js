// Prewritten AI summaries are only eligible for an exact evidence match.
const summaries = {
  "SS-1070": [
    "The shipment missed the final depot departure.",
    "The depot missed its last dispatch window. Delivery followed the next day. The invoice matches the contract, so check the service credit with Customer Care.",
  ],
  "SS-1066": [
    "Freight held at the hub for a missing address confirmation.",
    "The hub needs address confirmation. Ask the customer to confirm the address, then request a delivery time. Finance should review the separate rate discrepancy.",
  ],
  "SS-1060": [
    "Truck breakdown. Replacement vehicle booked for the next day.",
    "A breakdown delayed the shipment until the replacement vehicle was available. Check the delivery credit and ask the carrier to justify the extra charge separately.",
  ],
};
function diagnosis(c) {
  const e = evidence(c),
    entry = summaries[c.oid],
    note = humanText(e.note);
  const valid =
    entry &&
    c.kind === "SLA breach" &&
    baseline[c.oid] === e.note &&
    e.scans.some((s) => JSON.parse(s.raw).incident === entry[0]);
  return { note, summary: valid ? entry[1] : "", valid: !!valid };
}
async function localDraft(c, model = globalThis.LanguageModel) {
  const d = diagnosis(c);
  let session;
  try {
    if (!d.valid || !model || (await model.availability()) !== "available")
      return d.note;
    session = await model.create();
    const choices = [
      d.summary,
      JSON.parse(evidence(c).scans.find((s) => JSON.parse(s.raw).incident).raw)
        .incident,
    ];
    const response = (
      await session.prompt(
        "Write a brief incident summary by arranging the following two approved passages in the most useful order for a dispatcher. Copy each passage once, separated by one space.\n" +
          choices.join("\n"),
      )
    ).trim();
    return [choices.join(" "), choices.reverse().join(" ")].includes(response)
      ? response
      : d.note;
  } catch {
    return d.note;
  } finally {
    session?.destroy?.();
  }
}
async function tryLocal(button, id) {
  const c = single("select * from cases where ref=?", [id]);
  const el = button.parentElement.querySelector(".analysis");
  button.disabled = true;
  const result = await Promise.race([
    localDraft(c),
    new Promise((resolve) => setTimeout(() => resolve(null), 6000)),
  ]);
  el.textContent =
    !result || result === diagnosis(c).note
      ? "Local model unavailable or response rejected. Showing verified records below."
      : result;
  button.disabled = false;
}
