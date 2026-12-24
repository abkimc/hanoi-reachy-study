// Only included in the private, spreadsheet-bound dialog.
let busy = false, synced = "", lastData = "", activeCall = 0;
function refreshStudy(initial) {
  if (busy || (!initial && document.hidden)) return;
  busy = true;
  const token = ++activeCall;
  $("refresh").disabled = true;
  function finish() {
    clearTimeout(timeout);
    busy = false;
    $("refresh").disabled = false;
  }
  function failed() {
    if (activeCall !== token) return;
    activeCall++;
    finish();
    $("sync").textContent = "הרענון נכשל. לתוצאות חיות עברו ללשונית Reachy Live או פתחו מחדש את הלוח." + (synced ? " הנתונים המוצגים נכונים ל־" + synced : "");
    $("sync").style.color = "#99412d";
  }
  const timeout = setTimeout(failed,45000);
  function received(next) {
    if (activeCall !== token) return;
    try {
      const json = JSON.stringify(next);
      if (json !== lastData) {
        const first = !data;
        const open = Array.from(document.querySelectorAll("#view details"),d=>d.open);
        const position = window.scrollY;
        data = next;
        if (first) {
          $("filters").hidden = false;
          $("from").value = $("to").value = "";
        }
        draw();
        document.querySelectorAll("#view details").forEach((d,i)=>{d.open=!!open[i]});
        if (!first) window.scrollTo(0,position);
        lastData = json;
      }
      synced = new Date().toLocaleTimeString("he-IL",{timeZone:"Asia/Jerusalem",hour12:false});
      $("sync").style.color = "";
      $("sync").textContent = "עודכן בשעה "+synced+" · שעון ישראל · "+count(data.sessions,"after")+" שאלוני סיום בגיליון";
      finish();
    } catch(error) { failed(); }
  }
  if (initial === true && snapshot) return received(snapshot);
  google.script.run.withFailureHandler(failed).withSuccessHandler(received).readReachyDashboard();
}
$("refresh").onclick = refreshStudy;
$("all").onclick = () => {
  for (const id of ["from","to","version","focus","wave"]) $(id).value = "";
  draw();
};
document.addEventListener("visibilitychange",refreshStudy);
setInterval(refreshStudy,15000);
refreshStudy(true);
