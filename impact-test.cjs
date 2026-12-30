const assert = require("node:assert/strict");
const {chromium} = require("playwright");
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  try {
    const p=await browser.newPage({viewport:{width:1440,height:1050}});
    await require("./fixture.cjs")(p);
    p.on("pageerror", e=>console.error(e));
    await p.goto("https://swiftship.test/workspace");
    await p.waitForSelector("#loss",{timeout:25000});
    const metrics=()=>p.locator(".impactTotals strong").allTextContents();
    assert.deepEqual(await metrics(),["$13,058.30","$0.00","$13,058.30"]);
    assert.match(await p.innerText(".benchmark"),/4,941\.70 below/);
    assert.equal(await p.locator(".nextFix").count(),3);
    assert.equal(await p.locator(".fall").count(),7);
    await p.screenshot({path:process.env.IMPACT_PREVIEW || "frontend-qa-impact.png"});
    const lead=p.locator("#priority button").first();
    assert.match(await lead.innerText(),/Enterprise · Still open/);
    await lead.click();
    assert.equal(await p.locator("dialog article").count(),3);
    await p.click(".close");
    await p.evaluate(()=>{
      const ref="Billing overcharge:COPY-68";
      audit(ref,"Approve Dispute");
      postCredit(ref,"PAY-1",10000);
      postCredit(ref,"PAY-2",5000);
      save();overview();
    });
    assert.deepEqual(await metrics(),["$13,058.30","$150.00","$12,908.30"]);
    await p.locator(".nextFix").nth(1).click();
    assert.deepEqual(await metrics(),["$4,251.00","$150.00","$4,101.00"]);
    await p.locator(".filters button").click();
    await p.getByText("Simulate dirty feed").click();
    await p.locator("nav").getByText("Quarantine").click();
    await p.getByText("Re-run November sample").click();
    await p.reload();
    await p.locator("nav").getByText("Audit log").click();
    const values=await p.locator(".batchLine").evaluateAll(list=>list.slice(1).map(row=>Array.from(row.querySelectorAll("b"),b=>Number(b.innerText))));
    assert.deepEqual(values,[[421,0,418,3],[7,5,1,1],[421,415,3,3]]);
    console.log("PASS financial impact, filters, queue, recorded credits and batch history");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
