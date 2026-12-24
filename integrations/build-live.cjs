// Build the bound Apps Script from the same parser and charts as the offline page.
const fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,f),"utf8").replaceAll("\r","").trim();
const source=read("../analysis.html");
if (!source.includes('application/json">null</script>')) throw Error("Never package a populated report");
const shared=source.slice(source.indexOf("const iso="),source.indexOf("const vals="));
const page=source.replace(/<meta http-equiv="Content-Security-Policy".*?>/,"")
  .replace(/<header>.*?<\/header>/,'<header><div><small>REACHY MINI &nbsp; / &nbsp; HANOI</small><h1>עזרה וקרבה בזמן פתרון החידה</h1><p>תוצאות מגיליון התגובות · רענון אוטומטי כל 15 שניות כשהחלון גלוי</p></div></header><div id="liveSync"><span id="sync" role="status">טוען את התגובות…</span><button id="refresh">רענון עכשיו</button></div>')
  .replace(/<footer>.*?<\/footer>/,'<footer>לצוות המחקר בלבד · הנתונים מוצגים מתוך הגיליון הפרטי</footer>')
  .replace(/\$\("file"\).onchange=[\s\S]*?(?=\$\("print"\))/, "")
  .replace('if(snapshot)loadData(snapshot);',()=>read("live-ui.js"))
  .replace("היום האחרון בקובץ","היום האחרון בגיליון");
const rendered=read("live-source.gs")+"\n\n"+shared+"\nfunction reachyHtml_() {\n  return [\n"+page.split("\n").map(x=>"    "+JSON.stringify(x)).join(",\n")+'\n  ].join("\\n");\n}\n';
fs.writeFileSync(path.join(__dirname,"ReachyDashboard.gs"), rendered);
