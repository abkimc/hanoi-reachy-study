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
