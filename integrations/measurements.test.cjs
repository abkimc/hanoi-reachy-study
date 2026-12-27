// Exercise the Forms writer with in-memory items. Never calls a network service.
const assert = require("node:assert/strict");
const vm = require("node:vm"), fs = require("node:fs");
const props = new Map([["FORM_ID","test"], ["SITE_ORIGIN","https://example.test"]]);
const rows = [], items = [];
let locked = false, duringSubmit;
const form = {
  getItems: () => items, getResponses: () => rows,
  createResponse() {
    const row = {};
    return {
      withItemResponse(answer) { Object.assign(row,answer); },
      getResponseForItem(item) { return { getResponse: () => row[item.getTitle()] }; },
      submit() {
        assert(!locked);
        if (duringSubmit) duringSubmit();
        rows.push(this);
      },
      row
    };
  }
};
const api = {
  FormApp: {openById: () => form},
  PropertiesService: {getScriptProperties: () => ({
    getProperty: k => props.get(k), setProperty: (k,v) => props.set(k,v), deleteProperty: k => props.delete(k)
  })},
  HtmlService: {XFrameOptionsMode:{},createHtmlOutput: html => ({setXFrameOptionsMode:()=>html})},
  LockService: {getScriptLock: () => ({
    waitLock() { assert(!locked); locked = true; },
    releaseLock() { assert(locked); locked = false; }
  })}
};
vm.runInNewContext(fs.readFileSync(__dirname+"/Code.gs","utf8")+"\nthis.fields = FIELDS;",api);
for (const title of Object.values(api.fields)) {
  const field = {createResponse: value => ({[title]:value})};
  items.push({getTitle:()=>title,asTextItem:()=>field,asParagraphTextItem:()=>field});
}
const id = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const assignment = {voice:"lily",style:"collaborative",initiative:"active"};
const events = [
  {type:"assignment",...assignment,round:"assisted"},
  {type:"task_started",soundEnabled:true,ms:0}, {type:"help_offered",ms:15005},
  {type:"offer_expired"}, {type:"automatic_hint",request:1,ms:25010},
  {type:"hint_shown",request:1,ms:25010,input:"automatic",disk:1,from:1,to:2},
  {type:"audio_started",request:1}, {type:"audio_ended",request:1},
  {type:"illegal_move"}, {type:"move",progress:true},
  {type:"hint_outcome",request:1,input:"automatic",followed:true,elapsedMs:900},
  {type:"help_requested",ms:31000,input:"typed"},
  {type:"hint_shown",request:2,ms:31000,input:"typed",disk:2,from:1,to:3},
  {type:"hint_superseded",request:2},
  {type:"hint_shown",request:3,ms:32000,input:"button",disk:2,from:1,to:3},
  {type:"hint_unresolved",request:3}
];
const base = {id,code:"TEST",condition:"friendly",assignment};
const task = {...base,stage:"assisted",disks:4,pegs:3,outcome:"stopped",durationMs:36000,events};
const post = {...base,stage:"after",ratings:{stress:0,understood:1,comfortable:7,coordinated:2,connected:6,reuse:4,warmth:3,competence:2},
              checks:{natural:5,initiative:7,direction:4,perceived:"feminine"}};
const result = api.doPost({parameter:{nonce:id,origin:"https://example.test",payload:JSON.stringify(task),validateOnly:"1"}});
assert.match(result,/"checked":true/);
assert.equal(rows.length,0);
duringSubmit = () => {
  duringSubmit = undefined;
  assert.throws(()=>api.recordStudyResponse(task),/in progress/);
  api.recordStudyResponse(post);
};
api.recordStudyResponse(task);
api.recordStudyResponse(task);
assert.equal(props.size,2);
assert.equal(rows.length,2);
const [p,t] = rows.map(r=>r.row);
assert.equal(p["Rapport mean"],"4");
assert.equal(p["Perceived initiative"],"7");
assert.equal(p["Perceived voice"],"feminine");
assert.equal(p["Current stress"],"0");
assert.equal(t["Voice"],"Lily");
assert.equal(t["Initiative"],"Active");
assert.equal(t["Help style"],"Collaborative");
assert.equal(t["First request (ms)"],"31000");
assert.equal(t["Scorable hints"],"1");
assert.equal(t["Hints followed"],"1");
assert.equal(t["Offers (ms)"],"15005");
assert.match(t[api.fields.clueLog],/25010 .* automatic .* yes .* 900; .*typed .*replaced.*button .*no move/);
console.log("Dry run, overlapping saves, retries, assignment, hint outcomes and survey ratings passed.");

const before = {...base,stage:"before",ratings:{stress:0}};
for (const sex of ["Female","Male","Intersex","Prefer not to say"]) {
  const demo = api.metrics_({...before,demographics:{age:24,sex}});
  assert.equal(demo.age,24);
  assert.equal(demo.sex,sex);
}
for (const age of [0,126,21.5,"24",NaN]) {
  assert.throws(()=>api.recordStudyResponse({...before,demographics:{age}}),/Invalid age/);
}
assert.throws(()=>api.recordStudyResponse({...before,demographics:{sex:"invalid"}}),/Invalid sex/);
assert.equal(api.metrics_({...before,demographics:{age:null,sex:""}}).age,undefined);
assert.equal(api.metrics_({...post,demographics:{age:35,sex:"Male"}}).sex,undefined);
api.recordStudyResponse({...before,demographics:{age:24,sex:"Female"}});
assert.equal(rows[2].row["Age (years)"],"24");
assert.equal(rows[2].row["Sex"],"Female");
assert.equal(rows[2].row["Current stress"],"0");
api.recordStudyResponse({...before,id:"bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb"});
assert.equal(rows[3].row["Age (years)"],undefined);
assert.equal(rows[3].row["Sex"],undefined);
console.log("Optional age and sex, validation, skipped fields and legacy submissions passed.");

for (const [i, exposure] of ["none","contact","clue"].entries()) {
  const v5 = {...post, id: id.slice(0,-1)+i, assignment:{...assignment,version:5}, exposure,
    ratings: exposure==="clue" ? post.ratings : {stress:0,reuse:5,warmth:6},
    checks:{perceived:"unheard",natural:5,direction:4,initiative:6}};
  api.recordStudyResponse(v5);
  const row = rows.at(-1).row;
  assert.equal(row["Study version"],"5");
  assert.equal(row["Help interaction"],exposure);
  assert.equal(row["Voice naturalness"],undefined);
  assert.equal(row["Perceived initiative"],i ? "6" : undefined);
  assert.equal(row["Perceived help style"],i===2 ? "4" : undefined);
  assert.equal(row["Rapport mean"],i===2 ? "4" : undefined);
  assert.equal(row["Felt connected"],i===2 ? "6" : undefined);
  assert.throws(()=>api.recordStudyResponse({...v5,exposure:"clue",ratings:{stress:1,reuse:5,warmth:4}}));
  assert.throws(()=>api.recordStudyResponse({...v5,exposure:null}));
}
console.log("V5 exposure-specific form routing and missing ratings passed.");
const bonusId = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const feedback = {...base, id:bonusId, stage:"bonus_feedback", ratings:{bonusUseful:1,bonusReuse:7}};
assert.throws(()=>api.recordStudyResponse(feedback), /Missing six-ring/);
api.recordStudyResponse({...task,id:bonusId,disks:6,events:[{...events[0],round:"bonus",parentId:id},...events.slice(1)]});
assert.throws(()=>api.recordStudyResponse({...feedback,code:"OTHER"}),/Missing six-ring/);
assert.throws(()=>api.recordStudyResponse({...feedback,ratings:{bonusUseful:0,bonusReuse:4}}),/invalid rating/);
const nBonus=rows.length;
api.recordStudyResponse(feedback);api.recordStudyResponse(feedback);
assert.equal(rows.length,nBonus+1);
const itemBonus=rows.at(-1).row;
assert.equal(itemBonus["Round"],"bonus");
assert.equal(itemBonus["Bonus help availability"],"1");
assert.equal(itemBonus["Bonus choose Reachy again"],"7");
assert.equal(itemBonus["Current stress"],undefined);
console.log("Separate bonus feedback, linked run, range validation and idempotent retry passed.");
