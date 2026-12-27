const { chromium }=require('playwright'), fs=require('fs'), assert=require('node:assert/strict');
// All test data stays in memory. No screenshots, scores or result files.
const site="https://abkimc.github.io/hanoi-reachy-study/";
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
 for(const [arm,scenario] of [[3,"none"],[1,"contact"],[2,"button"],[1,"accept"],[0,"auto"],[3,"wrong"]]){
 const width=[390,1300,1300,390][arm];
 const p=await b.newPage({viewport:{width,height:width===390?844:900},hasTouch:width<500});
 p.setDefaultTimeout(4000);
 const errors=[], records=[];
 p.on('pageerror',e=>{errors.push(e);console.log(e)});
 await p.route('**/*', async r=>{
 let url=new URL(r.request().url());
 if(url.href.startsWith(site)){
 const f=url.pathname.slice('/hanoi-reachy-study/'.length)||'index.html';
 if(!fs.existsSync(f))return r.abort();
 return r.fulfill({path:f});
 }
 if(url.hostname==='script.google.com'){
 const form=new URLSearchParams(r.request().postData());
 const rec=JSON.parse(form.get('payload'));
 const fail=scenario==='button' && rec.stage==='bonus_feedback' && !records.some(x=>x.stage==='bonus_feedback');
 records.push(rec);
 return r.fulfill({contentType:'text/html',body:'<script>parent.postMessage({nonce:"'+form.get('nonce')+'",ok:'+(!fail)+'},"https://abkimc.github.io")</script>'});
 }
 return r.abort();
 });
 const checkWidth=async name=>{assert(await p.evaluate(()=>document.body.scrollWidth<=window.innerWidth))};
 await p.clock.install();await p.goto(site+'class.html');

 assert.equal(p.url(),site);
 assert.match(await p.innerText('#baseline button'),/Hear the rules/);
 await p.evaluate(voice=>{const c=Crypto.prototype.getRandomValues; Crypto.prototype.getRandomValues=function(a){if(a.length===1){a[0]=voice;return a}return c.call(this,a)}},arm);



 const age=[23,42,null,null][arm],sex=['Female',null,'Prefer not to say',null][arm];
 await p.fill('#age','22.5');assert(!(await p.locator('#age').evaluate(e=>e.validity.valid)));
 await p.fill('#age',age===null?'':String(age));if(sex)await p.selectOption('#sex',sex);
 await checkWidth('demographics');
 const click=s=>p.locator(s).first().click();
 await click('#preRatings label');await click('#baseline input[type=checkbox]');await click('#baseline button');
 assert.equal(await p.locator('.disk').count(),3);
 assert.equal(await p.locator('.peg:disabled').count(),3);
 assert(await p.isVisible('#hearRules'));await p.waitForFunction(()=>!document.querySelector('audio').paused && document.querySelector('audio').currentTime > 0);
 await checkWidth('orientation');assert.equal(await p.innerText('#timer'),'2:00');assert.match(await p.getAttribute('#coachVoice','src'),/hello/);
 if(scenario==='auto'){await p.waitForFunction(()=>document.getElementById('start').innerText==='Start round 1',null,{timeout:30000});assert.match(await p.innerText('#reply'),/seven moves.*thirty-one moves/);assert.equal(await p.innerText('#timer'),'2:00');}
 await click('#hearRules');await click('#sound');assert(await p.isVisible('.board-panel details p'));await click('#sound');await click('#start');
 assert.equal(await p.innerText('#timer'),'2:00');assert(await p.isHidden('#coachPanel'));assert(await p.evaluate(()=>document.querySelector('audio').paused && document.querySelector('#robot').paused)); for(const peg of [0,2,0,1,2,1,0,2,1,0,1,2,0,2])await click('[data-peg="'+peg+'"]');

 await click('#midRatings label');await click('#checkpoint button');
 assert.equal(await p.locator('.disk').count(),5);
 assert.equal(await p.locator('.peg:disabled').count(),3);
 await p.waitForTimeout(450);
 await checkWidth('join-'+scenario);
 assert.match(await p.innerText('#reply'),/Welcome back/);
 assert.match(await p.getAttribute('#coachVoice','src'),/rejoin/);
 assert.equal(await p.innerText('#timer'),'3:00');
 await click('#start');
 await p.clock.fastForward(15100);
 assert.equal(await p.isVisible('#offer'),arm<2);
 if(scenario==='contact')await click('#dismiss');
 if(scenario==='accept')await click('#accept');
 if(scenario!=='contact')await p.clock.fastForward(10100);
 if(scenario==='button'||scenario==='wrong')await click('#hint');
 const clue=!['none','contact'].includes(scenario);
 if(clue){
   assert.match(await p.innerText('#reply'),/orange ring from peg 1 to peg 3/);
   await p.waitForTimeout(200);
   await click('[data-peg="0"]');await click(scenario==='wrong'?'[data-peg="1"]':'[data-peg="2"]');
   if(scenario!=='wrong')assert.match(await p.innerText('#reply'),/Nice move/);
   await p.waitForTimeout(200);
 }
 if(scenario==="accept"){
   const steps=[];
   function solveFive(n,a,b,c){if(n){solveFive(n-1,a,c,b);steps.push([a,b]);solveFive(n-1,c,b,a)}}
   solveFive(5,0,2,1);
   for(const [a,b] of steps.slice(1)) for(const peg of [a,b]) await click('[data-peg="'+peg+'"]');
   assert.match(await p.innerText('#outcome'),/31 moves/);
 }else await click('#stop');
 await p.selectOption('#perceived',scenario==='none'?'unheard':'uncertain');
 await checkWidth('post-'+scenario);
 assert.equal(await p.locator('#postRatings fieldset:visible').count(),clue?8:3);
 for(const f of await p.locator('#followup fieldset:visible').all())await f.locator('label').first().click();
 assert(await p.isHidden('#challenge'));
 await click('#followup button');
 await p.getByText('Session saved to Google Forms.',{exact:false}).waitFor();
 assert.equal(records.length,5);
 const after=records.find(r=>r.stage==='after'), task=records.find(r=>r.stage==='assisted');
 assert.equal(task.disks,5);assert.equal(task.events.find(e=>e.type==='task_started').remaining,31);
 const api={};require('vm').runInNewContext(fs.readFileSync('integrations/Code.gs','utf8'),api);
 const m=api.metrics_(task), ratings=api.metrics_(after);
 assert.equal(after.exposure,clue?'clue':scenario);
 assert.equal(after.exposure,m.exposure);
 assert.equal(m.cheers,Number(clue&&scenario!=='wrong'));
 assert.equal(m.followed,m.cheers);
 assert.equal(m.automatic,Number(scenario==='auto'));
 assert.equal(m.accepted,Number(scenario==='accept'));
 assert.equal(ratings.rapport,clue?1:undefined);
 assert.equal(ratings.lead,scenario==='none'?undefined:1);
 assert.equal(ratings.direction,clue?1:undefined);
 await checkWidth('bonusInvite');
 if(['none','contact','button'].includes(scenario)){
   await click('#bonusStart');
   assert.equal(await p.locator('.disk').count(),6);
   assert.equal(await p.locator('.peg:disabled').count(),3);
   assert.equal(await p.innerText('#timer'),'5:00');
   assert.match(await p.innerText('#reply'),/six rings.*sixty-three moves/);
   assert.match(await p.getAttribute('#coachVoice','src'),/bonus\.wav/);
   await checkWidth('bonusBoard');
   await click('#start');
   if(scenario==='none'){
     const steps=[];
     function solve(n,a,b,c){if(n){solve(n-1,a,c,b);steps.push([a,b]);solve(n-1,c,b,a)}}
     solve(6,0,2,1);
     for(const [i,[a,b]] of steps.entries()){
       if(i===31){
         await click('#hint');
         assert.match(await p.innerText('#reply'),/blue ring from peg 1 to peg 3/);
         await p.waitForFunction(()=>document.querySelector('audio').currentTime>0);
       }
       for(const peg of [a,b])await click('[data-peg="'+peg+'"]');
     }
     assert.match(await p.innerText('#outcome'),/63 moves/);
   }else if(scenario==='contact')await p.clock.fastForward(300100);
   else await click('#stop');
   await p.getByText('Bonus saved.',{exact:false}).waitFor();
   assert.equal(records.length,6);
   const bonus=records.at(-1);
   assert.equal(api.metrics_(bonus).roundName,'bonus');
   if(scenario==='none'){
     const score=api.metrics_(bonus);
     assert.equal(score.moves,63);
     assert.equal(score.requests,1);
     assert.equal(score.followed,1);
     assert.equal(score.bonusParent,task.id);
   }
   assert.equal(bonus.outcome,({none:'solved',contact:'time_limit',button:'stopped'})[scenario]);
   assert.equal(bonus.disks,6);
   assert.notEqual(bonus.id,task.id);
   assert.equal(bonus.events[0].parentId,task.id);
   assert.equal(bonus.events.find(e=>e.type==='task_started').remaining,63);
   assert.deepEqual(bonus.assignment,task.assignment);
   assert(await p.isHidden('#followup'));
   assert.equal(await p.locator('#bonusSurvey fieldset:visible').count(),2);
   if(scenario==='contact'){
     await click('#skipBonusFeedback');
     assert.equal(records.length,6);
   }else{
     await click('#bonusSurvey [type=submit]');
     assert.equal(records.length,6);
     await click('#bonusSurvey [name=bonusUseful][value="6"] + span');
     await click('#bonusSurvey [name=bonusReuse][value="4"] + span');
     await click('#bonusSurvey [type=submit]');
     if(scenario==='button'){
       await p.getByText('Retry answers').click();
     }
     await p.getByText('Bonus answers saved.',{exact:false}).waitFor();
     if(scenario==='button')assert.deepEqual(records.at(-1),records.at(-2));
     assert.equal(records.at(-1).id,bonus.id);
     assert.equal(records.at(-1).stage,'bonus_feedback');
     assert.deepEqual(records.at(-1).ratings,{bonusUseful:6,bonusReuse:4});
     assert.equal(records.filter(x=>x.id===bonus.id && x.stage==='assisted').length,1);
   }
   assert(await p.isHidden('#bonusSurvey'));
 }else{
   await click('#leave');
   assert(await p.isHidden('#challenge'));
   assert.equal(records.length,5);
 }
 assert.equal(errors.length,0);

 console.log(scenario,"PASS",width,m.exposure,m.cheers);await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
