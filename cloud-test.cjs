const assert = require("node:assert/strict");
const handler = require("./api/workspace.js");
const pass = "synthetic-password-for-tests";
Object.assign(process.env, {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  SWIFTSHIP_SYNC_PASSWORD: pass,
});
let row;
global.fetch = async (url, opts) => {
  assert.equal(opts.headers.apikey, "sb_secret_test");
  assert.equal(url.pathname, "/rest/v1/swiftship_workspaces");
  const response = (status, data) => ({
    ok: status === 200,
    status,
    json: async () => data,
  });
  if (opts.method === "GET") return response(200, row ? [row] : []);
  if (opts.method === "POST" && row) return response(409, []);
  if (
    opts.method === "PATCH" &&
    url.searchParams.get("version") !== "eq." + row.version
  )
    return response(200, []);
  row = { ...row, ...JSON.parse(opts.body) };
  return response(200, [row]);
};
async function call(body) {
  const res = {
    setHeader() {},
    status(status) {
      this.code = status;
      return this;
    },
    json(json) {
      return { status: this.code, json };
    },
  };
  return handler(
    { method: "POST", headers: { "content-type": "application/json" }, body },
    res,
  );
}
module.exports = { call, pass };
if (require.main === module)
  (async () => {
    const db = new (await require("./vendor/sql-wasm-inline.js")()).Database();
    db.run("create table test(id)");
    const snapshot = Buffer.from(db.export()).toString("base64");
    const put = { password: pass, action: "save", version: 0, snapshot };
    const get = { password: pass, action: "restore" };
    assert.equal((await call({ ...get, password: "invalid" })).status, 401);
    assert.equal((await call(get)).status, 404);
    assert.equal((await call({ ...put, snapshot: "bad" })).status, 400);
    assert.equal((await call(put)).json.version, 1);
    assert.equal((await call(put)).status, 409);
    assert.equal((await call({ ...put, version: 1 })).json.version, 2);
    assert.equal((await call({ ...put, version: 1 })).status, 409);
    assert.equal((await call(get)).json.snapshot, snapshot);
    global.fetch = async () => {
      throw Error("offline");
    };
    assert.equal((await call(get)).status, 502);
    console.log("PASS workspace handler with simulated Supabase");
  })();
