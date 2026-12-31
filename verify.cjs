const fs = require("node:fs"),
  assert = require("node:assert/strict");
process.chdir(__dirname);
const code = ["seed", "schema", "engine"]
  .map((f) => fs.readFileSync(f + ".js", "utf8"))
  .join("\n");
require("./vendor/sql-wasm-inline.js")().then((SQL) =>
  new Function("SQL", "assert", "fs", code + "\n(" + verify.toString() + ")()")(
    SQL,
    assert,
    fs,
  ),
);
function verify() {
  db = new SQL.Database();
  db.run(schema);
  const batch = seed();
  fs.mkdirSync("data", { recursive: true });
  for (const [source, list] of Object.entries(batch))
    fs.writeFileSync("data/" + source + ".json", JSON.stringify(list, null, 2));
  console.log(Object.values(batch).map((x) => x.length));
  console.log(transaction(() => loadBatch(batch)));
  function checkDraft(c, body) {
    const { order, bills, bill } = evidence(c);
    const allowed = new Set([
      c.oid,
      ...bills.map((b) => b.id),
      usd(bill.amount),
      usd(order.rate),
      usd(c.risk),
    ]);
    for (const token of body.match(
      /(?:SS|COPY|INV|TEST|B|BAD)-[A-Za-z0-9-]+|\$[0-9,]+\.[0-9]{2}/g,
    ) || [])
      assert.ok(allowed.has(token), "Unverified reference " + token);
    assert.ok(
      (body.includes(c.oid) &&
        body.includes(readable(order.due).split(",")[0])) ||
        (body.includes(c.oid) && body.includes(readable(bill.time))),
    );
  }
  for (const kind of ["Billing overcharge", "SLA breach"]) {
    const c = single(
      "select * from cases where kind=? order by risk desc,ref limit 1",
      [kind],
    );
    checkDraft(c, email(c));
    assert.throws(() => checkDraft(c, email(c) + " INV-99999"));
    assert.throws(() => checkDraft(c, email(c) + " $99999.99"));
  }
  const counts = () =>
    ["orders", "events", "bills", "quarantine", "cases"].map(
      (t) => single("select count(*) n from " + t).n,
    );
  const before = counts();
  assert.equal(transaction(() => loadBatch(batch)).added, 0);
  assert.deepEqual(counts(), before);
  assert.deepEqual(before, [72, 266, 77, 3, 48]);
  console.log(before);
  const groups = (k) =>
    rows(
      "select " +
        k +
        " label,count(*) n,sum(risk) amount from cases group by " +
        k +
        " order by amount desc",
    );
  const top = rows("select * from cases order by risk desc,ref limit 3");
  const total = single("select sum(risk) n from cases").n;
  console.log(
    groups("kind"),
    groups("carrier"),
    total,
    top.map((c) => c.oid),
  );
  assert.equal(total, 1305830);
  for (const c of top) assert.match(evidence(c).note, /Carrier report/);
  const expected = [
    ["SS-1070", 50700, 50700, 90000],
    ["SS-1066", 27000, 47300, 86000],
    ["SS-1060", 23100, 32200, 80000],
  ];
  top.forEach((c, i) => {
    const { order, bill, note, scans } = evidence(c);
    assert.deepEqual([c.oid, order.rate, bill.amount, c.risk], expected[i]);
    for (const token of [
      c.oid,
      bill.id,
      bill.time,
      order.due,
      usd(order.rate),
      usd(bill.amount),
      usd(c.risk),
      scans.at(-1).time,
      scans.find((s) => JSON.parse(s.raw).incident).time,
    ])
      assert.ok(note.includes(token), token);
  });
  const dispute = email(single("select * from cases where item='COPY-68'"));
  for (const t of ["INV-68", "COPY-68", "SS-1068", "$540.00"])
    assert.ok(dispute.includes(t));
  assert.ok(email(top[0]).includes(readable(evidence(top[0]).delivered.time)));
  console.log(
    "Diagnosis and message checks passed",
    scenario(20, 0),
    scenario(0, 75),
  );
  const report = [
    "# November 2026 reconciliation",
    "Snapshot at 00:00 UTC on 1 December. Gross exposure " + usd(total) + ".",
    ...["kind", "carrier", "reason"].flatMap((k) => [
      "## By " + k,
      groups(k)
        .map((r) => "- " + r.label + " · " + r.n + " · " + usd(r.amount))
        .join("\n"),
    ]),
    "## Three highest-value fixes",
    ...groups("kind")
      .slice(0, 3)
      .map(
        (r, i) =>
          i +
          1 +
          ". " +
          {
            "SLA breach": "Act before delivery deadlines",
            "Billing overcharge": "Challenge excess and duplicate charges",
            "Orphan or conflict": "Verify unmatched bills before payment",
            "Stalled shipment": "Request missing scans",
          }[r.label] +
          " — " +
          usd(r.amount),
      ),
    "## Three largest exceptions",
    ...top.map((c) => {
      const { order, bill, delivered, scans } = evidence(c);
      const incident = scans.map((s) => JSON.parse(s.raw).incident).find(Boolean);
      const extra = bill.amount - order.rate;
      const date = (time) => readable(time).split(",")[0];
      return [
        "### " + c.oid + " • " + c.reason,
        "**Root cause:** " + incident,
        "Due " + date(order.due) + " • " +
          (delivered ? "Delivered " + date(delivered.time) : "No delivery scan by 1 Dec 2026") +
          " • SLA exposure " + usd(c.risk),
        bill.id + " • Contract " + usd(order.rate) + " • Invoiced " + usd(bill.amount) +
          (extra > 0 ? " • **Overcharge " + usd(extra) + "** (separate billing exception)" : " • Rate matches"),
      ].join("\n\n");
    }),
    "## Carrier notice and customer update",
    ...["Billing overcharge", "SLA breach"].map((k) =>
      email(
        single(
          "select * from cases where kind=? order by risk desc,ref limit 1",
          [k],
        ),
      ),
    ),
  ].join("\n\n");
  fs.writeFileSync("RECONCILIATION.md", report);
  assert.equal(groups("kind").length, 4);
  assert.equal(
    single("select amount from bills where id='INV-1'").amount,
    20900,
  );
  assert.equal(
    single("select status from timeline where oid='SS-1011' and pos=1").status,
    "InTransit",
  );
  assert.equal(
    single("select risk from cases where item='COPY-17'").risk,
    28500,
  );
  assert.equal(
    single("select risk from cases where item='INV-19'").risk,
    29500,
  );
  assert.equal(single("select risk from cases where item='INV-6'").risk, 12500);
  assert.equal(single("select risk from cases where item='INV-X'").risk, 45600);
  assert.equal(
    single("select reason from cases where oid='SS-1007'").reason,
    "Movement after delivery",
  );
  const q = single("select * from quarantine where source='orders'");
  assert.throws(() => transaction(() => replay(q, JSON.parse(q.raw))));
  assert.deepEqual(counts(), before);
  transaction(() => replay(q, { ...JSON.parse(q.raw), carrier: "Atlas" }));
  assert.equal(counts()[3], 2);
  assert.deepEqual(loadBatch(dirty(1)), { added: 5, duplicates: 1, held: 1 });
  assert.equal(
    single("select carrier from orders where id='TEST-1'").carrier,
    "Beacon",
  );
  db.run("update events set time='2026-11-29T00:00:00Z' where id='WEB-1'");
  assert.equal(
    single(
      "select count(*) n from cases where oid='TEST-1' and kind='Stalled shipment'",
    ).n,
    0,
  );
  db.run("update bills set amount=20600 where id='B-1'");
  assert.equal(single("select count(*) n from cases where item='B-1'").n, 0);
  assert.equal(money("0.00"), 0);
  assert.throws(() => money("GBP 400"));
  assert.throws(() => money(["99"]));
  assert.throws(() => stamp("2026-11-31T00:00:00Z"));
  const event = batch.events[0];
  assert.equal(
    loadBatch({ events: [{ ...event, status: "Delayed" }] }).held,
    1,
  );
  assert.equal(
    single("select status from events where id=?", [event.id]).status,
    event.status,
  );
  insert("orders", { ...batch.orders[0], id: "SS-9000" });
  assert.equal(
    single(
      "select count(*) n from cases where oid='SS-9000' and kind='Orphan or conflict'",
    ).n,
    0,
  );
  insert("bills", {
    ...batch.bills.find((b) => b.id === "INV-19"),
    id: "SECOND-CANCELLED",
  });
  assert.equal(
    single("select sum(risk) n from cases where oid='SS-1019'").n,
    59000,
  );
  db.run("update bills set amount=20601 where id='B-1'");
  assert.equal(single("select risk from cases where item='B-1'").risk, 101);
  db.run("update events set time='2026-11-28T23:59:59Z' where id='WEB-1'");
  assert.equal(
    single(
      "select count(*) n from cases where oid='TEST-1' and kind='Stalled shipment'",
    ).n,
    1,
  );
  freshTests();
  function freshTests() {
    db = new SQL.Database();
    db.run(schema);
    loadBatch(seed());
    assert.equal(scenario(0, 0).amount, 0);
    assert.equal(scenario(20, 75).amount, 482851);
    assert.equal(single("select count(*) n from refunds").n, 3);
    const q = single("select * from quarantine where source='orders'");
    transaction(() => replay(q, { ...JSON.parse(q.raw), carrier: "Atlas" }));
    loadBatch(seed());
    assert.equal(counts()[3], 2);
    assert.equal(
      insert(
        "events",
        Object.fromEntries(Object.entries(seed().events[0]).reverse()),
      ),
      false,
    );
    loadBatch(dirty(1));
    const ref = single("select ref from cases where item='B-1'").ref;
    assert.throws(() => postCredit(ref, "REF1", 100));
    audit(ref, "Approve Dispute");
    postCredit(ref, "REF1", 10000);
    assert.throws(() => postCredit(ref, "ref1", 100));
    assert.throws(() => postCredit(ref, "REF2", 14501));
    assert.equal(
      single("select outstanding from workflow where ref=?", [ref]).outstanding,
      14500,
    );
    assert.match(
      email(single("select * from cases where ref=?", [ref])),
      /credit of \$145\.00/,
    );
    postCredit(ref, "REF2", 14500);
    assert.equal(
      single("select state from workflow where ref=?", [ref]).state,
      "Credit confirmed",
    );
    const bad = single("select * from quarantine where raw like '%BAD-1%'");
    transaction(() =>
      replay(bad, {
        ...JSON.parse(bad.raw),
        amount: "220 USD",
        time: "2026-11-21T08:00:00Z",
      }),
    );
    assert.equal(single("select recovered from recovery").recovered, 24500);
    assert.equal(
      single("select state from workflow where ref=?", [ref]).state,
      "Review required",
    );
    assert.equal(
      single("select gross-remaining-recovered n from recovery").n,
      0,
    );
    assert.equal(
      single("select outstanding from balances where ref=?", [ref]).outstanding,
      20500,
    );
    assert.equal(single("select approved from balances where ref=?", [ref]).approved, 0);
    assert.throws(() => postCredit(ref, "BLOCKED", 100), /Approve/);
    assert.equal(single("select count(*) n from audit where action='Evidence changed'").n, 1);
    audit(ref, "Approve Dispute");
    postCredit(ref, "REVIEWED", 20500);
    assert.equal(single("select outstanding from balances where ref=?", [ref]).outstanding, 0);
    insert("events", {
      id: "LATE-SCAN",
      order: "SS-1070",
      status: "Delivered",
      time: "2026-11-26T09:00:00Z",
    });
    assert.equal(
      single("select reason from cases where item='LATE-SCAN'").reason,
      "Repeated delivery",
    );
  }
  console.log("PASS");
}
