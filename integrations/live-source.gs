/**
 * @OnlyCurrentDoc
 * Bind only to the study response spreadsheet. No public web app or HTTP methods.
 */
function onOpen() {
  SpreadsheetApp.getUi().createMenu("Reachy").addItem("Live dashboard", "showReachyDashboard").addToUi();
}

function showReachyDashboard() {
  const html = HtmlService.createHtmlOutput(reachyHtml_()).setWidth(1160).setHeight(770);
  SpreadsheetApp.getUi().showModelessDialog(html, "Reachy Mini  ·  תוצאות בזמן אמת");
}

function readReachyDashboard() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const required = ["Record ID", "Participant code", "Study stage", "Voice", "Initiative", "Round", "Hints shown"];
  const matches = book.getSheets().filter(s => {
    if (s.getLastColumn() < required.length) return false;
    const keys = s.getRange(1,1,1,s.getLastColumn()).getValues()[0];
    return required.every(key => keys.includes(key));
  });
  if (matches.length !== 1) throw new Error("Expected a single Reachy responses tab.");
  const sheet = matches[0];
  const [header, ...values] = sheet.getDataRange().getValues();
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
