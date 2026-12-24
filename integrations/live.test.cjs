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
