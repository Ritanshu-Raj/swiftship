let db;
function rows(sql, args = []) {
  const s = db.prepare(sql);
  try {
    s.bind(args);
    const result = [];
    while (s.step()) result.push(s.getAsObject());
    return result;
  } finally {
    s.free();
  }
}
const single = (...a) => rows(...a)[0] || {};
class ValidationError extends Error {}
function check(ok, msg) {
  if (!ok) throw new ValidationError(msg);
}
function stamp(v) {
  check(
    typeof v === "string" &&
      /^2026-11-\d\dT\d\d:\d\d:\d\dZ$/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString() === v.replace("Z", ".000Z"),
    "Expected a valid November 2026 UTC timestamp",
  );
  return v;
}
function money(v) {
  check(
    typeof v === "string" || typeof v === "number",
    "Expected a USD or EUR amount",
  );
  const m = /^(?:(USD|EUR|\$) *)?(\d{1,7})(?:\.(\d\d?))?(?: (USD|EUR))?$/.exec(
    String(v).trim(),
  );
  check(m && !(m[1] && m[4]), "Expected USD or EUR with up to two decimals");
  const cents = Number(m[2]) * 100 + Number((m[3] || "").padEnd(2, "0"));
  return single("select cast((? * ? + 50)/100 as integer) n", [
    cents,
    (m[1] || m[4]) === "EUR" ? 110 : 100,
  ]).n;
}
function normalize(source, r) {
  check(r && typeof r === "object" && !Array.isArray(r), "Expected a record");
  check(["orders", "events", "bills"].includes(source), "Unknown feed");
  if (source === "orders")
    check(typeof r.due === "string", "Expected a promise date");
  if (source === "bills")
    check(
      !r.type || r.type === "charge",
      "Adjustment or credit requires Finance review. Match it to an approved invoice in Recovery.",
    );
  if (source === "events" && r.incident != null)
    check(
      typeof r.incident === "string" &&
        r.incident.length <= 500 &&
        !/[\r\n]/.test(r.incident),
      "Use a single incident line up to 500 characters",
    );
  const key = (v) =>
    check(
      typeof v === "string" && /^[A-Za-z0-9-]{1,48}$/.test(v),
      "Invalid or missing identifier",
    );
  key(r?.id);
  if (source === "orders") {
    check(
      !r.carrier || !r.carrier_name || r.carrier === r.carrier_name,
      "Carrier fields disagree",
    );
    const carrier = r.carrier || r.carrier_name;
    check(
      ["Atlas", "Beacon", "Cobalt"].includes(carrier),
      "Missing or unsupported carrier",
    );
    check(["Standard", "Enterprise"].includes(r.tier), "Invalid customer tier");
    check(["Open", "Cancelled"].includes(r.state), "Invalid ERP state");
    const due = String(r.due).replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$2-$1");
    return [
      r.id,
      carrier,
      r.tier,
      stamp(due + "T23:59:59Z"),
      money(r.rate),
      money(r.value),
      r.state,
    ];
  }
  key(r.order);
  if (source === "events") {
    check(
      [
        "PickedUp",
        "InTransit",
        "Delayed",
        "OutForDelivery",
        "Delivered",
      ].includes(r.status),
      "Unrecognized tracking status",
    );
    return [r.id, r.order, r.status, stamp(r.time)];
  }
  return [r.id, r.order, stamp(r.time), money(r.amount)];
}
function canonical(value) {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
function insert(source, r) {
  if (source === "credits") return importCredit(r);
  check(["orders", "events", "bills"].includes(source), "Unknown feed");
  const values = normalize(source, r),
    raw = JSON.stringify(r);
  const old = single("select raw from " + source + " where id=?", [r.id]);
  if (old.raw) {
    const stored = JSON.parse(old.raw);
    check(
      canonical(normalize(source, stored)) === canonical(values) &&
        ["customer", "incident"].every(
          (k) => (stored[k] ?? "") === (r[k] ?? ""),
        ),
      "ID already exists with different contents",
    );
    return false;
  }
  db.run(
    "insert into " +
      source +
      " values(" +
      values.map(() => "?").join(",") +
      ",?)",
    [...values, raw],
  );
  return true;
}
function loadBatch(batch) {
  for (const [k, list] of Object.entries(batch))
    check(
      ["orders", "events", "bills", "credits"].includes(k) &&
        Array.isArray(list),
      "Invalid feed or batch",
    );
  let added = 0,
    duplicates = 0,
    held = 0;
  for (const [source, list] of Object.entries(batch))
    for (const r of list) {
      try {
        if (
          single("select 1 ok from repaired where source=? and original=?", [
            source,
            canonical(r),
          ]).ok
        ) {
          duplicates++;
          continue;
        }
        if (
          source === "credits" &&
          single(
            "select 1 ok from quarantine where source='credits' and raw=?",
            [JSON.stringify(r)],
          ).ok
        ) {
          held++;
          continue;
        }
        insert(source, r) ? added++ : duplicates++;
      } catch (e) {
        if (!(e instanceof ValidationError)) throw e;
        db.run("insert or ignore into quarantine(source,raw,reason,first_seen) values(?,?,?,?)", [
          source,
          JSON.stringify(r),
          e.message,
          new Date().toISOString(),
        ]);
        held++;
      }
    }
  return { added, duplicates, held };
}
function audit(ref, action, detail = "") {
  if (action === "Approve Dispute") {
    const b = single(`select b.*,o.rate from balances b join orders o on o.id=b.oid where ref=?`, [ref]);
    check(b.outstanding > 0 && !b.approved, "Review the current invoice before approving.");
    detail = [detail, b.item, b.reason, "Exposure " + usd(b.risk),
      "Contract " + usd(b.rate), "Outstanding " + usd(b.outstanding)].filter(Boolean).join(" · ");
  }
  db.run("insert into audit values(?,?,?,?)", [
    ref,
    action,
    new Date().toISOString(),
    detail,
  ]);
}
function replay(q, r) {
  check(
    single("select 1 ok from quarantine where source=? and raw=?", [
      q.source,
      q.raw,
    ]).ok,
    "Already replayed. Refresh the queue.",
  );
  const accepted = insert(q.source, r);
  db.run("insert or ignore into repaired values(?,?)", [
    q.source,
    canonical(JSON.parse(q.raw)),
  ]);
  db.run("delete from quarantine where source=? and raw=?", [q.source, q.raw]);
  audit(r.id, "Replayed", JSON.stringify({ before: q, after: r, added: +accepted, duplicates: +!accepted, held: 0 }));
}
function transaction(fn) {
  db.run("begin");
  try {
    const result = fn();
    db.run("commit");
    return result;
  } catch (e) {
    db.run("rollback");
    throw e;
  }
}
const usd = (c) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    c / 100,
  );
function evidence(c) {
  const order = single("select * from orders where id=?", [c.oid]);
  const scans = rows("select * from events where oid=? order by time,id", [
    c.oid,
  ]);
  const bills = rows("select * from bills where oid=? order by time,id", [
    c.oid,
  ]);
  const bill =
    c.kind === "Billing overcharge" || c.reason === "Unmatched invoice"
      ? bills.find((b) => b.id === c.item)
      : bills[0];
  const delivered = scans.find((s) => s.status === "Delivered");
  const why =
    {
      "Still open past deadline":
        "The promise expired without a delivery scan. The delay cause needs carrier confirmation.",
      "Delivered late": "The carrier recorded delivery after the promised day.",
      "Cancelled shipment": "The carrier billed an order marked cancelled.",
      "Second bill for one shipment":
        "The ledger already contains a charge for this shipment.",
      "Above contract":
        "The charge exceeds the agreed rate and the $1.00 tolerance.",
      "No scan for over 48 hours":
        "Tracking stopped before delivery. Check the feed and physical location.",
      "Movement after delivery":
        "The feed shows movement after a delivery scan. Verify proof of delivery.",
    }[c.reason] || c.reason;
  const incident = scans.find((s) => JSON.parse(s.raw).incident);
  const note = [
    c.oid + " • " + c.reason,
    why,
    ...(incident
      ? [
          "Carrier report at " +
            incident.time +
            ": " +
            JSON.parse(incident.raw).incident,
        ]
      : []),
    order.due
      ? "Promise " + order.due + " • Contract " + usd(order.rate)
      : "No matching ERP contract",
    delivered
      ? "Delivered " + delivered.time
      : "No delivery recorded as of 2026-12-01T00:00:00Z",
    scans.length
      ? "Latest " + scans.at(-1).status + " " + scans.at(-1).time
      : "No scans",
    bill
      ? bill.id + " • " + bill.time + " • Invoiced " + usd(bill.amount)
      : "No bill",
    "Exposure " + usd(c.risk),
  ].join("\n");
  return { order, scans, bills, bill, delivered, note };
}
function readable(v) {
  return (
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).format(new Date(v)) + " UTC"
  );
}
function humanText(s) {
  return s.replace(/2026-(?:11|12)-\d\dT\d\d:\d\d:\d\dZ/g, readable);
}
function email(c) {
  const { order, bill, delivered } = evidence(c);
  if (c.kind === "Billing overcharge")
    return `Subject: Review requested for ${bill.id} / ${c.oid}

Hello ${c.carrier} billing team,

We received ${bill.id} on ${readable(bill.time)} for shipment ${c.oid}. The invoice lists ${usd(bill.amount)}. Our agreed rate is ${usd(order.rate)}.

${c.reason.startsWith("Second") ? "We already have invoice " + evidence(c).bills[0].id + " for this shipment. Could you check whether the second charge was issued in error?" : c.reason.startsWith("Cancelled") ? "Our order record shows this shipment was cancelled." : "The charge exceeds our agreed rate."}

Please confirm a credit of ${usd(single("select outstanding from balances where ref=?", [c.ref]).outstanding ?? c.risk)} or send supporting records within two business days.

SwiftShip Operations`;
  return `Subject: Delivery update for ${c.oid}

Hello,

We’re sorry your shipment ${c.oid} missed its ${readable(order.due).split(",")[0]} delivery date. ${delivered ? "Our carrier recorded delivery on " + readable(delivered.time) + ". Please tell us if the shipment has not arrived." : "We have no confirmed delivery scan. We will ask " + c.carrier + " to verify the shipment’s location."}

We will follow up within one business day with ${delivered ? "the outcome of our service credit review" : "a status update and any revised delivery time"}.

SwiftShip Operations`;
}

function postCredit(ref, code, cents) {
  return transaction(() => writeReceipt(ref, code, cents));
}
// Caller owns the transaction so preview, batch imports and replay can roll back.
function importCredit(r) {
  check(
    typeof r.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(r.id),
    "Use a unique credit reference (letters, digits, hyphen or underscore).",
  );
  check(
    typeof r.invoice === "string" && /^[A-Za-z0-9-]{1,48}$/.test(r.invoice),
    "Enter the exact invoice ID.",
  );
  check(
    !/EUR/i.test(String(r.amount)),
    "Credit ledger requires USD. Verify the settled USD amount.",
  );
  const cents = money(r.amount),
    ref = "Billing overcharge:" + r.invoice;
  const prior = single("select * from receipts where code=?", [r.id]);
  if (prior.code) {
    check(
      prior.ref === ref && prior.cents === cents,
      "Credit reference already used with another amount or invoice. Verify the ledger.",
    );
    return false;
  }
  check(
    single("select id from bills where id=?", [r.invoice]).id,
    "Invoice not found. Check the ID or import the invoice first.",
  );
  check(
    single("select ref from balances where ref=?", [ref]).ref,
    "No billing exception on this invoice. Ask Finance to check the match.",
  );
  writeReceipt(ref, r.id, cents, true);
  return true;
}
function writeReceipt(ref, code, cents, imported = false) {
  const b = single("select * from balances where ref=?", [ref]);
  check(b.approved, "Approve the dispute first.");
  check(
    /^[A-Za-z0-9_-]{1,64}$/.test(code),
    "Enter the credit reference first. Use letters, digits, hyphens or underscores.",
  );
  check(
    !single("select code from receipts where code=?", [code]).code,
    "This credit reference has already been posted.",
  );
  check(
    Number.isSafeInteger(cents) && cents > 0 && cents <= b.outstanding,
    "Enter a positive amount within the outstanding balance.",
  );
  db.run("insert into receipts values(?,?,?,?)", [
    code,
    ref,
    cents,
    new Date().toISOString(),
  ]);
  audit(
    ref,
    cents === b.outstanding ? "Credit confirmed" : "Partial credit",
    code + " · " + usd(cents) + (imported ? " · Credit ledger" : ""),
  );
}
function scenario(late, billing) {
  return single(
    "select round(coalesce((select sum(risk) from cases where kind='SLA breach'),0)*?/100.0)+round(remaining*?/100.0) amount from recovery",
    [late, billing],
  );
}
