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
    for (const source of ["orders", "events", "bills"]) {
      await click("Import data");
      await p.locator("#feed").selectOption(source);
      await p
        .locator("#upload")
        .setInputFiles(
          require("path").join(__dirname, "example-" + source + ".csv"),
        );
      const previous = await p.locator(".hero b").innerText();
      await click("Preview import");
      await p.locator("#apply").waitFor();
      assert.equal(await p.locator(".hero b").innerText(), previous);
      await click("Confirm import");
    }
    await p.reload();
    await p.waitForSelector("tbody tr");
    assert.equal(await p.locator(".hero b").innerText(), "$13,108.30");
    await click("Import data");
    await p.locator("#upload").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("["),
    });
    await click("Preview import");
    await p.waitForFunction(
      () => document.querySelector("#result").textContent.length > 0,
    );
    assert.ok(await p.locator("#apply").isHidden());
    await p.keyboard.press("Escape");
    await click("Action desk");
    for (const [k, v] of Object.entries({
      before: "60",
      after: "30",
      rate: "20",
    }))
      await p.locator("#effort [name=" + k + "]").fill(v);
    await click("Compare time");
    assert.match(
      await p.locator("#comparison").innerText(),
      /30 minutes saved.*\$10.00/,
    );
    p.once("dialog", (d) => d.accept());
    await click("Reset demo");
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
    await p.locator("#owner").fill("Finance");
    await click("Approve Dispute");
    for (const a of ["Escalate"]) {
      await p.locator("tbody button").first().click();
      assert.equal(await p.locator("#owner").inputValue(), "Finance");
      assert.equal(
        await p.getByText("Mark Resolved", { exact: true }).count(),
        0,
      );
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
    await click("Quick tour");
    await click("Trace a late");
    await click("Mark Resolved");
    await click("Simulate dirty feed");
    await click("Quarantine");
    await click("Edit & replay");
    await click("Replay record");
    assert.match(await p.locator(".error").innerText(), /USD/);
    await p.locator("[name=amount]").fill("220 USD");
    await click("Replay record");
    await p.reload();
    await p.waitForSelector("tbody tr");
    assert.equal(
      await p.evaluate(
        () =>
          single(
            "select owner from assignments where ref='Billing overcharge:COPY-68'",
          ).owner,
      ),
      "Finance",
    );
    await click("Audit log");
    assert.equal(await p.locator("article").count(), 6);
    for (const action of ["Approve Dispute", "Mark Resolved", "Escalate"])
      assert.ok((await p.locator("#page").innerText()).includes(action));
    await click("Briefing & emails");
    assert.equal(await p.locator(".analysis").count(), 3);
    await p.getByText("Prioritise checks with Gemini").first().click();
    assert.match(await p.locator(".plan").first().innerText(), /deployed site/);
    const web = await browser.newPage();
    try {
      await web.route("https://swiftship.test/**", async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/api/diagnose") {
          const body = route.request().postDataJSON();
          assert.deepEqual(body, {
            issue: "late",
            invoice: true,
            delivered: true,
            scans: true,
          });
          return route.fulfill({ json: { issue: "late", plan: [2, 1] } });
        }
        if (
          !/^\/[a-z0-9._/-]+$/i.test(path) ||
          path.includes("..") ||
          path === "/favicon.ico"
        )
          return route.abort();
        return route.fulfill({ path: require("path").join(__dirname, path) });
      });
      const actualFetch = global.fetch;
      const cloud = require("./cloud-test.cjs");
      const simulatedFetch = global.fetch;
      global.fetch = actualFetch;
      await web.route("**/api/workspace", async (route) => {
        global.fetch = simulatedFetch;
        try {
          await route.fulfill(await cloud.call(route.request().postDataJSON()));
        } finally {
          global.fetch = actualFetch;
        }
      });
      await web.goto("https://swiftship.test/index.html");
      web.on("dialog", (d) => d.accept());
      await web.waitForSelector("tbody tr");
      const sync = async (button, expected, password = cloud.pass) => {
        await web.getByRole("button",{name:"Cloud backup",exact:true}).click();
        await web.fill("#syncPassword", password);
        await web.click(button);
        await web
          .locator("#cloudResult")
          .filter({ hasText: expected })
          .waitFor({ timeout: 5000 });
        await web.keyboard.press("Escape");
      };
      await sync("#pushCloud", "Check the sync password", "wrong");
      await sync("#pushCloud", "Saved cloud version 1");
      await web.getByText("Simulate dirty feed").click();
      assert.equal(
        await web.evaluate(() => single("select count(*) n from orders").n),
        73,
      );
      await sync("#pullCloud", "Restored cloud version 1");
      await web.reload();
      await web.waitForSelector("tbody tr");
      assert.equal(
        await web.evaluate(() => single("select count(*) n from orders").n),
        72,
      );
      await sync("#pushCloud", "Saved cloud version 2");
      await web.evaluate(() =>
        localStorage.setItem("swiftship-nov-v4-cloud", "1"),
      );
      await sync("#pushCloud", "Cloud version changed");
      await web.route("**/api/workspace", (route) =>
        route.fulfill({ json: { snapshot: "broken", version: 3 } }),
      );
      await sync("#pullCloud", "Restore failed");
      assert.equal(
        await web.evaluate(() => single("select count(*) n from orders").n),
        72,
      );

      await web.getByText("Briefing & emails").first().click();
      const ai = web.getByText("Prioritise checks with Gemini").first();
      await ai.click();
      await web
        .getByText(/Gemini suggestions for SS-1070/)
        .waitFor({ timeout: 5000 });
      await web.route("**/api/diagnose", (r) =>
        r.fulfill({ json: { issue: "late", plan: [1, 9] } }),
      );
      await ai.click();
      await web.getByText(/response rejected/).waitFor({ timeout: 5000 });
    } finally {
      await web.close();
    }

    await p.locator(".analysis + button").first().click();
    await p.waitForFunction(
      () => !document.querySelector(".analysis + button").disabled,
    );
    assert.equal(await p.locator("article").count(), 6);
    p.once("dialog", (d) => d.dismiss());
    await click("Reset demo");
    assert.equal(
      await p.evaluate(() => single("select count(*) n from audit").n),
      6,
    );
    p.on("dialog", (d) => d.accept());
    await click("Reset demo");
    assert.equal(await p.locator("tbody tr").count(), 48);
    await click("Action desk");
    await p.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await p.locator("#forecast").innerText(), "$1,640.26");
    if (process.env.DESK)
      await p.screenshot({ path: process.env.DESK, fullPage: false });
    await p.locator("#prevent").press("Home");
    assert.equal(await p.locator("#forecast").innerText(), "$0.00");
    assert.equal(await p.locator("#collectable").innerText(), "$3,188.25");
    await click("Simulate interruption");
    assert.match(await p.locator("#drill").innerText(), /scans withheld/);
    await click("Restore and replay");
    assert.match(
      await p.locator("#drill").innerText(),
      /Verified 266 scans and \$13,058.30/,
    );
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
      localStorage.setItem("swiftship-nov-v4", "invalid!"),
    );
    await p.reload();
    await p.getByText(/Saved data could not/).waitFor();
    assert.equal(await p.locator("tbody tr").count(), 48);
    await p.evaluate(() => localStorage.clear());
    await p.reload();
    await p.waitForSelector("tbody tr");
    for (let i = 1; i <= 7; i++) await click("Simulate dirty feed");
    const figures = () =>
      p.evaluate(() => ({
        totalExposure: single("select sum(risk) n from cases").n,
        ...single("select * from recovery"),
        loaded: single("select count(*) n from bills where id='BAD-7'").n,
        held: single(
          "select count(*) n from quarantine where raw like '%BAD-7%'",
        ).n,
      }));
    const before = await figures();
    await click("Quarantine");
    await p
      .locator("article")
      .filter({ hasText: "BAD-7" })
      .getByRole("button")
      .click();
    assert.equal(await p.locator("[name=id]").inputValue(), "BAD-7");
    await p.locator("[name=amount]").fill("220 USD");
    await click("Replay record");
    const after = await figures();
    assert.equal(after.gross - before.gross, 22000);
    assert.equal(after.totalExposure - before.totalExposure, 22000);
    assert.equal(after.remaining - before.remaining, 22000);
    assert.equal(after.recovered, before.recovered);
    assert.equal(after.held, 0);
    assert.equal(after.loaded, 1);
    await p.reload();
    await p.waitForSelector("tbody tr");
    assert.deepEqual(await figures(), after);
    await click("Audit log");
    assert.equal(
      await p.getByText("BAD-7 · Replayed", { exact: true }).count(),
      1,
    );
    await click("Quarantine");
    assert.equal(
      await p.locator("article").filter({ hasText: "BAD-7" }).count(),
      0,
    );
    console.log({ before, after });
    await click("Reset demo");
    await click("Quick tour");
    await click("Compare duplicate");
    await click("Approve Dispute");
    await click("Recovery");
    await click("Import credit ledger");
    assert.equal(await p.locator("#feed").inputValue(), "credits");
    await p
      .locator("#upload")
      .setInputFiles(require("path").join(__dirname, "example-credits.csv"));
    await click("Preview import");
    await p.locator("#apply").waitFor();
    assert.match(await p.locator("#result").innerText(), /4,151.00/);
    await click("Confirm import");
    await p.reload();
    await click("Recovery");
    assert.equal(await p.locator(".metric").nth(2).innerText(), "$100.00");
    assert.equal(await p.locator(".metric").nth(3).innerText(), "$4,151.00");
    const savedCredits = await figures();
    await p.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw Error("quota");
      };
    });
    await click("Simulate dirty feed");
    assert.match(await p.locator("#notice").innerText(), /rolled back/);
    assert.deepEqual(await figures(), savedCredits);
    await p.reload();
    await p.waitForSelector("tbody tr");
    assert.deepEqual(await figures(), savedCredits);
    await p.evaluate(() =>
      localStorage.setItem("swiftship-nov-v4", "another-tab"),
    );
    await click("Simulate dirty feed");
    assert.match(await p.locator("#notice").innerText(), /rolled back/);
    assert.equal(
      await p.evaluate(() => localStorage.getItem("swiftship-nov-v4")),
      "another-tab",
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
