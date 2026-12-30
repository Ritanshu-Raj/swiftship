const assert = require("node:assert/strict");
const handler = require("./api/diagnose.js");
const facts = { issue: "late", invoice: true, delivered: true, scans: true };
async function request(body = facts) {
  const res = {
    setHeader() {},
    status(n) {
      this.code = n;
      return this;
    },
    json(result) {
      return { status: this.code, result };
    },
  };
  return handler(
    { method: "POST", headers: { "content-type": "application/json" }, body },
    res,
  );
}
(async () => {
  delete process.env.GEMINI_API_KEY;
  assert.equal((await request()).status, 503);
  process.env.GEMINI_API_KEY = "test-only";
  assert.equal((await request({ ...facts, raw: "extra" })).status, 400);
  assert.equal((await request({ ...facts, issue: "__proto__" })).status, 400);
  global.fetch = async () => {
    throw Error("offline");
  };
  assert.equal((await request()).status, 502);
  let calls = 0;
  for (const text of [
    "[1,1]",
    "[0,4]",
    '["$100",1]',
    '{"id":"foreign"}',
    "[1,0]",
  ]) {
    global.fetch = async (url, opts) => {
      calls++;
      assert.equal(opts.headers["x-goog-api-key"], "test-only");
      assert.ok(!opts.body.includes("test-only"));
      return {
        ok: true,
        json: async () => ({
          candidates: [
            { finishReason: "STOP", content: { parts: [{ text }] } },
          ],
        }),
      };
    };
    const answer = await request();
    assert.equal(answer.status, text === "[1,0]" ? 200 : 502);
  }
  assert.deepEqual((await request()).result, { issue: "late", plan: [1, 0] });
  assert.equal(calls, 5);
  console.log(
    "PASS Gemini handler: validation, offline, invalid output, success, cache (mock provider)",
  );
})();
