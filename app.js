const $ = (s) => document.querySelector(s),
  page = $("#page"),
  modal = $("dialog"),
  notice = $("#notice");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const key = "swiftship-nov-v4";
let view = "Overview",
  filters = { carrier: "", tier: "", kind: "" },
  cases = [],
  held = [],
  SQL;
let persisted = null,
  blocked = false;
function snapshotText() {
  const data = db.export();
  let str = "";
  for (let i = 0; i < data.length; i += 8192)
    str += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(str);
}
function save(reset = false) {
  try {
    if (blocked && !reset) throw new Error();
    if (localStorage.getItem(key) !== persisted) throw new Error();
    const next = snapshotText();
    localStorage.setItem(key, next);
    persisted = next;
    blocked = false;
    return true;
  } catch {
    db.close();
    db = null;
    if (persisted && !blocked)
      db = new SQL.Database(
        Uint8Array.from(atob(persisted), (c) => c.charCodeAt(0)),
      );
    else fresh();
    upgradeViews();
    show(view);
    notice.textContent = blocked
      ? "Changes blocked. Reset the demo to replace damaged data."
      : "Change rolled back. Reload to check for edits in another tab or free browser storage.";
    return false;
  }
}
function fresh() {
  db?.close();
  db = new SQL.Database();
  db.run(schema);
  db.run("pragma user_version=2");
  transaction(() => loadBatch(seed()));
}
function resetDemo() {
  if (
    !confirm(
      "Restore original data and clear this browser’s demo audit history?",
    )
  )
    return;
  fresh();
  if (save(true)) {
    localStorage.removeItem(key + "-cloud");
    clearFilters();
  }
}
function clearFilters() {
  filters = { carrier: "", tier: "", kind: "" };
  show("Overview");
}
function simulate() {
  const n = single("select count(*)+1 n from audit where action='Simulated'").n;
  const result = transaction(() => {
    const r = loadBatch(dirty(n));
    audit("TEST-" + n, "Simulated", JSON.stringify(r));
    return r;
  });
  clearFilters();
  notice.textContent =
    "TEST-" +
    n +
    " • carrier_name mapped to carrier • " +
    result.added +
    " loaded, " +
    result.duplicates +
    " duplicate skipped, " +
    result.held +
    " quarantined. Review WAIT-" + n + " in Quarantine to simulate the delayed ERP order.";
  save();
}
function retrySample() {
  const counts = transaction(() => {
    const result = loadBatch(seed());
    audit("November sample", "Retried", JSON.stringify(result));
    return result;
  });
  if (!save()) return;
  show("Quarantine");
  notice.textContent = counts.added + " added · " + counts.duplicates +
    " skipped · " + counts.held + " rejected · " + held.length + " currently held";
}
function simulateArrival() {
  const waiting = rows(`select distinct c.oid from cases c join audit a
    on a.ref='TEST-'||substr(c.oid,6) and a.action='Simulated'
    where c.reason='Unmatched invoice' and c.item='WAIT-BILL-'||substr(c.oid,6)
    and c.oid glob 'WAIT-[0-9]*'`);
  if (!waiting.length) return;
  const result = transaction(() => {
    const orders = waiting.map(({oid}) => ({...seed().orders[0], id:oid}));
    const counts = loadBatch({orders});
    audit("Delayed ERP", "Matched", JSON.stringify({...counts, orders:orders.map(o=>o.id)}));
    return counts;
  });
  if (!save()) return;
  clearFilters();
  notice.textContent = result.added + " delayed ERP orders received. Check Audit log and the updated exposure.";
}
function auditDetail(a) {
  if (a.action === "Imported") return esc(importSummary(JSON.parse(a.detail)));
  if (!["Simulated", "Replayed", "Feed restored"].includes(a.action))
    return esc(a.detail);
  try {
    const v = JSON.parse(a.detail);
    if (a.action === "Replayed")
      return (
        esc(v.before.reason) +
        "<details><summary>Before and after</summary><pre>" +
        esc(JSON.stringify(v, null, 2)) +
        "</pre></details>"
      );
    if (v.report) return esc(v.report);
    return [
      v.added + " loaded",
      v.duplicates + " duplicates skipped",
      v.held + " rejected",
    ].join(" · ");
  } catch {
    return esc(a.detail);
  }
}
function show(name) {
  view = name;
  window.scrollTo(0, 0);
  notice.textContent = "";
  document
    .querySelectorAll("nav button")
    .forEach((b, i) =>
      b.classList.toggle(
        "active",
        [
          "Overview",
          "Quarantine",
          "Briefing",
          "Audit",
          "Recovery",
          "Operations",
        ][i] === name,
      ),
    );
  held = rows("select * from quarantine order by rowid desc");
  $("#count").textContent = held.length;
  $("#crumb").textContent = name === "Operations" ? "Action desk" : name;
  $(".sources").innerHTML = ["orders", "events", "bills"]
    .map(
      (t, i) =>
        "<div>" +
        icon(["box", "truck", "bill"][i]) +
        ["ERP orders", "Tracking events", "Invoices"][i] +
        "<b>" +
        single("select count(*) n from " + t).n +
        "</b></div>",
    )
    .join("");
  if (name === "Overview") overview();
  if (name === "Quarantine")
    page.innerHTML =
      "<h1>Quarantine</h1><p>Correct a source record and replay it. Invalid edits leave the original intact.</p>" +
      (held
        .map(
          (q, i) =>
            `<article><div class="row"><h2>${esc(JSON.parse(q.raw).id || "Missing ID")} · ${esc(q.reason)}</h2><button onclick="edit(${i})">Edit & replay</button></div><small>First held · ${q.first_seen ? readable(q.first_seen) : "Unknown (older record)"}</small><details><summary>Original ${q.source} record</summary><pre>${esc(JSON.stringify(JSON.parse(q.raw), null, 2))}</pre></details></article>`,
        )
        .join("") || "All caught up. No records need correction.");
  if (name === "Audit")
    page.innerHTML =
      "<h1>Audit log</h1>" +
      (rows("select * from audit order by rowid desc")
        .map(
          (a) =>
            `<article><b>${esc(a.ref)} · ${esc(a.action)}</b> &nbsp; <small>${readable(a.at)}</small><div class="auditText">${auditDetail(a)}</div></article>`,
        )
        .join("") ||
        "No actions yet. Replay a record or review a dispute to start the history.");
  if (name === "Briefing") briefing();
  if (name === "Operations") desk();
  extras(name);
  if (name === "Audit" || name === "Quarantine") $("h1").insertAdjacentHTML("afterend",batchHistory());
  if (name === "Recovery") receipts();
  document
    .querySelectorAll("nav button")
    .forEach((b) =>
      b.setAttribute(
        "aria-current",
        b.classList.contains("active") ? "page" : "false",
      ),
    );
}
function edit(i) {
  const q = held[i],
    record = JSON.parse(q.raw);
  const names = {
    id: q.source === "credits" ? "Credit reference" : "Record ID",
    invoice: "Invoice ID",
    order: "Order ID",
    amount:
      q.source === "credits"
        ? "Credit amount (USD)"
        : "Invoice amount (USD or EUR)",
    time: "Scan or invoice time (UTC)",
    due: "Promised date",
    status: "Shipment status",
    carrier: "Carrier",
    rate: "Contract rate",
    tier: "Service tier",
    state: "Order status",
    value: "Order value",
    customer: "Customer",
  };
  $("#detail").innerHTML =
    "<h2>Correct " +
    esc(record.id || "missing ID") +
    "</h2><p>" +
    esc(q.reason) +
    '</p><form id="repair"><div class="fields"></div><details><summary>Original JSON</summary><pre>' +
    esc(JSON.stringify(record, null, 2)) +
    '</pre></details><div role="alert" class="error"></div><button class="primary">Replay record</button></form>';
  const required = columns[q.source].filter(
    (k) => k !== "carrier" || !("carrier_name" in record),
  );
  for (const [k, v] of Object.entries({
    ...Object.fromEntries(required.map((k) => [k, ""])),
    ...record,
  })) {
    const label = document.createElement("label");
    label.textContent = names[k] || k;
    const options = {
      carrier: ["Atlas", "Beacon", "Cobalt"],
      tier: ["Standard", "Enterprise"],
      state: ["Open", "Cancelled"],
      status: [
        "PickedUp",
        "InTransit",
        "Delayed",
        "OutForDelivery",
        "Delivered",
      ],
    }[k];
    const el = document.createElement(options ? "select" : "input");
    if (options)
      for (const item of ["", ...options])
        el.add(new Option(item || "Choose a value", item));
    el.name = k;
    el.value = v ?? "";
    el.required = required.includes(k) || k === "carrier_name";
    el.readOnly =
      k === "id" &&
      /^[A-Za-z0-9-]{1,48}$/.test(v || "") &&
      !q.reason.startsWith("ID already");
    if (k === "time") el.placeholder = "2026-11-21T11:00:00Z";
    label.append(el);
    $(".fields").append(label);
  }
  $("#repair").onsubmit = (e) => {
    e.preventDefault();
    correct(i);
  };
  modal.showModal();
}
function correct(i) {
  try {
    const r = Object.fromEntries(
      [...new FormData($("#repair"))].filter(
        ([k, v]) => v !== "" || Object.hasOwn(JSON.parse(held[i].raw), k),
      ),
    );
    const original = JSON.parse(held[i].raw);
    for (const k in r)
      if (typeof original[k] === "number" && String(original[k]) === r[k])
        r[k] = original[k];
    transaction(() => replay(held[i], r));
    modal.close();
    show(view);
    notice.textContent =
      r.id + " reconciled. Open Audit log to verify the replay.";
    save();
  } catch (e) {
    $(".error").textContent = e.message;
  }
}
function select(k, title) {
  return `<select aria-label="${title}" onchange="filters['${k}']=this.value;overview()"><option value="">All ${title}</option>${rows(
    "select distinct " + k + " v from cases order by v",
  )
    .map(
      ({ v }) => `<option ${filters[k] === v ? "selected" : ""}>${v}</option>`,
    )
    .join("")}</select>`;
}
const paths = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  box: "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5",
  mail: "M2 5h20v14H2z M2 6l10 7 10-7",
  history: "M3 4v6h6 M3 10a9 9 0 1 1 2 8 M12 7v5l4 2",
  layers: "M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5",
  date: "M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  hero: "M12 2v20 M17 6H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 7v5l4 2",
  bill: "M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2z M9 10h6 M9 14h4",
  hold: "M12 3 2 20h20L12 3z M12 10v4 M12 17v.2",
  truck:
    "M2 6h12v11H8 M4 17H2V6 M14 9h4l4 5v3h-2 M14 17h2 M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M20 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  arrow: "M9 6l6 6-6 6",
};
function icon(k) {
  return (
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[k] +
    '"/></svg>'
  );
}
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
const colors = {
  "SLA breach": "#068979",
  "Billing overcharge": "#536bd9",
  "Orphan or conflict": "#e89429",
  "Stalled shipment": "#c05d88",
};
function focusChart(key, value) {
  filters[key] = filters[key] === value ? "" : value;
  overview();
}
function analytics(types, carriers, total) {
  let start = 0;
  const arcs = types
    .map(({ label, amount }) => {
      const share = total ? (100 * amount) / total : 0;
      const arc = `<circle cx="60" cy="60" r="48" pathLength="100" stroke="${colors[label]}" stroke-dasharray="${Math.max(0, share - 0.35)} 100" stroke-dashoffset="${-start}" onclick="focusChart('kind','${label}')"><title>${label} · ${usd(amount)}</title></circle>`;
      start += share;
      return arc;
    })
    .join("");
  return `<section class="analytics"><article><div class="row"><h2>Exposure by exception</h2><small>Click to filter</small></div>
<div class="split"><div class="ring"><svg viewBox="0 0 120 120" fill="none" stroke-width="17"><circle cx="60" cy="60" r="48" stroke="#edf1f6"/>${arcs}</svg><span><strong>${cases.length}</strong>Cases</span></div>
<div class="legend">${types.map(({ label, amount }) => `<button onclick="focusChart('kind','${label}')"><i style="background:${colors[label]}"></i>${label}<b>${usd(amount)}</b></button>`).join("") || "No matching data"}</div></div></article>
<article><div class="row"><h2>Carrier exposure</h2><small>USD</small></div>
${carriers.map(({ label, amount }) => `<button class="bar" onclick="focusChart('carrier','${label}')"><span>${label}</span><span class="track"><span style="width:${(100 * amount) / (carriers[0].amount || 1)}%"></span></span><b>${usd(amount)}</b></button>`).join("") || "No matching data"}</article></section>
<details class="fixes"><summary>Top fixes by value</summary>${
    types
      .slice(0, 3)
      .map(
        ({ label, amount }, i) =>
          `<p>${i + 1}. ${fixes[label]} <b>${usd(amount)}</b></p>`,
      )
      .join("") || "No matching data"
  }</details>`;
}
function metric(title, value, sub, css = "") {
  return `<article class="kpi ${css}"><span><i>${icon(css)}</i>${title}</span><b class="metric">${value}</b><small>${sub}</small></article>`;
}
const fixes = {
  "SLA breach": "Contact carriers about overdue orders first",
  "Billing overcharge": "Dispute incorrect bills",
  "Orphan or conflict": "Check unmatched references before payment",
  "Stalled shipment": "Request the last confirmed location",
};
function basis(c, o) {
  if (c.kind === "SLA breach")
    return (
      usd(o.value) +
      " order × " +
      (c.tier === "Enterprise" ? 10 : 5) +
      "% service credit = " +
      usd(c.risk)
    );
  if (c.reason === "Above contract")
    return (
      usd(evidence(c).bill.amount) +
      " billed less " +
      usd(o.rate) +
      " contracted = " +
      usd(c.risk)
    );
  if (c.kind === "Stalled shipment")
    return "More than 48 hours without a scan. Allow $25 for tracing.";
  return c.risk
    ? "Full invoice held for review."
    : "No dollar amount assigned without billing evidence.";
}
function snapshot(types, carriers) {
  const first = types[0],
    lead = carriers[0];
  return `<section class="insight"><div>${first ? "<strong>" + first.label + " · " + usd(first.amount) + "</strong> &nbsp; " + fixes[first.label] + ". " + (lead.label === "Unknown" ? "Unmatched records" : lead.label) + " has the highest exposure in this view (" + usd(lead.amount) + ")." : "No cases match this selection."}</div>
 <details><summary>How risk is calculated</summary><p>The brief estimates $18,000 per month, including spreadsheet work. This sample measures shipment exposure only. No labour hours or rates were provided. The difference is not a measure of labour costs.</p><p>November demo assumptions · USD at 1 Dec 2026, 00:00 UTC</p><ul><li>Late or overdue orders cost 10% of order value for Enterprise and 5% for Standard. Cancelled orders are excluded.</li><li>Above $1 in excess charges, count the full difference. Count a second bill, cancelled shipment charge or unmatched invoice at face value.</li><li>After 48 hours of tracking silence, allow $25 for tracing. This can apply alongside a service credit. Conflicting scans alone add $0.</li><li>€1 = $1.10. Gross exposure stays fixed when credits are posted. See Recovery for confirmed credits.</li></ul></details></section>`;
}
function priorityQueue() {
  const ranked = cases.map((c,i) => {
    const due = c.reason === "Still open past deadline";
    const amount = c.outstanding ?? c.risk;
    const rank = due && c.tier === "Enterprise" ? (amount >= 50000 ? 0 : 1)
      : due ? 2 : amount >= 50000 ? 3 : 4;
    return {c,i,rank,amount};
  }).filter(({c}) => priority(c) !== "Closed")
    .sort((a,b) => a.rank-b.rank || b.amount-a.amount || a.i-b.i);
  const item = ({c,i,amount}) => `<button onclick="inspectCase(${i})">
    <strong>${esc(c.oid)} · ${usd(amount)}</strong>
    <span>${esc(c.tier)} · ${esc(c.reason)}</span>
    <small>${esc(c.owner || "Unassigned")} · ${priority(c)}</small></button>`;
  return `<article id="priority"><h2>Priority queue · ${ranked.length} open</h2>
    <p>Overdue Enterprise orders first, starting at $500+ exposure. Other overdue orders follow, then remaining cases by outstanding value.</p>
    <div class="worklist">${ranked.slice(0,3).map(item).join("") || "No open cases in this selection."}</div>
    ${ranked.length>3 ? `<details><summary>View ${ranked.length-3} more</summary><div class="worklist">${ranked.slice(3).map(item).join("")}</div></details>` : ""}</article>`;
}

function impactPanel(scope,args,totals) {
  const groups = rows(scope + `select kind,sum(risk) gross,sum(risk-applied) net
    from exposure group by kind order by net desc,kind`,args);
  const actions = {
    "SLA breach":["Dispatch","Trace overdue orders and review late deliveries with carriers"],
    "Billing overcharge":["Finance","Verify rates and challenge duplicate or cancelled charges"],
    "Orphan or conflict":["Data Operations","Match unlinked invoices before releasing payment"],
    "Stalled shipment":["Dispatch","Request a location and the next scan time"]
  };
  const {gross,credited,net} = totals;
  const delta = single("select 1800000-coalesce(sum(risk),0) gap from cases").gap;
  const steps = rows(scope + `, amounts as (select kind,sum(risk) value from exposure group by kind)
    select kind,value,sum(value) over(order by value desc,kind) finish from amounts order by value desc,kind`,args);
  function step(name,amount,start,tone) {
    const percent = n => 100*n/(gross || 1);
    return `<div class="fall"><span>${name}</span><div aria-hidden="true"><i style="left:${percent(start)}%;width:${percent(amount)}%;background:${tone}"></i></div><b>${tone==="var(--moss)" && amount?"−":""}${usd(amount)}</b></div>`;
  }
  const metrics = [["Gross exposure",gross],["Recorded credits",credited],["Remaining exposure",net]];
  return `<article id="loss"><div class="row"><h2>Financial impact</h2><small>Current filters · USD · ${totals.orders} order references</small></div>
    <div class="impactTotals">${metrics.map(([label,value])=>`<div>${label}<strong>${usd(value)}</strong></div>`).join("")}</div>
    <div class="impactBody"><section><h3>Loss waterfall</h3>
    ${steps.map(s=>step(s.kind,s.value,s.finish-s.value,colors[s.kind])).join("")}
    ${step("Gross",gross,0,"var(--evergreen)")}${step("Credits",credited,net,"var(--moss)")}${step("Remaining",net,0,"var(--forest)")}
    </section><section><h3>Top 3 fixes by remaining exposure</h3>
    ${groups.filter(g=>g.net>0).slice(0,3).map(({kind,net},i)=>`<button class="nextFix" onclick="focusChart('kind','${kind}')"><strong>${i+1}. ${actions[kind][0]} · ${usd(net)}</strong><span>${actions[kind][1]} →</span></button>`).join("") || "No remaining dollar exposure."}
    </section></div>
    <p class="benchmark"><strong>$18,000 monthly estimate · All feeds</strong><br>
    November gross exposure is ${usd(1800000-delta)}, ${delta===0?"equal to the estimate":usd(Math.abs(delta))+(delta>0?" below":" above")+" the estimate"}. The estimate includes spreadsheet work. The difference is unexplained and cannot be booked as labour cost or savings. Actual losses require Finance verification.</p>`;
}

// Historical counts come from durable audit entries. Never infer a missing replay outcome.
function batchHistory() {
  const log = rows("select rowid, * from audit where action in ('Simulated','Imported','Retried','Matched','Replayed') order by rowid desc");
  const entries = log.map(a=>{
    let v;
    try { v=JSON.parse(a.detail); } catch { v={}; }
    if (a.action==="Matched" && !Number.isInteger(v.added)) {
      const count=a.detail.split(", ").filter(Boolean).length;
      v={added:count,duplicates:0,held:0};
    }
    const counts=[v.added,v.duplicates,v.held];
    const total=counts.every(Number.isInteger) ? counts.reduce((s,n)=>s+n,0) : 1;
    return [a.action+" · "+a.ref,readable(a.at),v.received??total,...counts];
  });
  entries.push(["November sample","Initial load",...initialCounts()]);
  return `<section class="batchHistory"><h2>Batch ingestion history</h2>
    <p>Committed batches only. Retries count each submission. A dash indicates an older correction without a recorded outcome.</p>
    <div class="batchScroll"><div class="batchLine"><b>Batch · UTC</b><b>Received</b><b>Accepted</b><b>Duplicates</b><b>Rejected</b></div>
    ${entries.map(([label,at,...nums])=>`<div class="batchLine"><span>${esc(label)}<small>${esc(at)}</small></span>${nums.map(n=>`<b>${n??"—"}</b>`).join("")}</div>`).join("")}</div></section>`;
}
let originalCounts;
function initialCounts() {
  if (!originalCounts) {
    const prior=db;
    try {
      db=new SQL.Database();
      db.run(schema);
      const batch=seed(), r=loadBatch(batch);
      originalCounts=[Object.values(batch).flat().length,r.added,r.duplicates,r.held];
    } finally {
      if (db!==prior) db.close();
      db=prior;
    }
  }
  return originalCounts;
}

function lossBreakdown(where, args) {
  // Aggregate receipts once per case before joining. Keep all amounts in cents.
  const scope = `with selected as (select * from cases ${where}),
    credits as (select ref,sum(cents) paid from receipts group by ref),
    exposure as (select s.*,case when kind='Billing overcharge'
      then min(risk,coalesce(paid,0)) else 0 end applied
      from selected s left join credits using(ref)) `;
  const totals = single(scope + `select coalesce(sum(risk),0) gross,
    coalesce(sum(applied),0) credited,coalesce(sum(risk-applied),0) net,
    count(distinct oid) orders from exposure`, args);
  const lines = rows(scope + `select reason,count(*) n,sum(risk) amount
    from exposure group by reason order by amount desc, reason`, args);
  const labels = {
    "Delivered late":"Estimated credits for late deliveries",
    "Still open past deadline":"Estimated credits for overdue orders",
    "Above contract":"Charges above contract",
    "Cancelled shipment":"Charges on cancelled orders",
    "Second bill for one shipment":"Possible duplicate charges",
    "No scan for over 48 hours":"Estimated tracing cost",
    "Unmatched invoice":"Unmatched invoices under review"
  };
  return impactPanel(scope,args,totals) + `<details><summary>Loss calculation by reason</summary>
    ${lines.map(r=>`<div class="row"><span>${esc(labels[r.reason] || r.reason)} (${r.n})</span><strong>${usd(r.amount)}</strong></div>`).join("") || "<p>No matching exceptions.</p>"}
    <hr><p>Gross exposure ${usd(totals.gross)} − recorded billing credits ${usd(totals.credited)} = <strong>${usd(totals.net)} remaining</strong></p>
    <p>Actual loss is unconfirmed. Finance must verify penalties paid, disputed invoices and staff costs. Approvals alone do not reduce exposure. Refund claims may overlap with SLA credits and are excluded.</p>
    <p>The $18,000 monthly estimate includes spreadsheet work. Use Action desk to estimate labour separately from measured time.</p>
    </details></article>`;
}
function overview() {
  const { carrier, tier, kind } = filters,
    args = [carrier, carrier, tier, tier],
    scope = " where (?='' or carrier=?) and (?='' or tier=?)";
  const all = [...args, kind, kind],
    where = scope + " and (?='' or kind=?)";
  invoiceIndex = new Map(
    rows("select oid,group_concat(id,' ') ids from bills group by oid").map(
      (r) => [r.oid, r.ids],
    ),
  );
  cases = rows(
    "select * from workflow" + where + " order by risk desc,ref",
    all,
  );
  const stats = single(
    "select coalesce(sum(risk),0) total,count(*) filter(where kind='Billing overcharge') bills,coalesce(sum(risk) filter(where kind='Billing overcharge'),0) excess from cases" +
      where,
    all,
  );
  const n = single(
    "select count(*) n from orders" + scope + " and state='Open'",
    args,
  ).n;
  const breaches = single(
    "select count(*) n from cases" + scope + " and kind='SLA breach'",
    args,
  ).n;
  function chart(k) {
    const data = rows(
      "select " +
        k +
        " label,sum(risk) amount from cases" +
        where +
        " group by " +
        k +
        " order by amount desc,label",
      all,
    );
    return data;
  }
  page.innerHTML = `<div class="row title"><h1>Shipment risk</h1><small>1 Dec 2026 · 00:00 UTC</small><div class="filters">${select("carrier", "carriers")}${select("tier", "tiers")}${select("kind", "exceptions")}<button onclick="clearFilters()">Clear</button></div></div>
<a class="jump" href="#queue">View exceptions ↓</a><div class="grid">${metric("Total at risk", usd(stats.total), cases.length + " exceptions · gross", "hero")}${metric("SLA breach rate", n ? ((100 * breaches) / n).toFixed(1) + "%" : "—", breaches + " of " + n + " active orders · all types", "clock")}${metric("Overcharges found", stats.bills, usd(stats.excess) + " in flagged charges", "bill")}${metric("Quarantined records", held.length, "Across all feeds · unfiltered", "hold")}</div>
${lossBreakdown(where, all)}${snapshot(chart("kind"), chart("carrier"))}${analytics(chart("kind"), chart("carrier"), stats.total)}
${priorityQueue()}<article class="queue" id="queue"><div class="row"><h2>Exceptions <span>${cases.length}</span></h2><input aria-label="Search cases" placeholder="Order or invoice ID" oninput="searchQueue(this.value)"><button onclick="exportCases()">Export CSV</button></div><p id="empty" hidden>No matching order or invoice.</p>
<table><thead><tr><th>Order</th><th>Exception</th><th>Carrier</th><th>Tier</th><th>Workflow</th><th>At risk ↓</th></tr></thead><tbody>${cases.map((c, i) => `<tr onclick="inspectCase(${i})"><td><button>${c.oid}</button></td><td><em style="--tone:${colors[c.kind]}">${c.kind}</em></td><td>${c.carrier}</td><td>${c.tier}</td><td><span class="state">${{ "Mark Resolved": "Resolved", "Approve Dispute": "Approved", Escalate: "Escalated" }[c.state] || c.state}</span><br><small>${esc(c.owner || "Unassigned")} · ${priority(c)}</small></td><td><b>${usd(c.risk)}</b> ${icon("arrow")}</td></tr>`).join("")}</tbody></table>${cases.length ? "" : "No matching exceptions. Clear filters to see all."}</article>`;
}
function download(name, body) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([body], { type: "text/plain;charset=utf-8" }),
  );
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function csv(name, data) {
  if (!data.length) {
    notice.textContent = "No rows to export.";
    return;
  }
  const line = (values) =>
    values
      .map(
        (v) =>
          '"' +
          String(v)
            .replace(/^[=+@-]/, "'$&")
            .replaceAll('"', '""') +
          '"',
      )
      .join(",");
  download(
    name + ".csv",
    [
      line(Object.keys(data[0])),
      ...data.map((r) => line(Object.values(r))),
    ].join("\r\n"),
  );
}
let invoiceIndex;
function searchQueue(q) {
  let visible = 0;
  document.querySelectorAll("tbody tr").forEach((tr, i) => {
    const c = cases[i];
    const hit = [c.oid, c.item, invoiceIndex.get(c.oid) || ""]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase());
    tr.hidden = !hit;
    if (hit) visible++;
  });
  $(".queue h2 span").textContent = visible;
  $("#empty").hidden = visible > 0;
}
function exportCases() {
  csv(
    "exceptions",
    cases
      .filter((c, i) => !document.querySelectorAll("tbody tr")[i].hidden)
      .map(({ risk, ...c }) => ({ ...c, exposure_usd: usd(risk) })),
  );
}
function priority(c) {
  if (c.state === "Mark Resolved" || c.outstanding === 0) return "Closed";
  if (
    c.kind === "Stalled shipment" ||
    c.reason === "Still open past deadline" ||
    c.reason === "No tracking records"
  )
    return "Trace now";
  return (c.outstanding ?? c.risk) >= 50000 ? "High · $500+" : "Review";
}
function inspectCase(i) {
  const c = cases[i],
    { order, scans, bills, note } = evidence(c);
  const history = rows("select * from audit where ref=? order by rowid desc", [
    c.ref,
  ]);
  const balance = single("select * from balances where ref=?", [c.ref]);
  const credited = balance.outstanding === 0;
  const next = {
    "SLA breach":
      "Verify the delivery time with the carrier and update the customer.",
    "Billing overcharge":
      "Request a credit or supporting documents before payment.",
    "Stalled shipment":
      "Call dispatch for the last known location and a new delivery estimate.",
    "Orphan or conflict":
      "Check the order reference and request proof before releasing payment.",
  };
  function panel(title, records, body) {
    return (
      "<article><h2>" +
      title +
      "</h2>" +
      (records.length
        ? body +
          "<details><summary>Source JSON</summary><pre>" +
          esc(
            JSON.stringify(
              records.map((r) => JSON.parse(r.raw)),
              null,
              2,
            ),
          ) +
          "</pre></details>"
        : "No matching records") +
      "</article>"
    );
  }
  const erp = order.raw
    ? "<strong>" +
      esc(JSON.parse(order.raw).customer || "Customer unlisted") +
      "<br>" +
      order.carrier +
      " · " +
      order.tier +
      "</strong><p>" +
      order.state +
      " · " +
      usd(order.value) +
      " order</p>Promised by<br>" +
      readable(order.due) +
      "<p>Contract <b>" +
      usd(order.rate) +
      "</b></p>"
    : "";
  const timeline = scans
    .map(
      (s) =>
        '<div class="scan"><b>' +
        s.status +
        "</b><br><small>" +
        readable(s.time) +
        "</small><br>" +
        esc(JSON.parse(s.raw).incident || "") +
        "</div>",
    )
    .join("");
  const invoices = bills
    .map(
      (b) =>
        "<p><strong>" +
        b.id +
        " · " +
        usd(b.amount) +
        "</strong><br>" +
        readable(b.time) +
        "</p>",
    )
    .join("");
  $("#detail").innerHTML =
    `<h2>${c.oid} / ${c.kind}</h2><h1>${usd(c.risk)} at risk</h1>
 <strong>${esc(c.reason)}</strong> · ${esc(note.split("\n").find((line) => line.startsWith("Carrier report")) ? humanText(note.split("\n").find((line) => line.startsWith("Carrier report"))) : note.split("\n")[1])}<p class="math">${basis(c, order)}</p><p>${next[c.kind]}</p>
 <div class="grid">${panel("Order", order.raw ? [order] : [], erp)}${panel("Tracking · UTC", scans, timeline)}${panel("Billing", bills, invoices)}</div>
 <p class="analysis">${esc(diagnosis(c).summary)}</p><button onclick="tryLocal(this,'${c.ref}')">Suggest a follow-up on device</button> <button onclick="askGemini(this,'${c.ref}')" title="Sends issue category and evidence availability only">Prioritise checks with Gemini</button><p class="plan" role="status"></p>
<div class="row"><input id="owner" aria-label="Assigned team" placeholder="Assigned team" maxlength="60"><input id="notes" aria-label="Case notes" placeholder="Notes or credit reference" maxlength="180"></div>
  ${c.state === "Review required" ? "<p role='alert'>Approval needs review. Compare the current evidence with the prior approval below. Existing credits are retained.</p>" : ""}
  ${balance.outstanding > 0 ? "<p>Billing closes when the balance reaches zero.</p>" : ""}
  ${balance.paid ? "<p>Posted credits: " + usd(balance.paid) + " · Remaining: " + usd(balance.outstanding) + "</p>" : ""}
 <div class="row controls">${actions
   .slice(0, 4)
   .map((a, j) =>
     (j === 0 &&
       (credited || balance.approved || c.kind !== "Billing overcharge")) ||
     (j === 1 &&
       (balance.outstanding != null || c.state === "Mark Resolved")) ||
     (j === 2 && (credited || c.state === "Escalate"))
       ? ""
       : `<button onclick="act(${i},${j})">${a}</button>`,
   )
   .join("")}
 ${c.kind === "Billing overcharge" && !credited && balance.approved ? `<label>Credit in USD · ${usd(balance.outstanding)} left <input id="credit" type="number" min="0.01" step="0.01" value="${(balance.outstanding / 100).toFixed(2)}"></label><button class="primary" onclick="act(${i},4)">Record credit</button>` : ""}</div>
 <div class="error" role="alert"></div>
 ${history.map((a) => "<p>" + esc(a.action) + " · " + a.at + "<br>" + esc(a.detail) + "</p>").join("")}`;
  $("#owner").value = c.owner || "";
  modal.showModal();
}
const actions = [
  "Approve Dispute",
  "Mark Resolved",
  "Escalate",
  "Save note",
  "Credit confirmed",
];
function act(i, j) {
  const c = cases[i],
    note = $("#notes").value.trim(),
    owner = $("#owner").value.trim();
  if (j === 4) {
    try {
      check(note, "Enter the credit reference first.");
      const amount = money($("#credit").value);
      if (!confirm("Record " + usd(amount) + " received for " + c.item + "?"))
        return;
      postCredit(c.ref, note, amount);
    } catch (e) {
      $(".error").textContent = e.message;
      return;
    }
  } else {
    if (j === 3 && !note && owner === (c.owner || "")) {
      $(".error").textContent = "Change the owner or enter a note.";
      return;
    }
    audit(c.ref, actions[j], [note, c.reason].filter(Boolean).join(" · "));
  }
  if (owner !== (c.owner || "")) {
    db.run("insert or replace into assignments values(?,?)", [c.ref, owner]);
    db.run(
      "update audit set detail=detail||? where rowid=(select max(rowid) from audit where ref=?)",
      [" · Assigned: " + (owner || "unassigned"), c.ref],
    );
  }
  modal.close();
  show(view);
  notice.textContent =
    "Saved for " + c.oid + " in this browser. No email sent.";
  save();
}
function portfolio() {
  const r = single("select * from recovery");
  const carriers =
    rows(`with performance as (select carrier,count(*) orders, round(avg(case when delivered<=due then 100.0 else 0 end),1) ontime,round(avg(case when delivered>due then 24*(julianday(delivered)-julianday(due)) end),1) late from orders left join timeline t on orders.id=t.oid and pos=1 where state='Open' group by carrier)
 select carrier,orders,ontime,late,(select count(*) from cases c where c.carrier=p.carrier and kind='Stalled shipment') stalled,(select count(*) from cases c where c.carrier=p.carrier and kind='Billing overcharge') bills,(select sum(risk) from cases c where c.carrier=p.carrier) risk from performance p order by risk desc`);
  page.innerHTML = `<h1>Billing recovery</h1><p>All carriers. Approval means a dispute is open. Only recorded receipts reduce the balance. No bank or carrier is connected.</p><div class="grid">${metric("Flagged", usd(r.gross), "All overcharges", "hero")}${metric("Approved disputes", usd(r.pending), "Waiting for credit", "clock")}${metric("Recorded credits", usd(r.recovered), (r.pct || 0) + "% of flagged charges", "bill")}${metric("Outstanding", usd(r.remaining), "Includes unapproved cases", "hold")}</div>
 <h2>Carrier performance</h2><p>On-time rate includes overdue open orders. Delay averages cover late deliveries only.</p>
 <div class="grid">${carriers.map((c) => `<article><h2>${c.carrier}</h2><strong>${usd(c.risk || 0)} gross exposure</strong><p>${c.orders} active orders · ${c.ontime}% on time</p><p>Mean delay · ${c.late == null ? "—" : c.late + " hours"}</p><p>${c.bills} billing flags · ${c.stalled} stalled</p><button onclick="filters={carrier:'${c.carrier}',kind:'',tier:''};show('Overview')">Review cases →</button></article>`).join("")}</div><button id="exportCarriers">Export carriers</button>`;
  $("#exportCarriers").onclick = () =>
    csv(
      "carriers",
      carriers.map(({ risk, ...c }) => ({ ...c, gross_usd: usd(risk || 0) })),
    );
}
function extras(name) {
  if (name === "Recovery") portfolio();
  if (name === "Audit" || name === "Quarantine") {
    const data =
      name === "Audit" ? rows("select * from audit order by rowid desc") : held;
    $("h1").insertAdjacentHTML(
      "afterend",
      '<button id="exportRows">Export CSV</button>',
    );
    $("#exportRows").onclick = () => csv(name, data);
  }
  if (name === "Quarantine") {
    const waiting = rows("select oid from cases where reason='Unmatched invoice' and item like 'WAIT-BILL-%'");
    page.insertAdjacentHTML("beforeend", '<article><h2>Batch checks</h2><button onclick="retrySample()">Re-run November sample</button>' +
      (waiting.length ? '<p>Valid unmatched records stay in reconciliation. Simulated orders awaiting ERP · ' +
        esc(waiting.map(r => r.oid).join(", ")) + '</p><button onclick="simulateArrival()">Receive delayed ERP orders</button>' : "") + '</article>');
    const feed = seed(),
      summary = Object.entries(feed).map(
        ([source, list]) =>
          source +
          " · " +
          list.length +
          " received / " +
          single("select count(*) n from " + source).n +
          " currently loaded",
      );
    $("h1").insertAdjacentHTML(
      "afterend",
      '<p>Sample inputs / current database including imports</p><div class="row">' +
        summary.map((s) => "<strong>" + s + "</strong>").join("") +
        "</div><p>Original batch had three repeated IDs. Simulation and replay history is in the audit log.</p>",
    );
  }
  if (name === "Briefing") {
    const lead = single(
      "select carrier,sum(risk) total from cases group by carrier order by total desc limit 1",
    );
    const total = single("select sum(risk) amount,count(*) n from cases");
    $("h1").insertAdjacentHTML(
      "beforebegin",
      '<h1>November briefing</h1><article class="brief">We flagged ' +
        total.n +
        " exceptions worth " +
        usd(total.amount) +
        " in gross exposure before credits. " +
        lead.carrier +
        " accounts for the largest share at " +
        usd(lead.total) +
        '. Review the three largest flags below. Check delivery evidence before promising a credit.</article><button onclick="window.print()">Print briefing</button>',
    );
    for (const pre of [...page.querySelectorAll("pre")].slice(-2)) {
      const body = pre.textContent;
      const tools = document.createElement("div");
      tools.className = "row";
      tools.innerHTML =
        "<button>Copy email</button><button>Download email</button>";
      tools.firstChild.onclick = async () => {
        try {
          await navigator.clipboard.writeText(body);
          tools.firstChild.textContent = "Copied";
        } catch {
          window.getSelection().selectAllChildren(pre);
          tools.firstChild.textContent = "Press Ctrl+C";
        }
      };
      tools.lastChild.onclick = () => download("swiftship-email.txt", body);
      pre.after(tools);
    }
  }
}
function guide() {
  $("#detail").innerHTML =
    "<h2>Explore the November cases</h2><p>Choose a starting point. Each shortcut clears the dashboard filters.</p>" +
    [
      ["SS-1070", "Trace a late delivery"],
      ["COPY-68", "Compare duplicate invoices"],
      ["SS-1066-InTransit", "Check a stalled shipment"],
    ]
      .map(
        ([item, label]) =>
          `<p><button onclick="modal.close();clearFilters();inspectCase(cases.findIndex(c=>c.item==='${item}'))">${label} · ${item}</button></p>`,
      )
      .join("") +
    "<p>For a feed failure, click Simulate dirty feed and open Quarantine. In the newest bill, change $? to 220 USD. Replay it, then check Audit log.</p>";
  modal.showModal();
}
function draftFor(kind) {
  const c = single(
    "select * from workflow where kind=? and coalesce(outstanding,risk)>0 and state!='Mark Resolved' order by coalesce(outstanding,risk) desc,ref limit 1",
    [kind],
  );
  return c.ref
    ? email(c)
    : "No open " + kind.toLowerCase() + " requiring a message.";
}
function previewTest(kind) {
  const draft = draftFor(kind);
  if (!draft.startsWith("Subject: ")) return;
  $("#detail").innerHTML = `<h2>Review test email</h2>
  <p>Only the configured Resend test inbox receives this copy. Use synthetic data only. The subject will include [SwiftShip test].</p>
  <pre>${esc(draft)}</pre>
  <form id="testMail"><label>Sync password <input type="password" required autocomplete="off" id="mailPassword"></label>
  <button class="primary" type="submit">Send test copy</button></form>
  <p role="status" id="mailStatus"></p>`;
  const form = $("#testMail"), status = $("#mailStatus"), input = $("#mailPassword");
  modal.addEventListener("close", () => { input.value = ""; }, {once:true});
  form.onsubmit = async (event) => {
    event.preventDefault();
    const button = form.querySelector("button");
    if (button.disabled) return;
    if (location.protocol !== "https:") {status.textContent="Open the deployed HTTPS site to send.";return;}
    if (draft !== draftFor(kind)) {status.textContent="The case changed. Reopen Briefing & emails.";return;}
    if (!confirm("Send this synthetic copy to the configured test inbox?")) return;
    const password = input.value;
    input.value = "";
    button.disabled = true;
    status.textContent = "Requesting a test copy…";
    const ref = "Test email · " + draft.split("\n")[0].slice(9);
    audit(ref, "Test requested", kind);
    if (!save()) {modal.close();return;}
    const current = db;
    let outcome = "Acceptance unknown. Check Resend before retrying.", accepted = false;
    try {
      const response = await fetch("/api/test-email", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({password,draft}), signal:AbortSignal.timeout(12000)
      });
      const data = await response.json();
      if (response.ok && data.id) {
        accepted = true;
        outcome = "Accepted by Resend · " + data.id + ". Check your test inbox for delivery.";
      } else if (data.error) outcome = data.error;
    } catch { /* A timeout does not establish delivery or rejection. */ }
    if (current !== db) {notice.textContent = outcome + " Workspace changed. Result not logged.";return;}
    audit(ref, accepted ? "Test accepted" : "Test unconfirmed", outcome);
    if (!save()) {modal.close();notice.textContent = outcome+" Result could not be saved locally.";return;}
    if (!modal.open || !status.isConnected) notice.textContent = outcome;
    else status.textContent = outcome;
    button.disabled = accepted;
  };
  modal.showModal();
}
function briefing() {
  const top = rows("select * from cases order by risk desc,ref limit 3");
  page.innerHTML =
    '<h1>Top three exceptions</h1><p>Across all carriers and tiers • November 2026</p><div class="grid">' +
    top
      .map(
        (c) =>
          "<article>" +
          `<small>${diagnosis(c).valid ? "Reviewed summary · evidence matched" : "Database summary"}</small><p class="analysis">${esc(diagnosis(c).summary)}</p><button onclick="tryLocal(this,'${c.ref}')">Suggest a follow-up on device</button> <button onclick="askGemini(this,'${c.ref}')" title="Sends issue category and evidence availability only">Prioritise checks with Gemini</button><p class="plan" role="status"></p>` +
          "<pre>" +
          esc(humanText(evidence(c).note)) +
          "</pre></article>",
      )
      .join("") +
    '</div><h2>Ready to send</h2><div class="grid">' +
    ["Billing overcharge", "SLA breach"]
      .map(
        (kind) => {
          const draft = draftFor(kind);
          return "<article><pre>" + esc(draft) + "</pre>" +
            (draft.startsWith("Subject: ") ? `<button onclick="previewTest('${kind}')">Preview test email</button>` : "") + "</article>";
        },
      )
      .join("") +
    "</div>";
}
Promise.resolve().then(() => initSqlJs())
  .then((lib) => {
    SQL = lib;
    let data;
    try {
      data = persisted = localStorage.getItem(key);
    } catch {}
    let recovered = false;
    if (data) {
      try {
        db = new SQL.Database(
          Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
        );
        check(
          single("pragma quick_check").quick_check === "ok",
          "Invalid database",
        );
        upgradeViews();
        rows("select * from workflow limit 1");
        rows("select * from audit limit 1");
      } catch {
        db = null;
        fresh();
        blocked = true;
        recovered = true;
      }
    } else fresh();
    show(view);
    workspaceReady();
    if (recovered)
      notice.textContent =
        "Saved data could not be read. Showing the original batch. Reset the demo to replace the damaged copy. Edits are blocked until then.";
  })
  .catch(workspaceFailure);
