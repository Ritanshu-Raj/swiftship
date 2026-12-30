function receipts() {
  const list = rows("select * from receipts order by rowid desc");
  page.insertAdjacentHTML(
    "beforeend",
    '<h2 class="gap">Credit receipts</h2><article>' +
      (list
        .map(
          (r) =>
            "<p><b>" +
            esc(r.code) +
            " · " +
            usd(r.cents) +
            "</b> " +
            esc(r.ref) +
            " · " +
            readable(r.posted) +
            "</p>",
        )
        .join("") ||
        "No credits posted. Approve a billing dispute and reopen it to record a receipt.") +
      "</article>",
  );
}
function estimate() {
  const a = Number($("#prevent").value),
    b = Number($("#collect").value);
  $("#forecast").textContent = usd(scenario(a, 0).amount);
  $("#collectable").textContent = usd(scenario(0, b).amount);
  $("#assumption").textContent =
    a + "% of SLA costs avoided and " + b + "% of outstanding bills recovered.";
}
function drill(carrier) {
  const last = single(
    "select action from audit where ref=? and action in ('Feed paused','Feed restored') order by rowid desc",
    [carrier],
  );
  const paused = last.action === "Feed paused";
  const pending = rows(
    "select o.id,t.time from orders o join timeline t on t.oid=o.id and pos=1 where carrier=? and state='Open' and delivered is null order by time",
    [carrier],
  );
  const lastScan = single(
    "select max(time) t from events e join orders o on o.id=e.oid where carrier=?",
    [carrier],
  ).t;
  $("#drill").innerHTML =
    "<h2>" +
    carrier +
    (paused ? " · Simulated outage" : " · Snapshot") +
    "</h2><p>Last scan: " +
    (lastScan ? readable(lastScan) : "No scan") +
    "</p><p>" +
    pending.length +
    " shipments awaiting delivery confirmation: " +
    pending.map((p) => p.id).join(", ") +
    "</p>" +
    (paused
      ? "<ol><li>Call dispatch. Request locations for the orders above.</li><li>Keep the last verified scan. Flag any new promises for manual review.</li><li>Replay the saved carrier batch and check for duplicate IDs.</li></ol>"
      : "") +
    '<button class="primary">' +
    (paused ? "Restore and replay" : "Simulate interruption") +
    "</button>";
  $("#drill button").onclick = () => {
    const result = transaction(() => {
      const orders = new Set(
        seed()
          .orders.filter((o) => o.carrier === carrier)
          .map((o) => o.id),
      );
      const events = seed().events.filter(
        (e) => orders.has(e.order) && e.id !== "EV-BAD",
      );
      const result = paused ? loadBatch({ events }) : null;
      audit(
        carrier,
        paused ? "Feed restored" : "Feed paused",
        result ? JSON.stringify(result) : "Exercise only",
      );
      return result;
    });
    if (!save()) return;
    drill(carrier);
    if (result)
      $("#drill").insertAdjacentHTML(
        "beforeend",
        '<p role="status">Replay complete. ' +
          result.added +
          " added, " +
          result.duplicates +
          " already loaded, " +
          result.held +
          " held.</p>",
      );
  };
}
function desk() {
  const priorities = rows(
    `select kind,sum(risk) amount,count(*) n from cases c where not exists(select 1 from audit a where a.ref=c.ref and action in ('Mark Resolved','Credit confirmed') and a.rowid=(select max(rowid) from audit where ref=c.ref and action!='Save note')) group by kind order by amount desc`,
  );
  const teams = {
    "SLA breach": "Customer care",
    "Billing overcharge": "Finance",
    "Orphan or conflict": "Data operations",
    "Stalled shipment": "Dispatch",
  };
  page.innerHTML = `<h1>Action desk</h1><p>Open cases only. Choose a category to see its full history, including closed cases.</p>
 <div class="grid teams">${priorities.map((p) => `<article><small>${teams[p.kind]} · ${p.n} cases</small><h2>${usd(p.amount)}</h2><button onclick="filters={carrier:'',tier:'',kind:'${p.kind}'};show('Overview')">${p.kind} →</button></article>`).join("") || "All cases closed."}</div>
 <section class="analytics"><article><h2>What could we save?</h2><small>Scenario only · no credit posted</small><div class="projections"><div>Monthly costs avoided<b id="forecast"></b></div><div>One-time collection<b id="collectable"></b></div></div><p id="assumption" aria-live="polite"></p>
 <label>Prevent late delivery costs<input type="range" min="0" max="100" value="20" id="prevent" oninput="estimate()"></label>
 <label>Collect outstanding charges<input type="range" min="0" max="100" value="75" id="collect" oninput="estimate()"></label></article>
 <article><h2>Carrier outage drill</h2><p>Practice with saved scans. No external service is connected.</p><select aria-label="Carrier for drill" onchange="drill(this.value)"><option>Beacon</option><option>Atlas</option><option>Cobalt</option></select><div id="drill"></div></article></section>
 <h2>Customer refund requests</h2><p>Compare each request with the SLA allowance before issuing a credit. Requests are excluded from gross exposure to avoid counting the same loss twice.</p>
 <div class="grid">${rows("select * from refunds")
   .map(
     (r) =>
       `<article><small>${r.id} · ${r.oid}</small><h2>${r.decision}</h2>Requested ${usd(r.requested)}<p>Allowance: ${r.allowance == null ? "Unverified" : usd(r.allowance)}</p><button onclick="clearFilters();$('.queue input').value='${r.oid}';searchQueue('${r.oid}');$('#queue').scrollIntoView()">Review ${r.oid}</button></article>`,
   )
   .join("")}</div>`;
  page.insertAdjacentHTML(
    "beforeend",
    `<article><h2>Spreadsheet workload</h2>
 <p>The $18,000 monthly estimate in the brief includes manual work. Our exposure calculation excludes it. Compare staff time for the same batch before and after reconciliation. Exclude tracing work already counted elsewhere.</p>
 <form id="effort"><div class="fields"><label>Manual minutes<input name="before" required type="number" min="0" max="100000" step="1"></label><label>Minutes using SwiftShip<input name="after" required type="number" min="0" max="100000" step="1"></label><label>Hourly cost (USD, optional)<input name="rate" type="number" min="0" max="100000" step=".01"></label></div>
 <button>Compare time</button><p id="comparison" role="status">No time study supplied. Labour savings are unknown.</p></form></article>`,
  );
  $("#effort").oninput = () =>
    ($("#comparison").textContent =
      "Recalculate after entering comparable times.");
  $("#effort").onsubmit = (e) => {
    e.preventDefault();
    const { before, after, rate } = Object.fromEntries(new FormData(e.target));
    const diff = Number(before) - Number(after);
    const cost = rate
      ? usd(
          single("select round(? * ? / 60.0) cents", [
            Math.abs(diff),
            Math.round(Number(rate) * 100),
          ]).cents,
        )
      : null;
    $("#comparison").textContent =
      Math.abs(diff) +
      " minutes " +
      (diff < 0 ? "more" : "saved") +
      " per batch." +
      (cost
        ? " Estimated time value: " + cost + "."
        : " Hourly cost unknown.") +
      " Based on your entries only. Excluded from exposure and recovered credits.";
  };
  estimate();
  drill("Beacon");
}
