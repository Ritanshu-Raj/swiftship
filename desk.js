function receipts() {
  const list = rows("select * from receipts order by rowid desc");
  page.insertAdjacentHTML(
    "beforeend",
    '<h2 class="gap">Credit receipts</h2><button onclick="openCreditLedger()">Import credit ledger</button><article>' +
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
// Exercise the real ingestion code in a savepoint. Only the audit trail persists.
function exercise(carrier, restore, ids) {
  const stats = () =>
    single(
      "select (select count(*) from events) scans,coalesce(sum(risk),0) gross,count(*) filter(where kind='SLA breach') late from cases",
    );
  const before = stats();
  const batch = rows(
    "select e.id,e.raw,e.oid from events e join orders o on o.id=e.oid where carrier=? and state='Open' order by e.time desc,e.id limit 12",
    [carrier],
  );
  const selected = ids
    ? ids.map((id) => single("select id,raw,oid from events where id=?", [id]))
    : batch;
  check(
    selected.length && selected.every((e) => e.raw),
    "No saved batch available. Check the carrier.",
  );
  db.run("savepoint drill");
  try {
    for (const e of selected) db.run("delete from events where id=?", [e.id]);
    const during = stats();
    const missing = rows(
      "select id from orders where carrier=? and state='Open' and not exists(select 1 from events where oid=orders.id)",
      [carrier],
    ).map((o) => o.id);
    const affected = [...new Set([...selected.map((e) => e.oid), ...missing])];
    let report =
      selected.length +
      " scans withheld. Affected: " +
      affected.join(", ") +
      ". No scans: " +
      (missing.join(", ") || "none") +
      ". Portfolio before → interruption: " +
      usd(before.gross) +
      " → " +
      usd(during.gross) +
      ". SLA flags: " +
      before.late +
      " → " +
      during.late +
      ".";
    if (restore) {
      const events = selected.map((e) => JSON.parse(e.raw));
      const first = loadBatch({ events }),
        retry = loadBatch({ events });
      check(
        first.added === events.length &&
          retry.duplicates === events.length &&
          canonical(stats()) === canonical(before),
        "Counts or exposure differ. Review the saved batch.",
      );
      report +=
        " Restored " +
        first.added +
        " scans. Retry skipped " +
        retry.duplicates +
        ". Verified " +
        before.scans +
        " scans and " +
        usd(before.gross) +
        " gross.";
    }
    return { ids: selected.map((e) => e.id), report };
  } finally {
    db.run("rollback to drill;release drill");
  }
}
function drill(carrier) {
  const last = single(
    "select action,detail from audit where ref=? and action in ('Feed paused','Feed restored') order by rowid desc",
    [carrier],
  );
  const paused = last.action === "Feed paused";
  const box = $("#drill");
  const pending = rows(
    "select o.id from orders o left join timeline t on t.oid=o.id and pos=1 where carrier=? and state='Open' and delivered is null order by time",
    [carrier],
  );
  box.innerHTML =
    "<p>Awaiting delivery: " +
    (pending.map((o) => o.id).join(", ") || "none") +
    '</p><p role="status"></p><button class="primary">' +
    (paused ? "Restore and replay" : "Simulate interruption") +
    "</button>";
  let previous;
  try {
    previous = JSON.parse(last.detail);
  } catch {}
  const status = box.querySelector("p[role]");
  status.textContent =
    (paused
      ? "Call dispatch and confirm locations. "
      : previous?.report
        ? "Replay complete. "
        : "") + (previous?.report || "");
  box.querySelector("button").onclick = () => {
    try {
      const result = exercise(carrier, paused, paused ? previous?.ids : null);
      audit(
        carrier,
        paused ? "Feed restored" : "Feed paused",
        JSON.stringify(result),
      );
      if (save()) drill(carrier);
    } catch (e) {
      status.textContent = e.message;
    }
  };
}
function desk() {
  const priorities = rows(
    `select kind,sum(coalesce(outstanding,risk)) amount,count(*) n from workflow where state not in ('Mark Resolved','Credit confirmed') group by kind order by amount desc`,
  );
  const teams = {
    "SLA breach": "Customer care",
    "Billing overcharge": "Finance",
    "Orphan or conflict": "Data operations",
    "Stalled shipment": "Dispatch",
  };
  page.innerHTML = `<h1>Action desk</h1><p>Gross exposure ${usd(single("select sum(risk) n from cases").n)} · Approved balance ${usd(single("select pending from recovery").pending)} · Recorded credits ${usd(single("select recovered from recovery").recovered)}. Open cases below use remaining billing balances. Choose a category to see its full history, including closed cases.</p>
 <div class="grid teams">${priorities.map((p) => `<article><small>${teams[p.kind]} · ${p.n} cases</small><h2>${usd(p.amount)}</h2><button onclick="filters={carrier:'',tier:'',kind:'${p.kind}'};show('Overview')">${p.kind} →</button></article>`).join("") || "All cases closed."}</div>
 <section class="analytics"><article><h2>What could we save?</h2><small>Scenario only · no credit posted</small><div class="projections"><div>Monthly costs avoided<b id="forecast"></b></div><div>One-time collection<b id="collectable"></b></div></div><p id="assumption" aria-live="polite"></p>
 <label>Prevent late delivery costs<input type="range" min="0" max="100" value="20" id="prevent" oninput="estimate()"></label>
 <label>Collect outstanding charges<input type="range" min="0" max="100" value="75" id="collect" oninput="estimate()"></label></article>
 <article><h2>Carrier outage drill</h2><p>Isolated exercise using up to 12 recent scans. The main dashboard stays unchanged. No external service is connected.</p><select aria-label="Carrier for drill" onchange="drill(this.value)"><option>Beacon</option><option>Atlas</option><option>Cobalt</option></select><div id="drill"></div></article></section>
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

function openCreditLedger() {
  openImport();
  const feed = $("#feed");
  feed.value = "credits";
  feed.onchange();
}
