/**
 * @OnlyCurrentDoc
 * Bind only to the study response spreadsheet. No public web app or HTTP methods.
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Reachy").addItem("Live results", "openReachyResults").addItem("Detailed dashboard", "showReachyDashboard").addToUi();
}

function showReachyDashboard() {
  const json = JSON.stringify(readReachyDashboard()).replace(/</g, "\\u003c");
  const page = reachyHtml_().replace('>null</script>', () => '>'+json+'</script>');
  const html = HtmlService.createHtmlOutput(page).setWidth(1160).setHeight(770);
  SpreadsheetApp.getUi().showModelessDialog(html, "Reachy Mini  ·  תוצאות בזמן אמת");
}

function responseTab_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const required = ["Record ID", "Participant code", "Study stage", "Voice", "Initiative", "Round", "Hints shown"];
  const matches = book.getSheets().filter(s => {
    if (s.getLastColumn() < required.length) return false;
    const keys = s.getRange(1,1,1,s.getLastColumn()).getValues()[0];
    return required.every(key => keys.includes(key));
  });
  if (matches.length !== 1) throw new Error("Expected a single Reachy responses tab.");
  return matches[0];
}
function readReachyDashboard(){
  return summarizeRange_(responseTab_().getDataRange().getValues());
}
function summarizeRange_([header, ...values]) {
  const rows = [];
  for (const cells of values) {
    if (!cells[0] && !cells[header.indexOf("Record ID")]) continue;
    const row = {};
    for (let i = 1; i < header.length; i++) row[header[i]] = String(cells[i] ?? "").trim();
    row.date = cells[0] instanceof Date ? Utilities.formatDate(cells[0], "Asia/Jerusalem", "yyyy-MM-dd HH:mm:ss") : String(cells[0]);
    rows.push(row);
  }
  return prepare(rows);
}

/** Recalculates on changes to the linked form range.
 * @param {Array<Array<*>>} cells Full response range with headers.
 * @return {Array<Array<*>>} Per-wave counts, performance and questionnaire means.
 * @customfunction
 */
function REACHY_RESULTS(cells) {
  const data = summarizeRange_(cells);
  const rows = data.sessions;
  const groups = ["1","2"].flatMap(w => {
    const all = rows.filter(r => r.wave === w);
    return [all, ...["Atlas","Lily"].flatMap(v => ["Active","Passive"].map(m =>
      all.filter(r => r.voice === v && r.mode === m && r.style === "Collaborative")))];
  });
  const cols = ["הכול","Atlas +","Atlas −","Lily +","Lily −"];
  const grid = [["מדד", ...cols, ...cols]];
  const line = (name,fn) => grid.push([name,...groups.map(fn)]);
  const avg = k => g => mean(nums(g.map(o=>o[k]))) ?? "—";
  const total = k => g => sum(nums(g.map(o=>o[k]))) ?? "—";
  line("מפגשים",g=>g.length);
  for(const [s,label] of [["solo","ניסיון לבד"],["assisted","ניסיון עם ריצ׳י"],["after","שאלוני סיום"]]) line(label,g=>g.filter(o=>o.stage.includes(s)).length);
  line("השלימו את כל השלבים",g=>g.filter(o=>o.stage.length===5).length);
  line("פתרו לבד",g=>g.filter(o=>o.solo==="solved").length);
  line("פתרו עם ריצ׳י",g=>g.filter(o=>o.assisted==="solved").length);
  for(const [k,label] of Object.entries({soloTime:"משך לבד בשניות",assistedTime:"משך עם ריצ׳י בשניות",assistedLegal:"מהלכים חוקיים עם ריצ׳י",assistedErrors:"טעויות עם ריצ׳י"}))line(label,avg(k));
  line("ללא הצעה או עזרה",g=>g.filter(o=>o.kind==="none").length);
  line("מפגשים עם רמז אחד לפחות",g=>g.filter(o=>o.shown>0).length);
  for(const [k,label] of Object.entries({offers:"הצעות",accepted:"הצעות שהתקבלו",request:"בקשות עצמאיות",auto:"רמזים אוטומטיים",shown:"רמזים שהוצגו",scorable:"רמזים שניתן להעריך",followed:"רמזים שבוצעו"}))line(label,total(k));
  line("שיעור היענות",g=>total("scorable")(g)>0?total("followed")(g)/total("scorable")(g):"—");
  line("משיבים למדד הקרבה",g=>nums(g.map(o=>o.rapport)).length);
  for(const [k,label] of Object.entries({rapport:"קרבה",warmth:"חמימות",competence:"מסוגלות",natural:"טבעיות הקול",understood:"הבנה",comfort:"נוחות",reuse:"רצון לשימוש חוזר",before:"לחץ בהתחלה",between:"לחץ בין השלבים",after:"לחץ בסיום"}))line(label,avg(k));
  const extras = groups.map((_,i)=>data.bonuses.filter(b=>b.disks===6 && b.wave===(i<5?"1":"2") &&
    (i%5===0 || (b.style==="Collaborative" && b.voice===(i%5<=2?"Atlas":"Lily") && b.mode===((i%5)%2===1?"Active":"Passive")))));
  const bonusLine=(title,fn)=>grid.push([title,...extras.map(fn)]);
  bonusLine("בונוס 6 · משחקים",g=>g.length);
  bonusLine("בונוס · עם רמז אחד לפחות",g=>g.filter(o=>o.shown>0).length);
  for(const [key,title] of Object.entries({moves:"מהלכים",errors:"טעויות",requests:"בקשות עצמאיות",accepted:"הצעות שהתקבלו",automatic:"אוטומטיים",shown:"רמזים שהוצגו",scorable:"ניתנים להערכה",followed:"רמזים שבוצעו"}))bonusLine("בונוס · "+title,total(key));
  bonusLine("בונוס · שיעור היענות",g=>total("scorable")(g)>0?total("followed")(g)/total("scorable")(g):"—");
  bonusLine("בונוס · שאלונים",g=>nums(g.map(o=>o.useful)).length);
  bonusLine("בונוס · זמינות העזרה",avg("useful"));
  bonusLine("בונוס · בחירה חוזרת",avg("reuse"));
  grid.push(["בונוסים בנפרד",data.bonuses.length,"כפילויות",data.duplicated.length,"דילוגים",data.skipped.length,"סבב לא ידוע",rows.filter(o=>o.wave==="?").length,"","",""]);
  return grid;
}

function openReachyResults() {
  const book = SpreadsheetApp.getActiveSpreadsheet(), name = "Reachy Live";
  const existing = book.getSheetByName(name);
  if(existing){book.setActiveSheet(existing);return}
  const source = responseTab_();
  const range = "'"+source.getName().replace(/'/g,"''")+"'!A:"+source.getRange(1,source.getLastColumn()).getA1Notation().replace(/1$/,"");
  const sheet = book.insertSheet(name);
  formatResults_(sheet,range);
  book.setActiveSheet(sheet);
}

function upgradeBonusResults(){
  const book=SpreadsheetApp.getActiveSpreadsheet(), sheet=book.getSheetByName("Reachy Live"), source=responseTab_();
  const ref="'"+source.getName().replace(/'/g,"''")+"'!A:";
  const old=sheet.getRange("A4").getFormula();
  if(!old.startsWith("=REACHY_RESULTS("+ref)||(!sheet.getRange("A38:K51").isBlank() && !REACHY_RESULTS([["date"]]).every((r,i)=>sheet.getRange(i+4,1).getDisplayValue()===r[0])))throw Error("Review existing results first");
  const titles=source.getRange(1,1,1,source.getLastColumn()).getValues()[0];
  if(!titles.includes("Bonus parent ID"))throw Error("Add bonus fields first");
  formatResults_(sheet,ref+source.getRange(1,source.getLastColumn()).getA1Notation().replace(/1$/,""));
}

function formatResults_(sheet,range) {
  const grid = REACHY_RESULTS([["date"]]);
  const n = grid.length;
  sheet.setRightToLeft(true).setFrozenRows(4);
  sheet.setColumnWidth(1,236).setColumnWidths(2,10,90);
  sheet.getRange(1,1,n+3,11).setFontFamily("Arial").setFontSize(11).setVerticalAlignment("middle").setHorizontalAlignment("center");
  sheet.setRowHeights(1,n+3,28);
  sheet.getRange("A1:K1").merge().setValue("Reachy Mini    /    תוצאות בזמן אמת     •     מגדלי האנוי").setBackground("#162643").setFontColor("white").setFontSize(16);
  sheet.setRowHeight(1,44);
  sheet.getRange("A2:K2").merge().setValue("לפי תחילת המפגש בשעון ישראל   |   + יוזם   − לפי בקשה   |   כל הגרסאות יחד   |   פירוט לפי גרסה בתפריט Reachy").setBackground("#eef2fa");
  sheet.getRange("A3:K4").setBackground("#23385b").setFontColor("white").setFontWeight("bold");
  sheet.getRange("B3:F3").merge().setValue("סבב ראשון   ·   עד 24.12.2026 בשעה 21:01:56").setBackground("#3853a4");
  sheet.getRange("G3:K3").merge().setValue("סבב שני   ·   לאחר מועד החיתוך").setBackground("#087669");
  sheet.getRange(5,1,n-2,1).setHorizontalAlignment("right");
  for (let i=1;i<n-1;i++){
    const label=grid[i][0], row=i+4;
    const emphasis=["מפגשים","שאלוני סיום","קרבה","שיעור היענות","בונוס 6 · משחקים","בונוס · שאלונים"].includes(label);
    if(emphasis)sheet.getRange(row,1,1,11).setFontWeight("bold");
    sheet.getRange(row,2,1,5).setBackground(emphasis?"#d8e3ff":i%2?"#eff4ff":"#f8faff");
    sheet.getRange(row,7,1,5).setBackground(emphasis?"#c4f1e6":i%2?"#e8faf4":"#f6fffc");
    sheet.getRange(row,2,1,10).setNumberFormat(label.endsWith("שיעור היענות")?"0.0%":(i>=8&&i<=11)||(i>=23&&i<=32)||i>=45?"0.00":"0");
  }
  sheet.getRange(n+3,1,1,11).setBackground("#e3eaf5");
  sheet.getRange("A4").setFormula("=REACHY_RESULTS("+range+")");
}

const iso=s=>{
 const m=String(s).trim().match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})/);
 if(!m)return "";
 let [,d,b,y]=m;
 if(d.length===4)[d,y]=[y,d];
 if(+b>12)[b,d]=[d,b];
 const date=[y,b.padStart(2,"0"),d.padStart(2,"0")].join("-");
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date)))return "";
 return date;
};
function csv(text){
 const rows=[];let row=[],quoted=false,s="";
 text=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
 const sep=text.split("\n",1)[0].includes(";")?";":",";
 for(let i=0;i<=text.length;i++){
   const c=text[i]??"\n";
   if(c==='"'){
    if(quoted&&text[i+1]==='"'){s+='"';i++}else quoted=!quoted;
   }else if(!quoted&&(c===sep||c==="\n")){
    row.push(s.trim());s="";
    if(c==="\n"){if(row.some(Boolean))rows.push(row);row=[]}
   }else s+=c;
 }
 if(quoted)throw Error("הקובץ אינו שלם");
 const keys=rows.shift()||[];
 for(const k of ["Record ID","Participant code","Study stage","Round","Hints shown","Voice","Initiative"])if(!keys.includes(k))throw Error("חסרה עמודה "+k);
 return rows.map(row=>Object.fromEntries(keys.map((k,i)=>[i?k:"date",row[i]||""])));
}
// Google Sheets dates use the study's local wall clock in Asia/Jerusalem.
const boundary="2026-12-24 21:01:56";
function localStamp(raw,day){
 const t=String(raw).match(/[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i);
 if(!t)return day;
 const hour=t[4]?Number(t[1])%12+(t[4].toUpperCase()==="PM"?12:0):Number(t[1]);
 return day+" "+String(hour).padStart(2,"0")+":"+t[2]+":"+(t[3]||"00");
}
function waveOf(stamp){
 if(!stamp)return "?";
 if(stamp.length===10&&stamp===boundary.slice(0,10))return "?";
 return stamp>boundary?"2":"1";
}
const stages=["before","solo","between","assisted","after"];
const num=x=>x==null||x===""||!Number.isFinite(+x)?null:+x;
const nums=a=>a.filter(Number.isFinite);
const mean=a=>a.length?a.reduce((n,x)=>n+x,0)/a.length:null;
const sum=a=>a.length?a.reduce((n,x)=>n+x,0):null;
const med=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:null};
const fmt=x=>x==null?"—":x.toFixed(2);
const itemNames={"understood":"Felt understood","comfort":"Felt comfortable","team":"Worked well together","connected":"Felt connected","reuse":"Would use again","warmth":"Perceived warmth","competence":"Perceived competence","natural":"Voice naturalness","direction":"Perceived help style","lead":"Perceived initiative"};
function prepare(rows){
 const runs=new Map(), skipped=[],bonuses=[],duplicated=[],plays=new Map(),feedback=new Map();
 for(const [i,r] of rows.entries()){
  const stage=r["Study stage"],key=r["Record ID"]||"",date=iso(r.date);
  if(!key||!date||(!stages.includes(stage)&&stage!=="bonus_feedback")||!key.endsWith(":"+stage)){skipped.push(i+2);continue}
  const id=key.slice(0,-stage.length-1);
  if(stage==="bonus_feedback"){
    if(feedback.has(id))duplicated.push(i+2);else feedback.set(id,r);
    continue;
  }
  let tag={};
  if(r["Task event timeline (JSON)"]?.startsWith("[")){
   try{tag=JSON.parse(r["Task event timeline (JSON)"]).find(x=>x.type==="assignment")||{}}catch{}
  }
  if(r.Round==="bonus"||tag.round==="bonus"){
   if(plays.has(id)){duplicated.push(i+2);continue}
   plays.set(id,{r,date,parent:r["Bonus parent ID"]||tag.parentId});
   continue;
  }
  if(!runs.has(id))runs.set(id,{});
  const s=runs.get(id);
  if(s[stage]){duplicated.push(i+2);continue}
  s[stage]={...r,date,stamp:localStamp(r.date,date),ver:num(r["Study version"])||tag.version};
 }
 const sessions=[];
 for(const s of runs.values()){
   const a=s.assisted,b=s.before||{},z=s.after||{},p=s.solo,all=Object.values(s);
   const same=k=>{const values=[...new Set(all.map(r=>r[k]).filter(Boolean))];return values.length===1?values[0]:"?"};
   const code=same("Participant code");
   const v=all.find(r=>r.ver)?.ver||num(a?.["Disk count"]);
   const stamp=b.stamp||all.map(r=>r.stamp).sort()[0];
   const o={day:stamp.slice(0,10),wave:waveOf(stamp),code,version:v,stage:Object.keys(s),voice:same("Voice"),style:same("Help style"),mode:same("Initiative"),age:num(b["Age (years)"]),sex:b.Sex||"—",perceived:z["Perceived voice"]||null};
   for(const k of ["before","between","after"])o[k]=num(s[k]?.["Current stress"]);
   for(const [round,r] of [["solo",p],["assisted",a]]){
     const ms=num(r?.["Puzzle duration (ms)"]);
     o[round]=r?.["Puzzle outcome"]||null;o[round+"Time"]=ms===null?null:ms/1000;
     for(const [key,field] of [["Legal","Legal moves"],["Errors","Illegal moves"],["Progress","Progress moves"]])o[round+key]=num(r?.[field]);
   }
   for(const [key,field] of Object.entries(itemNames))o[key]=num(z[field]);
   const parts=nums([o.understood,o.comfort,o.team,o.connected]);
   o.rapport=parts.length===4?mean(parts):null;
   for(const [key,field] of Object.entries({request:"Independent requests",auto:"Automatic hints",offers:"Offers",accepted:"Offers accepted",shown:"Hints shown",scorable:"Scorable hints",followed:"Hints followed",cheers:"Encouragements",first:"First request (ms)"}))o[key]=num(a?.[field]);
   o.kind=!a||o.shown===null||o.request===null?"unknown":o.request>0?(o.auto||o.accepted?"mixed":"request"):o.auto>0?(o.accepted?"mixed":"auto"):o.accepted>0?"accepted":o.shown>0?"other":o.offers>0?"offer":o.offers===0?"none":"unknown";
   sessions.push(o);
 }
 for(const [id,{r,date,parent}] of plays){
   const main=runs.get(parent), stamp=main?.before?.stamp||Object.values(main||{}).map(x=>x.stamp).sort()[0]||localStamp(r.date,date);
   const answers=feedback.get(id);
   const f=answers?.["Participant code"]===r["Participant code"]&&answers?answers:{};
   bonuses.push({day:stamp.slice(0,10),wave:waveOf(stamp),voice:r.Voice,mode:r.Initiative,style:r["Help style"],version:num(r["Study version"])||num(r["Disk count"])-1,
     disks:num(r["Disk count"]),moves:num(r["Legal moves"]),errors:num(r["Illegal moves"]),requests:num(r["Independent requests"]),accepted:num(r["Offers accepted"]),
     automatic:num(r["Automatic hints"]),shown:num(r["Hints shown"]),scorable:num(r["Scorable hints"]),followed:num(r["Hints followed"]),
     useful:num(f["Bonus help availability"]),reuse:num(f["Bonus choose Reachy again"])});
 }
 if(rows.length&&!sessions.length&&!bonuses.length&&!feedback.size)throw Error("לא נמצאו רשומות תקינות. יש לבחור את גיליון התגובות המלא.");
 return {sessions,skipped,bonuses,duplicated,total:rows.length};
}

function reachyHtml_() {
  return [
    "<!doctype html>",
    "<html lang=\"he\" dir=\"rtl\">",
    "<meta charset=\"utf-8\">",
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">",
    "",
    "<title>Reachy Mini · ניתוח הניסוי</title>",
    "<style>",
    "*{box-sizing:border-box}body{margin:0;background:#f3f6fc;font:16px/1.52 Arial,sans-serif;color:#172642;font-variant-numeric:tabular-nums}",
    "main{width:min(1160px,94%);margin:30px auto 60px}header{border-radius:22px;background:#172744;color:white;padding:26px 30px;display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}header small{color:#80e1d7;letter-spacing:2px;font-weight:bold}h1,h2,h3,p{margin:0 0 9px}h1{font-size:clamp(26px,3.3vw,38px);margin:4px 0}h2{font-size:22px;letter-spacing:-.4px}h3{font-size:17px;margin-top:20px}header p{color:#dbe6fd;max-width:650px;margin:0}button,select,input,.file{border:1px solid #ced8e6;border-radius:10px;padding:9px 12px;font:inherit;background:white;color:#24314e;max-width:100%}button,.file,select{cursor:pointer}.file{background:#86e6da;color:#113737;border:none;font-weight:bold;display:inline-block}input[type=file]{width:1px;opacity:0;position:absolute}.file:focus-within{outline:3px solid white}nav{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:18px 0}nav label{font-size:14px;font-weight:bold}nav label>*{display:block;font-weight:normal;margin-top:3px}nav button{font-size:14px}",
    "section,.key{border:1px solid #dfe6f2;border-radius:16px;padding:22px;background:white;margin:15px 0;break-inside:avoid}section p,footer,.muted,summary{color:#465977}summary{cursor:pointer}details{margin:14px 0}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(152px,1fr));gap:10px}.key{margin:0;padding:16px}.key strong{display:block;font-size:30px;line-height:1.2;color:#364cac}.key span{color:#53637d;font-size:14px}",
    ".wrap{overflow:auto;margin:9px 0 17px}table{border-collapse:collapse;width:100%;font-size:15px;white-space:nowrap}th,td{padding:9px 11px;border-bottom:1px solid #e5ebf5;text-align:center}th{font-weight:600;background:#eff3fb}th:first-child,td:first-child{text-align:right;position:sticky;right:0}td:first-child{background:white}td small{font-size:12px;opacity:.8;margin-inline-start:6px}bdi{unicode-bidi:isolate}td bdi{display:inline-block} .alert{padding:12px 16px;background:#fff4da;border-radius:12px;color:#76501a;margin:14px 0}.banner{padding:14px;background:#eef1ff;border-right:4px solid #5851d5;border-radius:9px;color:#2e3874}",
    ".bar{display:grid;grid-template-columns:118px minmax(80px,1fr) 68px 165px;align-items:center;gap:10px;margin:8px 0;font-size:14px}.track{background:#edf2f9;border-radius:4px;height:19px;overflow:hidden}.track i{display:block;height:100%;border-radius:4px}.bar bdi{font-size:14px}.legend{display:inline-block;width:10px;height:10px;border-radius:50%;margin-left:5px}li{margin:5px 0} [hidden]{display:none!important}",
    "@media(max-width:650px){section,header{padding:16px}.bar{grid-template-columns:95px 1fr 57px;gap:5px}.bar span{grid-column:1/-1;font-size:12px}.cards{grid-template-columns:1fr 1fr}th,td{padding:8px;font-size:14px}}",
    "@media print{nav,.file,details:not([open]){display:none}main{width:100%;margin:0}body{background:white;font-size:13px}header{padding:12px}section{padding:12px}.wrap{overflow:visible}th,td{padding:5px;font-size:12px}*{print-color-adjust:exact}}",
    ".waveHeading{background:#233b68;color:white;border-radius:12px;padding:14px 18px;margin-top:22px;font-size:19px;break-after:avoid}#liveSync{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 0 0;color:#215d5b;font-size:14px}",
    "</style>",
    "<main>",
    "<header><div><small>REACHY MINI &nbsp; / &nbsp; HANOI</small><h1>עזרה וקרבה בזמן פתרון החידה</h1><p>תוצאות מגיליון התגובות · רענון אוטומטי כל 15 שניות כשהחלון גלוי</p></div></header><div id=\"liveSync\"><span id=\"sync\" role=\"status\">טוען את התגובות…</span><button id=\"refresh\">רענון עכשיו</button></div>",
    "<nav id=\"filters\" hidden>",
    "<label>סבב גיוס<select id=\"wave\"><option value=\"\">שני הסבבים בנפרד</option><option value=\"1\">סבב ראשון</option><option value=\"2\">סבב שני</option><option value=\"?\">שעה לא ידועה</option></select></label>",
    "<label>מתאריך<input id=\"from\" type=\"date\"></label><label>עד תאריך<input id=\"to\" type=\"date\"></label>",
    "<label>גרסת הניסוי<select id=\"version\"><option value=\"\">כל הגרסאות</option><option value=\"4\">פיילוט · 4 טבעות</option><option value=\"5\">המשך · 5 טבעות</option></select></label>",
    "<label>דירוגי סיום<select id=\"focus\"><option value=\"\">כל המשיבים</option><option value=\"clue\">רק מי שקיבלו רמז</option></select></label>",
    "<button id=\"latest\">היום האחרון בגיליון</button><button id=\"all\">איפוס</button><button id=\"print\">הדפסה / PDF</button></nav>",
    "<div id=\"status\" role=\"status\" class=\"alert\" hidden></div><div id=\"view\"></div>",
    "<footer>לצוות המחקר בלבד · הנתונים מוצגים מתוך הגיליון הפרטי</footer>",
    "</main>",
    "<script id=\"snapshot\" type=\"application/json\">null</script>",
    "<script>",
    "\"use strict\";",
    "const $=k=>document.getElementById(k);",
    "const esc=x=>String(x??\"—\").replaceAll(\"&\",\"&amp;\").replaceAll(\"<\",\"&lt;\").replaceAll(\">\",\"&gt;\").replaceAll('\"',\"&quot;\");",
    "const iso=s=>{",
    " const m=String(s).trim().match(/^(\\d{1,4})[./-](\\d{1,2})[./-](\\d{1,4})/);",
    " if(!m)return \"\";",
    " let [,d,b,y]=m;",
    " if(d.length===4)[d,y]=[y,d];",
    " if(+b>12)[b,d]=[d,b];",
    " const date=[y,b.padStart(2,\"0\"),d.padStart(2,\"0\")].join(\"-\");",
    " if(!/^\\d{4}-\\d\\d-\\d\\d$/.test(date)||isNaN(Date.parse(date)))return \"\";",
    " return date;",
    "};",
    "function csv(text){",
    " const rows=[];let row=[],quoted=false,s=\"\";",
    " text=text.replace(/^\\uFEFF/,\"\").replace(/\\r\\n?/g,\"\\n\");",
    " const sep=text.split(\"\\n\",1)[0].includes(\";\")?\";\":\",\";",
    " for(let i=0;i<=text.length;i++){",
    "   const c=text[i]??\"\\n\";",
    "   if(c==='\"'){",
    "    if(quoted&&text[i+1]==='\"'){s+='\"';i++}else quoted=!quoted;",
    "   }else if(!quoted&&(c===sep||c===\"\\n\")){",
    "    row.push(s.trim());s=\"\";",
    "    if(c===\"\\n\"){if(row.some(Boolean))rows.push(row);row=[]}",
    "   }else s+=c;",
    " }",
    " if(quoted)throw Error(\"הקובץ אינו שלם\");",
    " const keys=rows.shift()||[];",
    " for(const k of [\"Record ID\",\"Participant code\",\"Study stage\",\"Round\",\"Hints shown\",\"Voice\",\"Initiative\"])if(!keys.includes(k))throw Error(\"חסרה עמודה \"+k);",
    " return rows.map(row=>Object.fromEntries(keys.map((k,i)=>[i?k:\"date\",row[i]||\"\"])));",
    "}",
    "// Google Sheets dates use the study's local wall clock in Asia/Jerusalem.",
    "const boundary=\"2026-12-24 21:01:56\";",
    "function localStamp(raw,day){",
    " const t=String(raw).match(/[ T](\\d{1,2}):(\\d{2})(?::(\\d{2}))?\\s*(AM|PM)?/i);",
    " if(!t)return day;",
    " const hour=t[4]?Number(t[1])%12+(t[4].toUpperCase()===\"PM\"?12:0):Number(t[1]);",
    " return day+\" \"+String(hour).padStart(2,\"0\")+\":\"+t[2]+\":\"+(t[3]||\"00\");",
    "}",
    "function waveOf(stamp){",
    " if(!stamp)return \"?\";",
    " if(stamp.length===10&&stamp===boundary.slice(0,10))return \"?\";",
    " return stamp>boundary?\"2\":\"1\";",
    "}",
    "const stages=[\"before\",\"solo\",\"between\",\"assisted\",\"after\"];",
    "const num=x=>x==null||x===\"\"||!Number.isFinite(+x)?null:+x;",
    "const nums=a=>a.filter(Number.isFinite);",
    "const mean=a=>a.length?a.reduce((n,x)=>n+x,0)/a.length:null;",
    "const sum=a=>a.length?a.reduce((n,x)=>n+x,0):null;",
    "const med=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:null};",
    "const fmt=x=>x==null?\"—\":x.toFixed(2);",
    "const itemNames={\"understood\":\"Felt understood\",\"comfort\":\"Felt comfortable\",\"team\":\"Worked well together\",\"connected\":\"Felt connected\",\"reuse\":\"Would use again\",\"warmth\":\"Perceived warmth\",\"competence\":\"Perceived competence\",\"natural\":\"Voice naturalness\",\"direction\":\"Perceived help style\",\"lead\":\"Perceived initiative\"};",
    "function prepare(rows){",
    " const runs=new Map(), skipped=[],bonuses=[],duplicated=[],plays=new Map(),feedback=new Map();",
    " for(const [i,r] of rows.entries()){",
    "  const stage=r[\"Study stage\"],key=r[\"Record ID\"]||\"\",date=iso(r.date);",
    "  if(!key||!date||(!stages.includes(stage)&&stage!==\"bonus_feedback\")||!key.endsWith(\":\"+stage)){skipped.push(i+2);continue}",
    "  const id=key.slice(0,-stage.length-1);",
    "  if(stage===\"bonus_feedback\"){",
    "    if(feedback.has(id))duplicated.push(i+2);else feedback.set(id,r);",
    "    continue;",
    "  }",
    "  let tag={};",
    "  if(r[\"Task event timeline (JSON)\"]?.startsWith(\"[\")){",
    "   try{tag=JSON.parse(r[\"Task event timeline (JSON)\"]).find(x=>x.type===\"assignment\")||{}}catch{}",
    "  }",
    "  if(r.Round===\"bonus\"||tag.round===\"bonus\"){",
    "   if(plays.has(id)){duplicated.push(i+2);continue}",
    "   plays.set(id,{r,date,parent:r[\"Bonus parent ID\"]||tag.parentId});",
    "   continue;",
    "  }",
    "  if(!runs.has(id))runs.set(id,{});",
    "  const s=runs.get(id);",
    "  if(s[stage]){duplicated.push(i+2);continue}",
    "  s[stage]={...r,date,stamp:localStamp(r.date,date),ver:num(r[\"Study version\"])||tag.version};",
    " }",
    " const sessions=[];",
    " for(const s of runs.values()){",
    "   const a=s.assisted,b=s.before||{},z=s.after||{},p=s.solo,all=Object.values(s);",
    "   const same=k=>{const values=[...new Set(all.map(r=>r[k]).filter(Boolean))];return values.length===1?values[0]:\"?\"};",
    "   const code=same(\"Participant code\");",
    "   const v=all.find(r=>r.ver)?.ver||num(a?.[\"Disk count\"]);",
    "   const stamp=b.stamp||all.map(r=>r.stamp).sort()[0];",
    "   const o={day:stamp.slice(0,10),wave:waveOf(stamp),code,version:v,stage:Object.keys(s),voice:same(\"Voice\"),style:same(\"Help style\"),mode:same(\"Initiative\"),age:num(b[\"Age (years)\"]),sex:b.Sex||\"—\",perceived:z[\"Perceived voice\"]||null};",
    "   for(const k of [\"before\",\"between\",\"after\"])o[k]=num(s[k]?.[\"Current stress\"]);",
    "   for(const [round,r] of [[\"solo\",p],[\"assisted\",a]]){",
    "     const ms=num(r?.[\"Puzzle duration (ms)\"]);",
    "     o[round]=r?.[\"Puzzle outcome\"]||null;o[round+\"Time\"]=ms===null?null:ms/1000;",
    "     for(const [key,field] of [[\"Legal\",\"Legal moves\"],[\"Errors\",\"Illegal moves\"],[\"Progress\",\"Progress moves\"]])o[round+key]=num(r?.[field]);",
    "   }",
    "   for(const [key,field] of Object.entries(itemNames))o[key]=num(z[field]);",
    "   const parts=nums([o.understood,o.comfort,o.team,o.connected]);",
    "   o.rapport=parts.length===4?mean(parts):null;",
    "   for(const [key,field] of Object.entries({request:\"Independent requests\",auto:\"Automatic hints\",offers:\"Offers\",accepted:\"Offers accepted\",shown:\"Hints shown\",scorable:\"Scorable hints\",followed:\"Hints followed\",cheers:\"Encouragements\",first:\"First request (ms)\"}))o[key]=num(a?.[field]);",
    "   o.kind=!a||o.shown===null||o.request===null?\"unknown\":o.request>0?(o.auto||o.accepted?\"mixed\":\"request\"):o.auto>0?(o.accepted?\"mixed\":\"auto\"):o.accepted>0?\"accepted\":o.shown>0?\"other\":o.offers>0?\"offer\":o.offers===0?\"none\":\"unknown\";",
    "   sessions.push(o);",
    " }",
    " for(const [id,{r,date,parent}] of plays){",
    "   const main=runs.get(parent), stamp=main?.before?.stamp||Object.values(main||{}).map(x=>x.stamp).sort()[0]||localStamp(r.date,date);",
    "   const answers=feedback.get(id);",
    "   const f=answers?.[\"Participant code\"]===r[\"Participant code\"]&&answers?answers:{};",
    "   bonuses.push({day:stamp.slice(0,10),wave:waveOf(stamp),voice:r.Voice,mode:r.Initiative,style:r[\"Help style\"],version:num(r[\"Study version\"])||num(r[\"Disk count\"])-1,",
    "     disks:num(r[\"Disk count\"]),moves:num(r[\"Legal moves\"]),errors:num(r[\"Illegal moves\"]),requests:num(r[\"Independent requests\"]),accepted:num(r[\"Offers accepted\"]),",
    "     automatic:num(r[\"Automatic hints\"]),shown:num(r[\"Hints shown\"]),scorable:num(r[\"Scorable hints\"]),followed:num(r[\"Hints followed\"]),",
    "     useful:num(f[\"Bonus help availability\"]),reuse:num(f[\"Bonus choose Reachy again\"])});",
    " }",
    " if(rows.length&&!sessions.length&&!bonuses.length&&!feedback.size)throw Error(\"לא נמצאו רשומות תקינות. יש לבחור את גיליון התגובות המלא.\");",
    " return {sessions,skipped,bonuses,duplicated,total:rows.length};",
    "}",
    "const vals=(rows,k)=>nums(rows.map(o=>o[k]));",
    "const count=(rows,k)=>rows.filter(r=>r.stage.includes(k)).length;",
    "const freq=(rows,k)=>[...new Set(rows.map(o=>o[k]))].map(v=>esc(v)+\" × \"+rows.filter(o=>o[k]===v).length).join(\" · \")||\"—\";",
    "const table=(head,rows)=>'<div class=\"wrap\"><table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join(\"\")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join(\"\")+'</tr>').join(\"\")+'</tbody></table></div>';",
    "const bdi=x=>'<bdi dir=\"ltr\">'+esc(x)+'</bdi>';",
    "const range=a=>a.length?bdi(fmt(Math.min(...a))+\" – \"+fmt(Math.max(...a))):\"—\";",
    "const labels={rapport:\"קרבה משוקללת\",understood:\"הרגשתי שמבינים אותי\",comfort:\"נוחות\",team:\"שיתוף פעולה\",connected:\"תחושת קשר\",reuse:\"רצון להשתמש שוב\",warmth:\"חמימות\",competence:\"מסוגלות\",natural:\"טבעיות הקול\",direction:\"סגנון העזרה\",lead:\"יוזמה נתפסת\",before:\"לחץ בתחילת הניסוי\",between:\"לחץ בין הסבבים\",after:\"לחץ בסיום\"};",
    "const types={request:[\"בקשה עצמאית\",\"#cf8724\"],auto:[\"רמז אוטומטי\",\"#416ddd\"],accepted:[\"קבלת הצעה\",\"#218779\"],mixed:[\"שילוב מקורות\",\"#8959b4\"],offer:[\"הצעה בלבד\",\"#ae6095\"],none:[\"ללא עזרה\",\"#7788a3\"],unknown:[\"חסר מידע\",\"#a4aab2\"],other:[\"רמז אחר\",\"#887242\"]};",
    "function stats(a){return [a.length,fmt(mean(a)),fmt(med(a)),range(a)]}",
    "function card(title,n){return '<div class=\"key\"><strong>'+bdi(n)+'</strong><span>'+title+'</span></div>'}",
    "function ratio(a,b){return b?bdi(a+\" / \"+b):\"—\"}",
    "function cell(rows,key,op=mean,heat=false){",
    " const a=vals(rows,key),value=op(a);",
    " if(value==null)return \"—\";",
    " const level=key===\"after\"?value/10:(value-1)/6;",
    " const style=heat?' style=\"display:block;padding:6px;background:hsl(217 61% '+(97-55*level)+'%);color:'+(level>.64?\"white\":\"#172642\")+';border-radius:5px\"':\"\";",
    " return '<span'+style+'>'+bdi(op===sum?value:fmt(value))+' <small dir=\"ltr\">n='+a.length+'</small></span>';",
    "}",
    "function cohort(rows,version,only){",
    " const a=rows.filter(r=>r.stage.includes(\"assisted\")),z=rows.filter(r=>r.stage.includes(\"after\")&&(!only||r.shown>0));",
    " const pair=rows.filter(r=>r.before!=null&&r.after!=null),clues=a.filter(r=>r.shown>0);",
    " const eligible=a.filter(r=>r.shown!=null&&r.request!=null);",
    " const ages=vals(rows,\"age\"),n=rows.length;",
    " let html='<section><h2>'+({4:\"פיילוט · ארבע טבעות\",5:\"מחקר המשך · חמש טבעות\"}[version]||\"גרסה לא מזוהה\")+'</h2>';",
    " html+='<div class=\"cards\">'+card(\"מפגשים\",n)+card(\"סבבים עם ריצ׳י\",a.length)+card(\"קיבלו רמז\",clues.length)+card(\"שאלוני סיום\",count(rows,\"after\"))+card(\"דירוגי קרבה בניתוח\",vals(z,\"rapport\").length)+'</div>';",
    " html+='<h3>מי השתתף ובאיזה שלב הסתיים המפגש?</h3>';",
    " html+=table([\"מדד\",\"פתיחה\",\"לבד\",\"ביניים\",\"עם ריצ׳י\",\"סיום\"],[[\"רשומות\",...stages.map(k=>count(rows,k))]]);",
    " html+='<p>קודים ייחודיים · '+new Set(rows.map(r=>r.code)).size+' &nbsp; | &nbsp; כל חמשת השלבים · '+rows.filter(r=>r.stage.length===5).length+' &nbsp; | &nbsp; סבב עם ריצ׳י בלי שאלון סיום · '+a.filter(r=>!r.stage.includes(\"after\")).length+'</p>';",
    " html+='<p>גיל ממוצע '+fmt(mean(ages))+' · טווח '+range(ages)+' · דיווחו '+ratio(ages.length,n)+' &nbsp; | &nbsp; מין · '+freq(rows,\"sex\")+'</p>';",
    " html+='<p>קול · '+freq(rows,\"voice\")+' &nbsp; | &nbsp; יוזמה · '+freq(rows,\"mode\")+' &nbsp; | &nbsp; סגנון · '+freq(rows,\"style\")+'</p>';",
    " const ratedClues=clues.filter(o=>o.rapport!=null);",
    " html+='<p class=\"banner\">מתוך '+a.length+' מפגשים בסבב עם ריצ׳י, '+clues.length+' כללו רמז. ב־'+ratedClues.length+' מהם התקבלו כל ארבעת דירוגי הקרבה. '+('יש לבחון את מספר הדירוגים בכל קבוצה לפני השוואת הממוצעים.')+'</p>';",
    " const incomplete=rows.filter(r=>r.stage.length<5);",
    " if(incomplete.length)html+='<details><summary>שלבים חסרים לפי קוד ('+incomplete.length+')</summary>'+table([\"קוד\",\"שלבים חסרים\"],incomplete.map(r=>[bdi(r.code),bdi(stages.filter(k=>!r.stage.includes(k)).join(\", \"))]))+'</details>';",
    " html+='</section><section><h2>איך התמודדו עם החידה?</h2>';",
    " const rounds=[[\"לבד\",\"solo\"],[\"עם ריצ׳י\",\"assisted\"]];",
    " html+=table([\"סבב\",\"פתרו\",\"עצרו\",\"תם הזמן\",\"מדידות\",\"ממוצע בש׳\",\"חציון בש׳\",\"טווח בש׳\",\"ממוצע לפותרים בש׳\"],rounds.map(([label,k])=>[label,...[\"solved\",\"stopped\",\"time_limit\"].map(x=>rows.filter(r=>r[k]===x).length),...stats(vals(rows,k+\"Time\")),cell(rows.filter(r=>r[k]===\"solved\"),k+\"Time\")]));",
    " html+=table([\"ממוצע לסבב\",\"מהלכים חוקיים\",\"ניסיונות אסורים\",\"מהלכים מקדמים\"],rounds.map(([label,k])=>[label,...[\"Legal\",\"Errors\",\"Progress\"].map(m=>cell(rows,k+m))]));",
    " html+='<p>משך הסבב כולל גם עצירה ופקיעת זמן. מהלך מקדם מקצר את הדרך שנותרה לפתרון. קושי החידה וסדר הסבבים משתנים יחד עם העזרה.</p></section>';",
    " const checks=[",
    " [\"לא ביקשו עזרה ולא קיבלו רמז\",eligible.filter(r=>r.shown===0&&r.request===0),eligible.length],",
    " [\"ללא הצעה, בקשה או רמז\",eligible.filter(r=>r.kind===\"none\"),eligible.filter(r=>r.offers!=null).length],",
    " [\"ביקשו עזרה בעצמם\",eligible.filter(r=>r.request>0),eligible.length],",
    " [\"קיבלו הצעה מריצ׳י\",a.filter(r=>r.offers>0),vals(a,\"offers\").length],",
    " [\"נענו להצעה\",a.filter(r=>r.accepted>0),a.filter(r=>r.offers>0).length],",
    " [\"קיבלו רמז\",clues,vals(a,\"shown\").length],",
    " [\"פעלו לפי כל הרמזים שהוצגו\",clues.filter(r=>r.followed===r.shown),clues.length],",
    " [\"קיבלו רמז אוטומטי בלי בקשה עצמאית\",eligible.filter(r=>r.auto>0&&r.request===0),eligible.filter(r=>r.auto!=null).length]];",
    " html+='<section><h2>מי נעזר בריצ׳י ומה עשה עם הרמז?</h2>'+table([\"התנהגות\",\"מפגשים\",\"קודי משתתפים\"],checks.map(([l,g,d])=>[l,ratio(g.length,d),g.map(x=>bdi(x.code)).join(\" · \")]));",
    " const score=a.filter(o=>o.scorable!=null&&o.followed!=null),sc=sum(vals(score,\"scorable\")),follow=sum(vals(score,\"followed\"));",
    " html+='<p class=\"banner\">המהלך החוקי הבא תאם לרמז ב־'+ratio(follow,sc)+' מקרים שניתן להעריך. רמז שהוחלף או שלא בוצע אחריו מהלך חוקי אינו נכלל במכנה. בסך הכול הוצגו '+(sum(vals(a,\"shown\"))??\"—\")+' רמזים.</p>';",
    " const timed=a.filter(o=>o.assistedTime!=null).sort((x,y)=>y.assistedTime-x.assistedTime),max=Math.max(...vals(timed,\"assistedTime\"),1);",
    " html+='<h3>משך הסבב עם ריצ׳י לפי סוג העזרה · שניות</h3>'+timed.map(o=>{",
    "   const [l,c]=types[o.kind];",
    "   return '<div class=\"bar\">'+bdi(o.code)+'<div class=\"track\"><i style=\"width:'+100*o.assistedTime/max+'%;background:'+c+'\"></i></div>'+bdi(fmt(o.assistedTime))+'<span><i class=\"legend\" style=\"background:'+c+'\"></i>'+l+'</span></div>';",
    " }).join(\"\");",
    " html+='<details><summary>זמן לבקשה הראשונה, סוג העזרה ומעקב לפי מפגש</summary>'+table([\"קוד\",\"קבוצה\",\"שניות לבקשה\",\"בקשות\",\"הצעות\",\"נענו\",\"אוטומטיים\",\"הוצגו\",\"בוצעו מתוך ניתנים להערכה\",\"עידודים\"],a.map(o=>[bdi(o.code),bdi(o.voice+\" \"+o.mode),fmt(o.first===null?null:o.first/1000),o.request??\"—\",o.offers??\"—\",o.accepted??\"—\",o.auto??\"—\",o.shown??\"—\",ratio(o.followed,o.scorable),o.cheers??\"—\"]))+'</details></section>';",
    " html+='<section><h2>איך השתנתה תחושת הלחץ?</h2>'+table([\"נקודת מדידה · 0–10\",\"דיווחו\",\"ממוצע\",\"חציון\",\"טווח\"],[\"before\",\"between\",\"after\"].map(k=>[labels[k],...stats(vals(rows,k))]));",
    " html+='<p>בקרב מי שענו גם בתחילה וגם בסיום ('+pair.length+'), הממוצע בתחילה היה '+fmt(mean(vals(pair,\"before\")))+' ובסיום '+fmt(mean(vals(pair,\"after\")))+'. שינוי ממוצע אישי · '+bdi(fmt(mean(pair.map(r=>r.after-r.before))))+'.</p>';",
    " html+='<h3>איך תיארו את החוויה עם ריצ׳י?</h3><p>'+(only?\"רק משיבים שקיבלו רמז\":\"כל משיבי שאלון הסיום\")+' · '+z.length+' משיבים. מדד הקרבה מחייב תשובות לכל ארבעת הפריטים הראשונים. שדה חסר נשאר ריק.</p>';",
    " html+=table([\"דירוג · 1–7\",\"דיווחו\",\"ממוצע\",\"חציון\",\"טווח\"],[\"understood\",\"comfort\",\"team\",\"connected\",\"rapport\",\"reuse\",\"warmth\",\"competence\",\"natural\",\"direction\",\"lead\"].map(k=>[labels[k],...stats(vals(z,k))]));",
    " html+='<p>בסגנון העזרה, 7 מציין הצעות ו־1 הוראות. ביוזמה, 7 מציין שריצ׳י יזם ו־1 שהמשתתף יזם.</p></section>';",
    " const groups=[[\"Atlas\",\"Active\"],[\"Atlas\",\"Passive\"],[\"Lily\",\"Active\"],[\"Lily\",\"Passive\"]].map(([v,m])=>{",
    "   const test=o=>o.voice===v&&o.mode===m&&o.style===\"Collaborative\";",
    "   return {name:bdi(v+\" · \"+m),g:rows.filter(test),r:z.filter(test)}",
    " });",
    " html+='<section><h2>איך נבדלות ארבע הגרסאות של ריצ׳י?</h2><p>ההשוואה כוללת ניסיונות בסגנון שיתופי. מספר התצפיות מופיע לצד כל ממוצע. גוון כהה מציין ציון גבוה יותר ביחס לסולם של אותו מדד.</p>';",
    " const heat=[\"warmth\",\"natural\",\"after\",\"rapport\",\"competence\"];",
    " html+=table([\"קבוצה\",...heat.map(k=>labels[k])],groups.map(({name,g,r})=>[name,...heat.map(k=>cell(k===\"after\"?g:r,k,mean,true))]));",
    " const lines=[[\"מספר מפגשים\",g=>g.length],[\"עם ריצ׳י\",g=>count(g,\"assisted\")],[\"שאלוני סיום\",g=>count(g,\"after\")],[\"משך לבד בשניות\",g=>cell(g,\"soloTime\")],[\"משך עם ריצ׳י בשניות\",g=>cell(g,\"assistedTime\")],[\"סך בקשות עצמאיות\",g=>cell(g,\"request\",sum)],[\"סך רמזים אוטומטיים\",g=>cell(g,\"auto\",sum)],[\"פעלו לפי רמזים\",g=>ratio(sum(vals(g,\"followed\")),sum(vals(g,\"scorable\")))],...Object.entries(labels).map(([k,l])=>[l,(g,r)=>cell([\"before\",\"between\",\"after\"].includes(k)?g:r,k)])];",
    " html+=table([\"מדד\",...groups.map(x=>x.name)],lines.map(([label,fn])=>[label,...groups.map(({g,r})=>fn(g,r))]));",
    " if(groups.some(x=>vals(x.r,\"rapport\").length<3))html+='<p class=\"alert\">לפחות באחת הקבוצות יש פחות משלושה דירוגי קרבה. אין די בנתונים האלה כדי לקבוע איזו גרסה יוצרת יותר קרבה.</p>';",
    " const observations=[];",
    " for(const k of [\"rapport\",\"warmth\",\"competence\",\"natural\",\"after\"]){",
    "   const values=groups.map(({name,g,r})=>{",
    "     const scores=vals(k===\"after\"?g:r,k);",
    "     return {name,avg:mean(scores),n:scores.length};",
    "   }).filter(v=>v.n);",
    "   if(values.length!==4)continue;",
    "   const top=Math.max(...values.map(v=>v.avg)),bottom=Math.min(...values.map(v=>v.avg));",
    "   if(top===bottom)continue;",
    "   const summary=value=>values.filter(v=>v.avg===value).map(v=>v.name+\" \"+bdi(\"(\"+fmt(v.avg)+\", n=\"+v.n+\")\")).join(\" · \");",
    "   observations.push(\"<li>\"+labels[k]+\" · ממוצע גבוה ביותר בקבוצת \"+summary(top)+\" ונמוך ביותר בקבוצת \"+summary(bottom)+\".</li>\");",
    " }",
    " if(observations.length)html+='<h3>מה בולט במדגם הנבחר?</h3><ul>'+observations.join(\"\")+'</ul>';",
    " const outside=n-groups.reduce((acc,x)=>acc+x.g.length,0);",
    " if(outside)html+='<p>מחוץ לארבע הקבוצות עקב שיוך חסר או סגנון אחר · '+outside+'</p>';",
    " html+='<h3>כיצד נתפס הקול?</h3>'+table([\"קול\",\"נשי\",\"גברי\",\"אחר / שניהם\",\"לא בטוחים\",\"לא שמעו\",\"חסר\",\"התאמה מתוך מי ששמעו\"],[\"Lily\",\"Atlas\"].map(v=>{",
    "   const g=z.filter(o=>o.voice===v),heard=g.filter(o=>o.perceived&&o.perceived!==\"unheard\");",
    "   return [v,...[\"feminine\",\"masculine\",\"neither\",\"uncertain\",\"unheard\",null].map(k=>g.filter(o=>o.perceived===k).length),ratio(heard.filter(o=>o.perceived===(v===\"Lily\"?\"feminine\":\"masculine\")).length,heard.length)];",
    " }));",
    " html+='<h3>השוואות תיאוריות</h3>';",
    " for(const [field,left,right,metrics] of [[\"voice\",\"Lily\",\"Atlas\",[\"warmth\",\"natural\",\"competence\",\"direction\"]],[\"mode\",\"Active\",\"Passive\",[\"rapport\",\"after\",\"comfort\",\"understood\"]]]){",
    "  const r=groups.flatMap(x=>x.r),g=groups.flatMap(x=>x.g);",
    "  html+=table([\"ממוצע לפי קבוצה\",left,right,\"הפרש \"+bdi(left+\" − \"+right)],metrics.map(k=>{",
    "   const data=k===\"after\"?g:r,L=data.filter(o=>o[field]===left),R=data.filter(o=>o[field]===right);",
    "   const x=mean(vals(L,k)),y=mean(vals(R,k));",
    "   return [labels[k],cell(L,k),cell(R,k),x==null||y==null?\"—\":bdi(fmt(x-y))];",
    "  }));",
    " }",
    " html+='<div class=\"alert\">הממוצעים מבוססים על תשובות זמינות. הבדלים במדגם קטן אינם מוכיחים השפעה של הקול או היוזמה. קבלת רמז קשורה גם להתקדמות בחידה. בגרסה החדשה מדד הקרבה נאסף רק אחרי הצגת רמז. מסנן הדירוגים אינו משנה את מדדי הלחץ והביצוע.</div></section>';",
    " return html;",
    "}",
    "let data;",
    "function draw(){",
    " const from=$(\"from\").value,to=$(\"to\").value,v=$(\"version\").value,only=$(\"focus\").value;",
    " const inRange=d=>(!from||d>=from)&&(!to||d<=to);",
    " const wave=$(\"wave\").value;",
    " const rows=data.sessions.filter(x=>(!wave||x.wave===wave)&&inRange(x.day)&&(!v||String(x.version)===v));",
    "",
    " const bonusRows=data.bonuses.filter(b=>(!wave||b.wave===wave)&&inRange(b.day)&&(!v||String(b.version)===v));",
    " const bonuses=bonusRows.length;",
    " let h='<p class=\"muted\">'+bdi(from||'…')+' עד '+bdi(to||'…')+' · במקור '+data.total+' רשומות. בבחירה '+rows.reduce((s,o)=>s+o.stage.length,0)+' רשומות עיקריות ב־'+rows.length+' מפגשים. סבבי בונוס בטווח התאריכים, מחוץ לניתוח · '+bonuses+'.</p>';",
    " h+='<p class=\"muted\">סבב שני כולל מפגשים שהתחילו אחרי <bdi dir=\"ltr\">24/12/2026 21:01:56</bdi> לפי שעון ישראל. השיוך לפי חותמת הזמן בשאלון הפתיחה, ובהיעדרו לפי הרשומה המוקדמת ביותר במפגש.</p>';",
    " if(data.skipped.length||data.duplicated.length)h+='<div class=\"alert\">שורות לא תקינות · '+(data.skipped.join(\", \")||\"—\")+' · שורות שלב כפולות שהושמטו אחרי ההופעה הראשונה · '+(data.duplicated.join(\", \")||\"—\")+'</div>';",
    " for(const id of (typeof google!==\"undefined\"&&google.script?[\"2\",\"1\",\"?\"]:[\"1\",\"2\",\"?\"])){",
    "   if(wave&&wave!==id)continue;",
    "   const group=rows.filter(r=>r.wave===id);",
    "   if(!group.length&&id===\"?\"&&!wave)continue;",
    "   const title={\"1\":\"סבב ראשון\",\"2\":\"סבב שני\",\"?\":\"לא ניתן לקבוע סבב\"}[id];",
    "   h+='<h2 class=\"waveHeading\">'+title+' &nbsp; · &nbsp; '+group.length+' מפגשים &nbsp; · &nbsp; '+count(group,\"after\")+' שאלוני סיום</h2>';",
    "   if(!group.length)h+='<section>אין עדיין מפגשים בבחירה זו.</section>';",
    "   for(const ver of [...new Set(group.map(r=>r.version))].sort())h+=cohort(group.filter(r=>r.version===ver),ver,only);",
    "   const extra=bonusRows.filter(b=>b.wave===id&&b.disks===6);",
    "   if(extra.length){",
    "     const total=k=>sum(vals(extra,k))??\"—\";",
    "     h+='<section><h3>בונוס • שש טבעות</h3>'+table([\"משחקים\",\"מהלכים\",\"בקשות\",\"הצעות שהתקבלו\",\"אוטומטיים\",\"רמזים שהוצגו\",\"בוצעו / ניתנים להערכה\"],[[extra.length,total(\"moves\"),total(\"requests\"),total(\"accepted\"),total(\"automatic\"),total(\"shown\"),bdi(total(\"followed\")+\" / \"+total(\"scorable\"))]]);",
    "     h+='<p>זמינות העזרה · '+fmt(mean(vals(extra,\"useful\")))+' מתוך 7 · בחירה חוזרת בריצ׳י · '+fmt(mean(vals(extra,\"reuse\")))+' מתוך 7 · שאלוני בונוס · '+vals(extra,\"reuse\").length+'</p></section>';",
    "   }",
    " }",
    " $(\"view\").innerHTML=h;",
    "}",
    "function reset(){",
    " const days=data.sessions.map(r=>r.day).sort();",
    " $(\"from\").value=days[0]||\"\";$(\"to\").value=days.at(-1)||\"\";",
    " $(\"wave\").value=\"\";",
    " $(\"version\").value=$(\"focus\").value=\"\";draw();",
    "}",
    "function loadData(d){",
    " data=d;$(\"filters\").hidden=false;$(\"status\").hidden=true;reset();",
    "}",
    "$(\"print\").onclick=()=>window.print();",
    "$(\"all\").onclick=reset;",
    "$(\"latest\").onclick=()=>{reset();$(\"from\").value=$(\"to\").value;draw()};",
    "$(\"filters\").onchange=draw;",
    "const snapshot=JSON.parse($(\"snapshot\").textContent);",
    "// Only included in the private, spreadsheet-bound dialog.",
    "let busy = false, synced = \"\", lastData = \"\", activeCall = 0;",
    "function refreshStudy(initial) {",
    "  if (busy || (!initial && document.hidden)) return;",
    "  busy = true;",
    "  const token = ++activeCall;",
    "  $(\"refresh\").disabled = true;",
    "  function finish() {",
    "    clearTimeout(timeout);",
    "    busy = false;",
    "    $(\"refresh\").disabled = false;",
    "  }",
    "  function failed() {",
    "    if (activeCall !== token) return;",
    "    activeCall++;",
    "    finish();",
    "    $(\"sync\").textContent = \"הרענון נכשל. לתוצאות חיות עברו ללשונית Reachy Live או פתחו מחדש את הלוח.\" + (synced ? \" הנתונים המוצגים נכונים ל־\" + synced : \"\");",
    "    $(\"sync\").style.color = \"#99412d\";",
    "  }",
    "  const timeout = setTimeout(failed,45000);",
    "  function received(next) {",
    "    if (activeCall !== token) return;",
    "    try {",
    "      const json = JSON.stringify(next);",
    "      if (json !== lastData) {",
    "        const first = !data;",
    "        const open = Array.from(document.querySelectorAll(\"#view details\"),d=>d.open);",
    "        const position = window.scrollY;",
    "        data = next;",
    "        if (first) {",
    "          $(\"filters\").hidden = false;",
    "          $(\"from\").value = $(\"to\").value = \"\";",
    "        }",
    "        draw();",
    "        document.querySelectorAll(\"#view details\").forEach((d,i)=>{d.open=!!open[i]});",
    "        if (!first) window.scrollTo(0,position);",
    "        lastData = json;",
    "      }",
    "      synced = new Date().toLocaleTimeString(\"he-IL\",{timeZone:\"Asia/Jerusalem\",hour12:false});",
    "      $(\"sync\").style.color = \"\";",
    "      $(\"sync\").textContent = \"עודכן בשעה \"+synced+\" · שעון ישראל · \"+count(data.sessions,\"after\")+\" שאלוני סיום בגיליון\";",
    "      finish();",
    "    } catch(error) { failed(); }",
    "  }",
    "  if (initial === true && snapshot) return received(snapshot);",
    "  google.script.run.withFailureHandler(failed).withSuccessHandler(received).readReachyDashboard();",
    "}",
    "$(\"refresh\").onclick = refreshStudy;",
    "$(\"all\").onclick = () => {",
    "  for (const id of [\"from\",\"to\",\"version\",\"focus\",\"wave\"]) $(id).value = \"\";",
    "  draw();",
    "};",
    "document.addEventListener(\"visibilitychange\",refreshStudy);",
    "setInterval(refreshStudy,15000);",
    "refreshStudy(true);",
    "</script>",
    "</html>"
  ].join("\n");
}
