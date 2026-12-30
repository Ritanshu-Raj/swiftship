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
  console.log("PASS import tests");
}
