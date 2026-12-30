const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');

const path=require('node:path');
const root=__dirname;
const output=path.join(root,'frontend-qa');
fs.mkdirSync(output,{recursive:true});
(async()=>{
  const url='https://swiftship.test';
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    const p=await browser.newPage();
    await require('./fixture.cjs')(p);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    for(const [w,h] of [[1440,900],[1280,720],[1024,768],[768,1024],[390,844],[360,640]]){
      await p.setViewportSize({width:w,height:h});await p.goto(url);await p.evaluate(()=>document.fonts.ready);
      const metrics=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,cta:document.querySelector('.enter').getBoundingClientRect().bottom,footer:document.querySelector('footer').getBoundingClientRect().bottom,loaded:performance.getEntriesByType('resource').some(r=>r.name.endsWith('freight-terminal.webp')&&r.decodedBodySize>0),fonts:['Instrument Serif','Manrope','IBM Plex Mono'].every(f=>document.fonts.check('16px "'+f+'"'))}));
      assert.ok(metrics.sw<=w,JSON.stringify(metrics));assert.ok(metrics.loaded);assert.ok(metrics.fonts);if(w>=901){assert.ok(metrics.sh<=h+1,JSON.stringify(metrics));assert.ok(metrics.footer<=h+1)}
      await p.screenshot({path:path.join(output,'welcome-'+w+'.png'),fullPage:true});
      await p.getByRole('link',{name:/Enter workspace/}).click();await p.waitForSelector('tbody tr');assert.equal(await p.locator('tbody tr').count(),48);assert.equal(await p.locator('.hero b').innerText(),'$13,058.30');assert.ok(p.url().endsWith('/workspace.html'));
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'dashboard overflow '+w);
      await p.screenshot({path:path.join(output,'workspace-'+w+'.png')});
      console.log(w+'x'+h+' PASS: welcome '+JSON.stringify(metrics)+'; workspace baseline and width');
    }
    await p.setViewportSize({width:1360,height:900});await p.goto(url+'/workspace');await p.waitForSelector('tbody tr');
    await p.getByRole('button',{name:'Simulate dirty feed'}).click();await p.waitForFunction(()=>document.querySelector('#notice').textContent.includes('TEST-1'));
    const changed=await p.locator('.hero b').innerText();await p.goto(url);await p.getByRole('link',{name:/Enter workspace/}).click();await p.waitForSelector('tbody tr');assert.equal(await p.locator('.hero b').innerText(),changed);await p.reload();await p.waitForSelector('tbody tr');assert.equal(await p.locator('.hero b').innerText(),changed);
    assert.deepEqual(errors,[]);console.log('PASS: direct route, refresh, same-origin persistence across welcome/workspace, no uncaught page errors');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
