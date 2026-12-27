// Local assets only. Never write test scores, send form data, or retain a browser profile.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {chromium}=require("playwright");
const site="https://abkimc.github.io/hanoi-reachy-study/";
const js=fs.readFileSync("study.js","utf8");
const ctx={window:{},pegCount:3};
vm.runInNewContext(fs.readFileSync("lines.js","utf8")+"\n"+js.slice(js.indexOf("const topDisk"),js.indexOf("function draw")),ctx);
for(const n of [3,5,6]){
  const start=Array(n).fill(0);
  assert.equal(ctx.distance(start),2**n-1);
  const colors=["orange","coral","teal","purple","yellow","blue"];
  for(let i=0;i<3**n;i++){
    let s=i.toString(3).padStart(n,"0").split("").map(Number);
    const h=ctx.solve(s);
    if(s.every(x=>x===2)){assert(!h);continue}
    assert.equal(s.indexOf(h.from),h.disk);
    assert(s.indexOf(h.to)<0||s.indexOf(h.to)>h.disk);
    assert.equal(ctx.distance(h.next),ctx.distance(s)-1);
    const k="collaborative-"+[h.disk,h.from+1,h.to+1].join("-");
    assert(ctx.window.REACHY_LINES[k].includes(colors[h.disk]+" ring from peg "+(h.from+1)+" to peg "+(h.to+1)));
    for(const v of ["lily","atlas"])assert(fs.statSync("media/voice/"+v+"/"+k+".wav").size>1000);
  }
  console.log(n+" rings: "+3**n+" board states checked");
}
(async()=>{
 const b=await chromium.launch({channel:"chrome"});
 try{
  for(const kind of ["timing","keyboard","mouse","touch","audio","full"]){
   const touch=kind==="touch";
   const page=await b.newPage({viewport:{width:touch?350:1100,height:touch?680:820},hasTouch:touch,serviceWorkers:"block",reducedMotion:kind==="audio"?"reduce":"no-preference"});
   const errors=[],posts=[];
   page.on("pageerror",e=>errors.push(e.message));
   page.setDefaultTimeout(4500);
   await page.route("**/*",route=>{
     const req=route.request();
     if(req.method()!=="GET"){posts.push(req.method());return route.abort()}
     if(!req.url().startsWith(site))return route.abort();
     const file=new URL(req.url()).pathname.slice("/hanoi-reachy-study/".length)||"index.html";
     if(kind==="audio" && file.endsWith(".wav"))return route.abort();
     return fs.existsSync(file)?route.fulfill({path:file}):route.abort();
   });
   await page.clock.install();
   const click=async s=>page.locator(s).first().click(), peg=i=>'[data-peg="'+i+'"]', go=async(a,b)=>{await click(peg(a));await click(peg(b))};
   const caption=()=>page.innerText("#reply"), skip=ms=>page.clock.fastForward(ms);
   await page.goto(site+"?preview="+(kind==="full"?"full":"lily-collaborative"+(kind==="timing"?"":"-passive")));
   assert.match(await page.innerText("#participant"),/no uploads/);
   if(kind==="full"){
     await click("#preRatings label");await click(".consent input");await click("#baseline button");
     await click("#start");await skip(120500);await click("#midRatings label");await click("#checkpoint button");
   }
   await skip(30000);
   assert.equal(await page.locator(".peg:disabled").count(),3);
   assert.equal(await page.innerText("#timer"),"3:00");
   await click("#start");
   if(kind==="timing"){
    await skip(13700);assert(await page.isHidden("#offer"));
    await skip(1650);assert(await page.isVisible("#offer"));
    await click("#dismiss");await skip(8000);
    assert(!/orange/.test(await caption()));
    await skip(2500);assert.match(await caption(),/orange/);
    await go(0,2);assert.match(await caption(),/Nice move/);
    await go(0,2);assert.match(await page.innerText("#moveNote"),/larger/);
    assert.equal(await page.innerText("#moves"),"1 move");
    await skip(15500);assert(await page.isVisible("#offer"));
    await click("#accept");assert.match(await caption(),/coral ring/);
    await skip(11500);assert.match(await caption(),/coral ring/);
   }else if(kind==="keyboard"){
    await page.fill("#question","Can a larger ring go on a smaller one?");await click("#send");
    assert.match(await caption(),/larger ring.*orange ring/);
    await click("#hint");await click("#hint");
    await page.locator(peg(0)).press("Enter");await page.locator(peg(2)).press("Space");
    assert.equal(await page.innerText("#moves"),"1 move");
    assert.match(await caption(),/Nice move/);
    await skip(27000);assert(await page.isHidden("#offer"));assert(!/coral ring/.test(await caption()));
   }else if(kind==="mouse"||touch){
    const box=await page.locator('[data-disk="0"]').boundingBox(), target=await page.locator(peg(2)).boundingBox();
    const a={x:box.x+box.width/2,y:box.y+box.height/2},z={x:target.x+target.width/2,y:target.y+target.height/2};
    if(touch){
      const c=await page.context().newCDPSession(page);
      const fire=(type,points)=>c.send("Input.dispatchTouchEvent",{type,touchPoints:points});
      await fire("touchStart",[a]);await fire("touchMove",[{x:a.x+20,y:a.y}]);await fire("touchMove",[z]);await fire("touchEnd",[]);
    }else{
      await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(z.x,z.y,{steps:15});await page.mouse.up();
    }
    await page.waitForFunction(()=>document.querySelector('[data-peg="2"] [data-disk="0"]'));
    assert.equal(await page.innerText("#moves"),"1 move");
   }else if(kind==="audio"){
     await click("#hint");await page.waitForFunction(()=>document.querySelector("#voiceStatus").innerText.includes("unavailable"));
     assert.match(await caption(),/orange ring/);
     assert(await page.evaluate(()=>document.getElementById("robot").paused));
     await click("#sound");await click("#hint");assert.match(await caption(),/orange ring/);
   }else{
     await skip(180100);await page.selectOption("#perceived","unheard");
     for(const item of await page.locator("#followup fieldset:visible").all())await item.locator("label").first().click();
     await click("#followup button");await click("#bonusStart");await click("#start");await click("#hint");
     await go(0,1);await click("#stop");await click("#bonusRatings fieldset:first-child label");await click("#bonusRatings fieldset:last-child label");
     await click("#bonusSurvey [type=submit]");assert.match(await page.innerText("#saveStatus"),/Nothing was uploaded/);
   }
   assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
   assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
   console.log(kind+" PASS. No uploads.");await page.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
