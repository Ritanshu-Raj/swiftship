const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
async function run() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e.message);
    });
    p.setDefaultTimeout(5000);
    const click = (t) => p.getByText(t, { exact: false }).first().click();
    await p.goto(require("url").pathToFileURL(__dirname + "/index.html").href);
    await p.waitForSelector("tbody tr");
    assert.equal(await p.locator("tbody tr").count(), 48);
    assert.equal(await p.locator(".hero b").innerText(), "$13,159.00");
    await p.screenshot({ path: process.env.PREVIEW || "preview.png" });
    for (const [i, v] of [
      "Cobalt",
      "Enterprise",
      "Billing overcharge",
    ].entries())
      await p.locator("select").nth(i).selectOption({ label: v });
    await p.locator("tbody button").first().click();
    assert.equal(await p.locator("dialog article").count(), 3);
    await click("Approve Dispute");
    for (const a of ["Escalate", "Mark Resolved"]) {
      await p.locator("tbody button").first().click();
      await click(a);
    }
    await click("Simulate dirty feed");
    await click("Quarantine");
    await click("Edit & replay");
    await click("Replay record");
    assert.match(await p.locator(".error").innerText(), /USD/);
    const box = p.locator("textarea");
    await box.fill((await box.inputValue()).replace("$?", "220 USD"));
    await click("Replay record");
    await p.reload();
    await click("Audit log");
    assert.equal(await p.locator("article").count(), 5);
    await click("Briefing & emails");
    assert.equal(await p.locator("article").count(), 5);
    p.on("dialog", (d) => d.accept());
    await click("Reset demo");
    assert.equal(await p.locator("tbody tr").count(), 48);
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= 390),
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: dashboard, filters, evidence, workflow, simulation, replay, reload, briefing, reset, mobile",
    );
  } finally {
    await browser.close();
  }
}
run();
