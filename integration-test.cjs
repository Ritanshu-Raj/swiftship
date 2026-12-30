const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const mount = require("./fixture.cjs");
const {call, pass} = require("./cloud-test.cjs");
const url = "https://swiftship.test/workspace";
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM});
  try {
    const create = async () => {
      const p = await browser.newPage();
      p.setDefaultTimeout(8000);
      p.on("dialog", d => d.accept());
      await mount(p);
      await p.route("**/api/workspace", async r => {
        const result = await call(r.request().postDataJSON());
        await r.fulfill(result);
      });
      await p.goto(url);
      await p.waitForSelector("tbody tr");
      return p;
    };
    const transfer = async (p, button, expected) => {
      await p.getByText("Cloud backup",{exact:true}).first().click();
      await p.fill("#syncPassword", pass);
      await p.click(button);
      await p.locator("#cloudResult").filter({hasText:expected}).waitFor();
      assert.equal(await p.inputValue("#syncPassword"), "");
      await p.click(".close");
    };
    const a = await create(), b = await create();
    await a.getByText("Simulate dirty feed").click();
    const amount = p => p.locator(".hero b").innerText();
    const changed = await amount(a);
    assert.notEqual(changed, await amount(b));
    await transfer(a, "#pushCloud", "Saved cloud version 1");
    await transfer(b, "#pullCloud", "Restored cloud version 1");
    await b.reload();
    assert.equal(await amount(b),changed);
    await transfer(a, "#pushCloud", "Saved cloud version 2");
    await transfer(b, "#pushCloud", "Cloud version changed");
    await b.route("**/api/workspace",r=>r.fulfill({json:{version:3,snapshot:"bad"}}));
    await transfer(b, "#pullCloud", "Restore failed");
    assert.equal(await amount(b),changed);
    await b.route("**/vendor/sql-wasm-inline.js",r=>r.abort());
    await b.reload();
    await b.getByText("Workspace could not open").waitFor();
    await b.unroute("**/vendor/sql-wasm-inline.js");
    await b.getByRole("button",{name:"Retry"}).click();
    assert.equal(await amount(b),changed);
    await b.locator("nav").getByText("Quarantine").click();
    await b.getByText("Re-run November sample").click();
    assert.match(await b.innerText("#notice"),/^0 added/);
    await b.getByText("Receive delayed ERP orders").click();
    assert.equal(await b.evaluate(()=>single("select count(*) n from cases where oid='WAIT-1'").n),0);
    await b.locator("nav").getByText("Briefing").click();
    for (const plan of [[0,2],[0,0]]) {
      await b.route("**/api/diagnose", r=>r.fulfill({json:{issue:"late",plan}}));
      await b.getByText("Prioritise checks with Gemini").first().click();
      await b.locator(".plan").first().filter({hasText:plan[1] ? "Gemini suggestions" : "response rejected"}).waitFor();
    }
    console.log("PASS two profiles, version conflicts, invalid restore, retry, replay, delayed ERP and Gemini response handling (mock providers)");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
