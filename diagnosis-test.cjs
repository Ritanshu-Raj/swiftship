const fs = require("fs"),
  assert = require("assert/strict");
process.chdir(__dirname);
require("./vendor/sql-wasm-inline.js")().then((SQL) =>
  new Function(
    "SQL",
    "assert",
    ["seed", "schema", "engine", "baseline", "diagnosis"]
      .map((f) => fs.readFileSync(f + ".js", "utf8"))
      .join("\n") +
      "\nreturn (" +
      test.toString() +
      ")()",
  )(SQL, assert),
);
async function test() {
  db = new SQL.Database();
  db.run(schema);
  const batch = seed();
  loadBatch(batch);
  for (const [source, reason] of Object.entries({
    orders: "Missing or unsupported carrier",
    events: "Expected a valid November 2026 UTC timestamp",
    bills: "Expected USD or EUR with up to two decimals",
  })) {
    const q = single("select * from quarantine where source=?", [source]);
    assert.equal(q.reason, reason);
    assert.deepEqual(JSON.parse(q.raw), batch[source].at(-1));
  }
  assert.equal(
    single(
      "select count(*) n from cases c join orders o on c.oid=o.id where kind='SLA breach' and risk<>case o.tier when 'Enterprise' then o.value/10 else o.value/20 end",
    ).n,
    0,
  );
  for (const [k, expected] of Object.entries({
    carrier: { Beacon: 469795, Cobalt: 430090, Atlas: 360345, Unknown: 45600 },
    kind: {
      "SLA breach": 820130,
      "Billing overcharge": 425100,
      "Orphan or conflict": 45600,
      "Stalled shipment": 15000,
    },
  })) {
    assert.deepEqual(
      Object.fromEntries(
        rows(
          "select " + k + " label,sum(risk) total from cases group by " + k,
        ).map((r) => [r.label, r.total]),
      ),
      expected,
    );
  }
  const mock = (prompt) => ({
    availability: async () => "available",
    create: async () => ({ prompt }),
  });
  for (const c of rows("select * from cases order by risk desc,ref limit 3")) {
    const d = diagnosis(c);
    assert.ok(d.valid);
    assert.equal(await localDraft(c, null), d.note);
    assert.equal(
      await localDraft(
        c,
        mock(async () => {
          throw Error();
        }),
      ),
      d.note,
    );
    assert.equal(
      await localDraft(
        c,
        mock(async () => "SS-0000 $99.99"),
      ),
      d.note,
    );
    assert.notEqual(
      await localDraft(
        c,
        mock(async (p) => p.split("\n").at(-1)),
      ),
      d.note,
    );
    assert.ok(!diagnosis({ ...c, risk: c.risk + 1 }).valid);
    db.run("update bills set amount=amount+1 where oid=?", [c.oid]);
    assert.ok(!diagnosis(c).valid);
  }
  const added = {
    ...batch.orders[0],
    id: "NEW-01",
    state: "Open",
    due: "2026-11-02",
    carrier: "Atlas",
  };
  insert("orders", added);
  const c = single(
    "select * from cases where oid='NEW-01' and kind='SLA breach'",
  );
  assert.match(diagnosis(c).summary, /missing scans, invoice/);
  for (const response of [
    "Request the carrier’s exception report. $800",
    "2026-11-03",
    "SS-1060",
    "Request an itemised invoice.",
  ])
    assert.equal(
      await localDraft(
        c,
        mock(async () => response),
      ),
      diagnosis(c).note,
    );
  assert.match(
    await localDraft(
      c,
      mock(async (p) => p.split("\n").at(-1)),
    ),
    /Suggested follow-up/,
  );
  console.log(
    "PASS: raw records, rejection reasons, tier rules, breakdowns, grounding and fallback",
  );
}
