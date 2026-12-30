const $ = (s) => document.querySelector(s),
  page = $("#page"),
  modal = $("dialog"),
  notice = $("#notice");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const key = "swiftship-nov-v1";
let view = "Overview",
  filters = { carrier: "", tier: "", kind: "" },
  cases = [],
  held = [],
  SQL;
function save() {
  try {
    const data = db.export();
    let str = "";
    for (let i = 0; i < data.length; i += 8192)
      str += String.fromCharCode(...data.subarray(i, i + 8192));
    localStorage.setItem(key, btoa(str));
  } catch {
    notice.textContent =
      "Storage unavailable. Changes only last until refresh.";
  }
}
function fresh() {
  db?.close();
  db = new SQL.Database();
  db.run(schema);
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
  clearFilters();
  save();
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
    " quarantined.";
  save();
}
function show(name) {
  view = name;
  notice.textContent = "";
  document
    .querySelectorAll("nav button")
    .forEach((b, i) =>
      b.classList.toggle(
        "active",
        ["Overview", "Quarantine", "Briefing", "Audit"][i] === name,
      ),
    );
  held = rows("select * from quarantine order by rowid desc");
  $("nav button:nth-child(2)").textContent = "Quarantine · " + held.length;
  if (name === "Overview") overview();
  if (name === "Quarantine")
    page.innerHTML =
      "<h1>Quarantine</h1><p>Correct a source record and replay it. Invalid edits leave the original intact.</p>" +
      (held
        .map(
          (q, i) =>
            `<article><div class="row"><h2>${q.source} · ${esc(q.reason)}</h2><button onclick="edit(${i})">Edit & replay</button></div><pre>${esc(q.raw)}</pre></article>`,
        )
        .join("") || "No records held.");
  if (name === "Audit")
    page.innerHTML =
      "<h1>Audit log</h1>" +
      (rows("select * from audit order by rowid desc")
        .map(
          (a) =>
            `<article><b>${esc(a.ref)} · ${esc(a.action)}</b> &nbsp; ${a.at}<pre>${esc(a.detail)}</pre></article>`,
        )
        .join("") || "No actions recorded in this browser.");
  if (name === "Briefing") briefing();
}
function edit(i) {
  $("#detail").innerHTML =
    `<h2>${held[i].reason}</h2><textarea aria-label="Record JSON"></textarea><div class="error" role="alert"></div><button onclick="correct(${i})">Replay record</button>`;
  $("textarea").value = JSON.stringify(JSON.parse(held[i].raw), null, 2);
  modal.showModal();
}
function correct(i) {
  try {
    const r = JSON.parse($("textarea").value);
    transaction(() => replay(held[i], r));
    modal.close();
    show(view);
    notice.textContent = r.id + " loaded. Reconciliation updated.";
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
function metric(title, value, sub, css = "") {
  return `<article class="${css}">${title}<b class="metric">${value}</b><small>${sub}</small></article>`;
}
const fixes = {
  "SLA breach": "Prevent missed promises",
  "Billing overcharge": "Dispute incorrect bills",
  "Orphan or conflict": "Match unlinked records",
  "Stalled shipment": "Chase missing scans",
};
function overview() {
  const { carrier, tier, kind } = filters,
    args = [carrier, carrier, tier, tier],
    scope = " where (?='' or carrier=?) and (?='' or tier=?)";
  const all = [...args, kind, kind],
    where = scope + " and (?='' or kind=?)";
  cases = rows(
    "select *,coalesce((select action from audit a where a.ref=cases.ref order by rowid desc limit 1),'Open') state from cases" +
      where +
      " order by risk desc,ref",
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
  function chart(k, title, rank = false) {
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
    return (
      "<article><h2>" +
      title +
      "</h2>" +
      (data
        .slice(0, rank ? 3 : 4)
        .map(
          ({ label, amount }, i) =>
            `<div class="pair"><span>${rank ? i + 1 + ". " + fixes[label] : label}</span><b>${usd(amount)}</b></div><meter aria-label="${label}" max="${data[0].amount || 1}" value="${amount}"></meter>`,
        )
        .join("") || "No matches") +
      "</article>"
    );
  }
  page.innerHTML = `<div class="row"><h1>Shipment risk</h1>${select("carrier", "carriers")}${select("tier", "tiers")}${select("kind", "exceptions")}<button onclick="clearFilters()">Clear</button></div>
<div class="grid">${metric("Total at risk", usd(stats.total), cases.length + " exceptions · gross", "hero")}${metric("SLA breach rate", n ? ((100 * breaches) / n).toFixed(1) + "%" : "—", breaches + " of " + n + " active orders · all types")}${metric("Overcharges found", stats.bills, usd(stats.excess) + " disputed exposure")}${metric("Quarantined records", held.length, "Across all feeds · unfiltered")}</div>
<div class="grid">${chart("kind", "By exception")}${chart("carrier", "By carrier")}${chart("kind", "Top fixes", true)}</div>
<article><div class="row"><h2>Exceptions · ${cases.length}</h2><small>Highest risk first · Select a row for evidence</small></div>
<table><thead><tr><th>Order</th><th>Exception</th><th>Carrier</th><th>Tier</th><th>Workflow</th><th>At risk ↓</th></tr></thead><tbody>${cases.map((c, i) => `<tr onclick="inspectCase(${i})"><td><button>${c.oid}</button></td><td><em>${c.kind}</em></td><td>${c.carrier}</td><td>${c.tier}</td><td>${c.state}</td><td><b>${usd(c.risk)}</b> ›</td></tr>`).join("")}</tbody></table>${cases.length ? "" : "No matching exceptions. Clear filters to see all."}</article>`;
}
const actions = ["Approve Dispute", "Mark Resolved", "Escalate"];
function act(i, j) {
  audit(cases[i].ref, actions[j], cases[i].reason);
  modal.close();
  show(view);
  notice.textContent = "Action recorded locally. No message sent.";
  save();
}
function inspectCase(i) {
  const c = cases[i],
    { order, scans, bills, note } = evidence(c);
  function panel(label, list) {
    return (
      "<article><h2>" +
      label +
      "</h2>" +
      (list
        .map(
          (r) =>
            "<pre>" +
            esc(JSON.stringify(JSON.parse(r.raw), null, 2)) +
            "</pre>",
        )
        .join("<hr>") || "No matching record") +
      "</article>"
    );
  }
  $("#detail").innerHTML =
    `<h2>${c.kind} · ${c.tier}</h2><pre>${esc(note)}</pre><div class="row">${actions.map((a, j) => `<button onclick="act(${i},${j})">${a}</button>`).join("")}</div><div class="grid">${panel("ERP", order.raw ? [order] : [])}${panel("Tracking", scans)}${panel("Invoices", bills)}</div>`;
  modal.showModal();
}
function briefing() {
  const top = rows("select * from cases order by risk desc,ref limit 3");
  page.innerHTML =
    '<h1>Top three exceptions</h1><p>Across all carriers and tiers • November 2026</p><div class="grid">' +
    top
      .map((c) => "<article><pre>" + esc(evidence(c).note) + "</pre></article>")
      .join("") +
    '</div><h2>Ready to send</h2><div class="grid">' +
    ["Billing overcharge", "SLA breach"]
      .map(
        (kind) =>
          "<article><pre>" +
          esc(
            email(
              single(
                "select * from cases where kind=? order by risk desc,ref limit 1",
                [kind],
              ),
            ),
          ) +
          "</pre></article>",
      )
      .join("") +
    "</div>";
}
initSqlJs()
  .then((lib) => {
    SQL = lib;
    let data;
    try {
      data = localStorage.getItem(key);
    } catch {}
    if (data)
      db = new SQL.Database(
        Uint8Array.from(atob(data), (c) => c.charCodeAt(0)),
      );
    else fresh();
    show(view);
  })
  .catch((e) => (page.textContent = e.message));
