const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
async function run() {
  const channel = process.env.CHANNEL || "chrome";
  const browser =
    channel === "firefox"
      ? await require("playwright").firefox.launch()
      : await chromium.launch({ channel, headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e.message);
    });
    p.setDefaultTimeout(9000);
    const click = (t) => p.getByText(t, { exact: false }).first().click();
    await p.goto(require("url").pathToFileURL(__dirname + "/index.html").href);
    await p.waitForSelector("tbody tr");
    assert.equal(await p.locator("tbody tr").count(), 48);
    assert.equal(await p.locator(".hero b").innerText(), "$13,058.30");
    await p.screenshot({ path: process.env.PREVIEW || "preview.png" });
    for (const [i, v] of [
      "Cobalt",
      "Enterprise",
      "Billing overcharge",
    ].entries())
      await p.locator("select").nth(i).selectOption({ label: v });
    await p.locator("tbody button").first().click();
    assert.equal(await p.locator("dialog article").count(), 3);
    assert.equal(
      await p
        .locator("dialog button")
        .filter({ hasText: /credit/i })
        .count(),
      0,
    );
    await click("Approve Dispute");
    for (const a of ["Escalate", "Mark Resolved"]) {
      await p.locator("tbody button").first().click();
      await click(a);
    }

    await click("Recovery");
    assert.match(await p.locator("#page").innerText(), /Waiting for credit/);
    await click("Overview");
    await p.locator("tbody button").first().click();
    await click("Record credit");
    assert.match(await p.locator(".error").innerText(), /reference/);
    await p.locator("#notes").fill("TEST-CREDIT");
    p.once("dialog", (d) => d.accept());
    await click("Record credit");
    await click("Recovery");
    assert.equal(await p.locator(".metric").nth(2).innerText(), "$540.00");
    await click("Overview");
    await p.locator(".filters button").click();
    await p.locator(".queue input").fill("COPY-68");
    assert.equal(await p.locator("tbody tr:visible").count(), 1);
    const download = p.waitForEvent("download");
    await click("Export CSV");
    assert.equal((await download).suggestedFilename(), "exceptions.csv");
    for (const label of [
      "Trace a late",
      "Compare duplicate",
      "Check a stalled",
    ]) {
      await click("Quick tour");
      await click(label);
      await p.locator("dialog article").first().waitFor();
      await p.keyboard.press("Escape");
    }
    assert.equal(
      await p
        .locator("dialog button")
        .filter({ hasText: /credit/i })
        .count(),
      0,
    );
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
    assert.equal(await p.locator("article").count(), 6);
    await click("Briefing & emails");
    assert.equal(await p.locator("article").count(), 6);
    p.on("dialog", (d) => d.accept());
    await click("Reset demo");
    assert.equal(await p.locator("tbody tr").count(), 48);
    await click("Action desk");
    await p.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await p.locator("#forecast").innerText(), "$4,828.51");
    if (process.env.DESK)
      await p.screenshot({ path: process.env.DESK, fullPage: false });
    await p.locator("#prevent").press("Home");
    assert.equal(await p.locator("#forecast").innerText(), "$3,188.25");
    await click("Simulate interruption");
    await click("Restore and replay");
    await p.getByText(/Replay complete/).waitFor();
    await click("Overview");
    await p.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= 390),
    );
    for (const width of [360, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 844 });
      for (const tab of [
        "Action desk",
        "Recovery",
        "Quarantine",
        "Briefing & emails",
        "Audit log",
        "Overview",
      ]) {
        await p.locator("nav").getByText(tab).click();
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          tab + " " + width,
        );
      }
    }
    await p.locator(".insight summary").click();
    await p.locator(".bar").first().click();
    assert.equal(await p.locator("tbody tr").count(), 21);
    await p.evaluate(() =>
      localStorage.setItem("swiftship-nov-v3", "invalid!"),
    );
    await p.reload();
    await p.getByText(/Saved data could not/).waitFor();
    assert.equal(await p.locator("tbody tr").count(), 48);
    assert.deepEqual(errors, []);
    console.log(
      "PASS: dashboard, filters, evidence, workflow, simulation, replay, reload, briefing, reset, mobile",
    );
  } finally {
    await browser.close();
  }
}
run();
