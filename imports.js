const columns = {
  credits: ["id", "invoice", "amount"],
  orders: ["id", "carrier", "tier", "due", "rate", "value", "state"],
  events: ["id", "order", "status", "time"],
  bills: ["id", "order", "time", "amount"],
};
function csvRecords(text) {
  const table = [];
  let field = "",
    row = [],
    quoted = false,
    closed = false;
  const end = () => {
    row.push(field.trim());
    field = "";
    closed = false;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ",") end();
    else if (c === "\n" || c === "\r") {
      end();
      if (row.length > 1 || row[0]) table.push(row);
      row = [];
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else if (c === '"' && !field && !closed) quoted = true;
    else {
      check(
        c !== '"' && (!closed || /\s/.test(c)),
        "Unexpected quote or text after quoted field",
      );
      field += c;
    }
  }
  check(!quoted, "Unclosed quoted field");
  if (field || row.length || closed) {
    end();
    table.push(row);
  }
  const header = table.shift() || [];
  check(
    header.every(Boolean) && new Set(header).size === header.length,
    "Use unique non-empty column names",
  );
  return table.map((cells, i) => {
    check(
      cells.length === header.length,
      "Wrong column count in CSV record " + (i + 1),
    );
    return Object.fromEntries(header.map((k, j) => [k, cells[j]]));
  });
}
function parseFeed(source, name, text) {
  check(Object.hasOwn(columns, source), "Unknown source");
  text = text.replace(/^\uFEFF/, "").trim();
  check(/\.(csv|json)$/i.test(name), "Choose a CSV or JSON file.");
  const list = /\.csv$/i.test(name) ? csvRecords(text) : JSON.parse(text);
  check(
    Array.isArray(list) && list.length > 0 && list.length <= 1000,
    "Use 1–1,000 rows or a JSON array of objects.",
  );
  const keys = [
    ...columns[source],
    ...{
      orders: ["carrier_name", "customer"],
      events: ["incident"],
      bills: ["type"],
      credits: [],
    }[source],
  ];
  list.forEach((r, i) => {
    check(
      r && typeof r === "object" && !Array.isArray(r),
      "Expected an object at row " + (i + 1),
    );
    for (const [k, v] of Object.entries(r)) {
      check(
        keys.includes(k),
        "Unexpected column " + k + ". Check the selected source.",
      );
      check(
        v === null || ["number", "string"].includes(typeof v),
        "Use text or numbers in row " + (i + 1),
      );
    }
  });
  check(
    list.some((r) =>
      Object.hasOwn(
        r,
        source === "orders" ? "due" : source === "events" ? "status" : "amount",
      ),
    ),
    "Check the source and headers.",
  );
  return list;
}
function runImport(source, list, preview) {
  const start = performance.now();
  db.run("begin");
  try {
    const before = single("select sum(risk) n from cases").n;
    const balance = single("select remaining from recovery").remaining;
    const counts = loadBatch({ [source]: list });
    const after = single("select sum(risk) n from cases").n;
    const result = {
      source,
      received: list.length,
      ...(source === "credits"
        ? {
            balance,
            remaining: single("select remaining from recovery").remaining,
          }
        : {}),
      ...counts,
      before,
      after,
      ms: Math.round(performance.now() - start),
    };
    if (preview) db.run("rollback");
    else {
      audit(source, "Imported", JSON.stringify(result));
      db.run("commit");
    }
    return result;
  } catch (e) {
    db.run("rollback");
    throw e;
  }
}
function importSummary(r) {
  return (
    (r.source === "credits"
      ? "Outstanding billing: " +
        usd(r.balance) +
        " → " +
        usd(r.remaining) +
        ". "
      : "") +
    r.received +
    " received · " +
    r.added +
    " loaded · " +
    r.duplicates +
    " repeats skipped · " +
    r.held +
    " rejected. Exposure: " +
    usd(r.before) +
    " → " +
    usd(r.after) +
    ". Validation and reconciliation: " +
    r.ms +
    " ms. " +
    ((100 * (r.received - r.held)) / r.received).toFixed(1) +
    "% passed ingestion or were skipped as repeats. This excludes operational case review."
  );
}
function openImport() {
  $("#detail").innerHTML =
    `<h2>Import November records</h2><p>Append one feed at a time to this browser’s sample data. Use synthetic files only. Maximum 1,000 rows and 512 KiB per file.</p>
 <div class="fields"><label>Source<select id="feed"><option value="orders">ERP orders</option><option value="events">Tracking scans</option><option value="bills">Invoices</option><option value="credits">Credit ledger</option></select></label><label>CSV or JSON<input id="upload" type="file" accept=".json,.csv"></label></div>
 <p id="format"></p><p id="feedHelp">Use November 2026 dates, UTC timestamps and USD or EUR amounts. Carriers: Atlas, Beacon or Cobalt. JSON must contain an array.</p>
 <button id="preview">Preview import</button><div role="status" id="result"></div><button hidden id="apply">Confirm import</button><h2 class="gap">Import history</h2><div id="historyList"></div>`;
  const feed = $("#feed"),
    file = $("#upload"),
    result = $("#result"),
    apply = $("#apply"),
    preview = $("#preview");
  const history = rows(
    "select * from audit where action='Imported' order by rowid desc",
  );
  $("#historyList").innerHTML =
    history
      .map(
        (h) =>
          "<p>" +
          readable(h.at) +
          " · " +
          esc(h.ref) +
          " · " +
          esc(importSummary(JSON.parse(h.detail))) +
          "</p>",
      )
      .join("") || "No file imports yet.";
  let version = 0;
  function reset() {
    version++;
    apply.hidden = true;
    result.textContent = "";
    $("#feedHelp").hidden = feed.value === "credits";
    $("#format").innerHTML =
      (feed.value === "credits"
        ? "Approved disputes only. Enter the credit reference, exact invoice ID and positive USD amount. Unmatched rows go to Quarantine. "
        : "") +
      "Fields: " +
      columns[feed.value].join(", ") +
      ' · <a download href="example-' +
      feed.value +
      '.csv">Download example</a>';
  }
  feed.onchange = file.onchange = reset;
  reset();
  preview.onclick = async () => {
    reset();
    const token = version;
    try {
      const f = file.files[0],
        source = feed.value;
      check(f && f.size <= 524288, "Choose a file up to 512 KiB.");
      result.textContent = "Checking rows and calculating exposure…";
      const text = await f.text();
      if (token !== version) return;
      const list = parseFeed(source, f.name, text),
        r = runImport(source, list, true);
      result.textContent =
        importSummary(r) +
        " Preview only. Rejected rows go to Quarantine on confirmation.";
      apply.hidden = false;
      apply.onclick = () => {
        try {
          const committed = runImport(source, list, false);
          modal.close();
          clearFilters();
          if (save()) notice.textContent = importSummary(committed);
        } catch (e) {
          result.textContent = e.message;
        }
      };
    } catch (e) {
      result.textContent = e.message;
    }
  };
  modal.showModal();
}
