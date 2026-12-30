const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const root=__dirname;
const output=path.join(root,'frontend-qa');
fs.mkdirSync(output,{recursive:true});
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.ttf':'font/ttf','.csv':'text/csv'};
(async()=>{
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    let name=url.pathname==='/'?'index.html':url.pathname==='/workspace'?'workspace.html':url.pathname.slice(1);
    if(url.pathname==='/workspace.html'){res.writeHead(308,{Location:'/workspace'});res.end();return}
    if(url.pathname==='/workspace')name='workspace.html';
    let filename=path.join(root,name);
    if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)){res.writeHead(404);res.end();return}
    res.setHeader('Content-Type',mime[path.extname(filename)]||'application/octet-stream');res.end(fs.readFileSync(filename));
  });
  // /workspace.html is redirected to /workspace as Vercel cleanUrls would do.
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.CHANNEL?{channel:process.env.CHANNEL}:{})});
  try{
    const p=await browser.newPage();
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    for(const [w,h] of [[1440,900],[1280,720],[1024,768],[768,1024],[390,844],[360,640]]){
      await p.setViewportSize({width:w,height:h});await p.goto(url);await p.evaluate(()=>document.fonts.ready);
      const metrics=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,cta:document.querySelector('.enter').getBoundingClientRect().bottom,footer:document.querySelector('footer').getBoundingClientRect().bottom,loaded:document.querySelector('img').complete&&document.querySelector('img').naturalWidth>0,fonts:['Instrument Serif','Manrope','IBM Plex Mono'].every(f=>document.fonts.check('16px "'+f+'"'))}));
      assert.ok(metrics.sw<=w,JSON.stringify(metrics));assert.ok(metrics.loaded);assert.ok(metrics.fonts);if(w>=901){assert.ok(metrics.sh<=h+1,JSON.stringify(metrics));assert.ok(metrics.footer<=h+1)}
      await p.screenshot({path:path.join(output,'welcome-'+w+'.png'),fullPage:true});
      await p.getByRole('link',{name:/Enter workspace/}).click();await p.waitForSelector('tbody tr');assert.equal(await p.locator('tbody tr').count(),48);assert.equal(await p.locator('.hero b').innerText(),'$13,058.30');assert.ok(p.url().endsWith('/workspace'));
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'dashboard overflow '+w);
      await p.screenshot({path:path.join(output,'workspace-'+w+'.png')});
      console.log(w+'x'+h+' PASS: welcome '+JSON.stringify(metrics)+'; workspace baseline and width');
    }
    await p.setViewportSize({width:1360,height:900});await p.goto(url+'/workspace');await p.waitForSelector('tbody tr');
    await p.getByRole('button',{name:'Simulate dirty feed'}).click();await p.waitForFunction(()=>document.querySelector('#notice').textContent.includes('TEST-1'));
    const changed=await p.locator('.hero b').innerText();await p.goto(url);await p.getByRole('link',{name:/Enter workspace/}).click();await p.waitForSelector('tbody tr');assert.equal(await p.locator('.hero b').innerText(),changed);await p.reload();await p.waitForSelector('tbody tr');assert.equal(await p.locator('.hero b').innerText(),changed);
    assert.deepEqual(errors,[]);console.log('PASS: direct route, refresh, same-origin persistence across welcome/workspace, no uncaught page errors');
  }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
