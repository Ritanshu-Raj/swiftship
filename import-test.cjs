const assert = require("node:assert/strict"),
  fs = require("fs");
process.chdir(__dirname);
const code = ["seed", "schema", "engine", "imports"]
  .map((f) => fs.readFileSync(f + ".js", "utf8"))
  .join("\n");
require("./vendor/sql-wasm-inline.js")().then((SQL) =>
  new Function("SQL", "assert", "fs", code + "\n(" + test.toString() + ")()")(
    SQL,
    assert,
    fs,
  ),
);
function test() {
  db = new SQL.Database();
  db.run(schema);
  loadBatch(seed());
  const count = () => single("select count(*) n from audit").n;
  for (const source of ["orders", "events", "bills"]) {
    const name = "example-" + source + ".csv",
      data = parseFeed(source, name, fs.readFileSync(name, "utf8"));
    const snapshot = JSON.stringify(
      db.exec(
        "select * from cases;select * from quarantine;select * from audit",
      ),
    );
    const p = runImport(source, data, true);
    assert.equal(
      JSON.stringify(
        db.exec(
          "select * from cases;select * from quarantine;select * from audit",
        ),
      ),
      snapshot,
    );
    const a = runImport(source, data, false);
    assert.equal(a.after, p.after);
    assert.equal(runImport(source, data, false).added, 0);
    assert.equal(a.added + a.duplicates + a.held, data.length);
    console.log(source, a);
  }
  assert.equal(count(), 6);
  assert.equal(
    single(
      "select count(*) n from cases where oid='LAB-1' and reason='Movement at delivery time'",
    ).n,
    1,
  );
  assert.equal(single("select sum(risk) n from cases").n, 1310830);
  assert.throws(() => parseFeed("orders", "x.csv", "id,id\na,b"));
  assert.throws(() => parseFeed("events", "x.csv", 'id,status\na,"bad'));
  assert.throws(() => parseFeed("bills", "x.json", "[null]"));
  assert.equal(
    runImport(
      "bills",
      parseFeed("bills", "x.json", '[{"id":"Q1","amount":"10 USD"}]'),
      false,
    ).held,
    1,
  );
  assert.equal(
    runImport(
      "orders",
      parseFeed("orders", "x.json", JSON.stringify(seed().orders)),
      false,
    ).added,
    0,
  );
  const order = {
    id: "NO-SCAN",
    carrier_name: "Atlas",
    due: "20/11/2026",
    state: "Open",
    tier: "Enterprise",
    value: "100.05",
    rate: "300 USD",
  };
  assert.equal(runImport("orders", [order], false).added, 1);
  assert.equal(
    single("select risk from cases where oid='NO-SCAN' and kind='SLA breach'")
      .risk,
    1001,
  );
  assert.equal(
    single(
      "select risk from cases where oid='NO-SCAN' and reason='No tracking records'",
    ).risk,
    0,
  );
  const equivalent = parseFeed(
    "orders",
    "test.csv",
    "id,carrier,tier,due,rate,value,state\nNO-SCAN,Atlas,Enterprise,2026-11-20,300.00,100.05,Open",
  );
  assert.equal(runImport("orders", equivalent, false).duplicates, 1);
  assert.equal(runImport("orders", [{ ...order, rate: 301 }], false).held, 1);
  assert.equal(money("EUR 0.05"), 6);
  assert.throws(() => money("USD 1.005"));
  assert.throws(() => stamp("2026-11-31T01:01:01Z"));
  const scan = {
    order: order.id,
    id: "RETURN",
    status: "InTransit",
    time: "2026-11-10T02:00:00Z",
  };
  runImport(
    "events",
    [
      scan,
      {
        ...scan,
        id: "DISPATCH",
        status: "OutForDelivery",
        time: "2026-11-10T01:00:00Z",
      },
    ],
    false,
  );
  assert.equal(
    single(
      "select reason from cases where item='RETURN' and kind='Orphan or conflict'",
    ).reason,
    "Transit after final dispatch",
  );
  assert.equal(
    single(
      "select count(*) n from cases where reason='No tracking records' and oid='NO-SCAN'",
    ).n,
    0,
  );
  const bill = {
    id: "ADJ",
    order: order.id,
    time: scan.time,
    amount: "320 USD",
    type: "adjustment",
  };
  assert.equal(runImport("bills", [bill], false).held, 1);
  assert.equal(single("select count(*) n from bills where id='ADJ'").n, 0);
  const q = single(
    "select * from quarantine where raw like '%Q1%' and source='bills'",
  );
  const fixed = { id: "Q1", order: order.id, time: scan.time, amount: 301 };
  transaction(() => replay(q, fixed));
  assert.throws(
    () => transaction(() => replay(q, { ...fixed, id: "Q2" })),
    /Already replayed/,
  );
  assert.equal(single("select count(*) n from bills where id='Q2'").n, 0);
  assert.equal(single("select count(*) n from cases where item='Q1'").n, 0);
  db.run(
    "create trigger test_failure before insert on bills when new.id='FAIL' begin select raise(abort,'storage failure');end;",
  );
  assert.throws(
    () =>
      runImport(
        "bills",
        [
          { ...fixed, id: "TEMP" },
          { ...fixed, id: "FAIL" },
        ],
        false,
      ),
    /storage failure/,
  );
  assert.equal(single("select count(*) n from bills where id='TEMP'").n, 0);
  upgradeViews();
  assert.ok(single("select count(*) n from workflow").n > 0);
  const credit = parseFeed(
    "credits",
    "sample.csv",
    fs.readFileSync("example-credits.csv", "utf8"),
  )[0];
  const submit = (r, preview = false) => runImport("credits", [r], preview);
  const ref = "Billing overcharge:COPY-68";
  const balance = () =>
    single("select outstanding from balances where ref=?", [ref]).outstanding;
  assert.equal(submit(credit, true).held, 1);
  audit(ref, "Approve Dispute");
  const audits = count();
  const preview = submit(credit, true);
  assert.equal(preview.balance - preview.remaining, 10000);
  assert.equal(count(), audits);
  assert.equal(balance(), 54000);
  assert.equal(submit(credit).added, 1);
  assert.equal(balance(), 44000);
  assert.equal(
    submit(
      parseFeed(
        "credits",
        "ledger.json",
        JSON.stringify([{ ...credit, id: "demo-cr-001", amount: 100 }]),
      )[0],
    ).duplicates,
    1,
  );
  assert.equal(submit({ ...credit, amount: 101 }).held, 1);
  for (const amount of ["EUR 20", "0", "440.01", "-5"])
    assert.equal(submit({ ...credit, id: "TEST", amount }).held, 1);
  const unmatched = { id: "OTHER", invoice: "UNKNOWN", amount: "440" };
  assert.equal(submit(unmatched).held, 1);
  const held = single(
    "select * from quarantine where source='credits' and raw like '%UNKNOWN%'",
  );
  transaction(() => replay(held, { ...unmatched, invoice: credit.invoice }));
  assert.equal(balance(), 0);
  assert.equal(submit(unmatched).duplicates, 1);
  assert.equal(single("select recovered from recovery").recovered, 54000);
  assert.equal(
    single("select count(*) n from audit where detail like '%Credit ledger%'")
      .n,
    2,
  );
  console.log("PASS import tests including credit ledger");
}
