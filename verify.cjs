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
      (body.includes(c.oid) && body.includes(order.due)) ||
        (body.includes(c.oid) && body.includes(bill.time)),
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
  assert.equal(total, 1315900);
  for (const c of top) assert.match(evidence(c).note, /Carrier report/);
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
    ...top.map((c) => evidence(c).note.replaceAll("\n", "  \n")),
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
  assert.equal(single("select risk from cases where item='INV-X'").risk, 22000);
  assert.equal(
    single("select reason from cases where oid='SS-1007'").reason,
    "Movement after delivery",
  );
  const q = single("select * from quarantine where source='orders'");
  assert.throws(() => transaction(() => replay(q, JSON.parse(q.raw))));
  assert.deepEqual(counts(), before);
  transaction(() => replay(q, { ...JSON.parse(q.raw), carrier: "Atlas" }));
  assert.equal(counts()[3], 2);
  assert.deepEqual(loadBatch(dirty(1)), { added: 3, duplicates: 1, held: 1 });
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
  console.log("PASS");
}
