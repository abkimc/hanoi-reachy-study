const assert = require("node:assert/strict");
const {prepare,csv,cohort}=require("./report.cjs");
const row=(id,stage,more={})=>({
  "Record ID":id+":"+stage,"Study stage":stage,"Participant code":"same",
  "Voice":"Atlas","Initiative":"Passive","Help style":"Collaborative",
  date:"24/12/2026 19:00",...more
});
const a=prepare([
  row("a","before",{"Current stress":"0"}),
  row("a","assisted",{"Round":"assisted","Disk count":"4","Offers":"0","Independent requests":"0","Hints shown":"0"}),
  row("a","assisted"),row("b","assisted",{"Round":"bonus","Disk count":"5"}),
  row("c","assisted",{"Round":"assisted","Disk count":"5","Offers":"1","Independent requests":"0","Hints shown":"1","Automatic hints":"1","Scorable hints":"0"}),
  row("c","after",{"Felt understood":"7","Felt comfortable":"6","Worked well together":"7"}),
  row("d","before",{"Study version":"5"}),{}
]);
assert.equal(a.sessions.length,3);
assert.equal(a.duplicated.length,1);
assert.equal(a.skipped.length,1);
assert.equal(a.bonuses.length,1);
assert.equal(a.sessions[0].before,0);
assert.equal(a.sessions[0].kind,"none");
assert.equal(a.sessions[1].kind,"auto");
assert.equal(a.sessions[1].rapport,null);
assert.equal(a.sessions[2].version,5);
assert.equal(a.sessions[2].kind,"unknown");
assert(!cohort(a.sessions.slice(1),5,true).includes("NaN"));
assert.throws(()=>csv("not a study"));
console.log("Version split, duplicate handling, missing data, zero stress and bonus exclusion passed.");
