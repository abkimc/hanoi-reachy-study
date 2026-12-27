// Local, synthetic Google Sheets and dialog checks. No access to participant data.
const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict");
const headers=["Date","Record ID","Participant code","Study stage","Voice","Initiative","Round","Hints shown","Study version","Help style"];
const cells=[headers];
function add(id,stage,stamp){
  cells.push([stamp,id+":"+stage,"session-"+id,stage,"Lily","Active","","",5,"Collaborative"]);
}
add("A","before","2026-12-24 21:01:56");
add("B","before","2026-12-24 21:01:57");
const sheet={getLastColumn:()=>headers.length,getRange:()=>({getValues:()=>[headers]}),getDataRange:()=>({getValues:()=>cells})};
const api={SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheets:()=>[sheet]})}};
vm.runInNewContext(fs.readFileSync(__dirname+"/ReachyDashboard.gs","utf8"),api);
const html=api.reachyHtml_();
assert(!html.includes("http-equiv="));
assert(!html.includes('id="file"'));
const elements={};
const element=id=>elements[id]??={value:"",style:{},textContent:"",innerHTML:""};
element("snapshot").textContent="null";
const bridge={
  withFailureHandler(f){this.fail=f;return this},
  withSuccessHandler(f){this.done=f;return this},
  readReachyDashboard(){this.done(api.readReachyDashboard())}
};
const ui={google:{script:{run:bridge}},document:{hidden:false,getElementById:element,querySelectorAll:()=>[],addEventListener(){}},
  window:{scrollTo(){}},setInterval:(fn,ms)=>{ui.poll=fn;assert.equal(ms,15000)},setTimeout,clearTimeout};
vm.runInNewContext(html.split("<script>")[1].split("</script>")[0],ui);
assert.match(element("sync").textContent,/0 שאלוני סיום/);
element("wave").value="2";
add("A","after","2026-12-25 00:00:01");
add("B","after","2026-12-25 00:00:02");
ui.poll();
assert.match(element("sync").textContent,/2 שאלוני סיום/);
assert.match(element("view").innerHTML,/סבב שני.*?1 שאלוני סיום/);
assert(!element("view").innerHTML.includes('סבב ראשון'));
element("all").onclick();
assert.match(element("view").innerHTML,/סבב ראשון.*?1 שאלוני סיום/);
cells.pop();ui.poll();
assert.match(element("sync").textContent,/1 שאלוני סיום/);
console.log("Bound script, automatic refresh, removal, independent waves and filters passed.");
const grid=()=>api.REACHY_RESULTS(cells);
assert.equal(grid()[4][1],1);
assert.equal(grid()[4][6],0);
add('B','after','2026-12-25 00:01:00');
assert.equal(grid()[4][6],1);
assert.equal(grid()[4][9],1);
add('C','assisted','2026-12-25 00:03:00');
cells.at(-1)[6]='bonus';
assert.equal(grid()[1][6],1);
assert.equal(grid().at(-1)[1],1);
assert(grid().every(row=>row.length===11));
console.log("Live tab counts, added completion and bonus exclusion passed.");
headers.push("Disk count","Bonus help availability","Bonus choose Reachy again","Bonus parent ID","Independent requests","Scorable hints","Hints followed");
cells.at(-1).push(6,"","","B",3,4,2);
add("C","bonus_feedback","2026-12-25 00:03:12");
cells.at(-1)[6]="bonus";
cells.at(-1).push("",4,7,"","","","");
const extra=grid();
assert.equal(extra.length,48);
assert.equal(extra[33][6],1);
assert.equal(extra[33][9],1);
assert.equal(extra[33][10],0);
assert.equal(extra[37][9],3);
assert.equal(extra[43][9],0.5);
assert.equal(extra[44][6],1);
assert.equal(extra[45][6],4);
assert.equal(extra[46][6],7);
assert.equal(extra[4][6],1);
assert.equal(extra.at(-1)[1],1);
ui.poll();
assert.match(element("view").innerHTML,/שאלוני בונוס · 1/);
console.log("Six-ring survey joins only its bonus, without changing the primary completion count.");
