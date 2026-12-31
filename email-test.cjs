const assert = require("node:assert/strict");
const handler = require("./api/test-email.js");
const password = "local-fixture-password-12345";
const to = "owner@example.test";
Object.assign(process.env, {
  RESEND_API_KEY: "re_fixture",
  RESEND_TEST_EMAIL: to,
  SWIFTSHIP_SYNC_PASSWORD: password,
});
const calls = [];
let offline = false;
global.fetch = async (url, options) => {
  if (offline) throw Error("network");
  calls.push({ url, ...options });
  return { ok: true, json: async () => ({ id: "mock-123" }) };
};
async function call(body) {
  const res = {
    setHeader() {},
    status(status) {
      this.statusCode = status;
      return this;
    },
    json(json) {
      return { status: this.statusCode, json };
    },
  };
  return handler(
    { method: "POST", headers: { "content-type": "application/json" }, body },
    res,
  );
}
(async () => {
  const browser = await require("playwright").chromium.launch({
    executablePath: process.env.CHROMIUM,
  });
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(7000);
    await require("./fixture.cjs")(p);
    await p.route("**/api/test-email", async (r) =>
      r.fulfill(await call(r.request().postDataJSON())),
    );
    await p.goto("https://swiftship.test/workspace");
    await p.getByText("Briefing & emails").first().click();
    for (let i = 0; i < 2; i++) {
      await p.getByText("Preview test email").nth(i).click();
      const draft = await p.locator("dialog pre").textContent();
      const submit = async (pass, ok = true) => {
        await p.fill("#mailPassword", pass);
        p.once("dialog", (d) => (ok ? d.accept() : d.dismiss()));
        await p.getByText("Send test copy").click();
      };
      if (!i) {
        assert.equal(
          (await call({ password, draft, to: "another@example.test" })).status,
          400,
        );
        await submit(password, false);
        await submit("wrong");
        await p.getByText("Check the sync password.").waitFor();
        assert.equal(calls.length, 0);
        offline = true;
        await submit(password);
        await p.getByText(/Acceptance unknown/).waitFor();
        offline = false;
      }
      await submit(password);
      await p.getByText(/Accepted by Resend/).waitFor();
      assert.equal(await p.inputValue("#mailPassword"), "");
      const sent = calls.at(-1),
        msg = JSON.parse(sent.body);
      assert.equal(sent.url, "https://api.resend.com/emails");
      assert.deepEqual(msg.to, [to]);
      assert.ok(msg.text.endsWith(draft.slice(draft.indexOf("\n\n") + 2)));
      assert.ok(!sent.body.includes(password));
      await call({ password, draft });
      assert.equal(
        sent.headers["Idempotency-Key"],
        calls.at(-1).headers["Idempotency-Key"],
      );
      await p.keyboard.press("Escape");
    }
    await p.reload();
    await p.getByText("Audit log").first().click();
    assert.equal(await p.getByText(/Test accepted/).count(), 2);
    assert.ok(!(await p.locator("#page").innerText()).includes(password));
    console.log(
      "PASS email previews, cancellation, auth, fixed recipient, timeout, replay key, audit persistence (mock Resend)",
    );
  } finally {
    await browser.close();
  }
})();
