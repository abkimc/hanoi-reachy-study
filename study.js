(() => {
"use strict";
const $ = id => document.getElementById(id);
const config = { ...window.STUDY_CONFIG };
const params = new URLSearchParams(location.search);
const preview = params.get("preview");
const protocols = {
  "voice-initiative": ["lily-collaborative", "atlas-collaborative", "lily-collaborative-passive", "atlas-collaborative-passive"],
  "voice-style": ["lily-collaborative", "atlas-collaborative", "lily-directive", "atlas-directive"],
  style: ["lily-collaborative", "lily-directive"],
  voice: ["lily-collaborative", "atlas-collaborative"],
  warmth: ["lily-warm", "lily-firm"],
  initiative: ["lily-collaborative", "lily-collaborative-passive"]
};
const demo = Object.values(protocols).flat().includes(preview);
// Only the published study origin submits responses. Previews never send data.
if (params.has("preview") || location.origin !== config.studyOrigin) config.formsEndpoint = "";
const uuid = () => crypto.randomUUID();
const run = { id: uuid(), code: "", condition: "", events: [] };
const assignedCode = params.get("participant");
const validCode = /^[A-Za-z0-9_-]{1,32}$/;
run.code = validCode.test(assignedCode || "") ? assignedCode : "H-" + run.id.slice(0, 8).toUpperCase();
$("participant").textContent = config.formsEndpoint ? "Session " + run.code : "Preview · no uploads";
function assign() {
  const options = protocols[config.protocol];
  const arm = demo ? preview : options[crypto.getRandomValues(new Uint8Array(1))[0] % options.length];
  const [voice, style, passive] = arm.split("-");
  run.assignment = { version: 5, rulesBefore: "solo", protocol: demo ? "demo" : config.protocol, voice, style,
    initiative: passive ? "on_request" : "active" };
  // Keep the legacy code for older endpoints. Every submission also carries the full assignment.
  run.condition = ["directive", "firm"].includes(style) ? "direct" : "friendly";
}
$("privacy").textContent = config.formsEndpoint
  ? "We save your session code, ratings, moves, hint use, audio playback events and any age or sex you provide in Google Forms. Typed questions stay on your device."
  : "Preview mode. Download your session at the end to save a copy.";
const stress = ["stress", "How stressed do you feel right now?", 0, 10, "No stress", "Extreme stress"];
const followup = [
  stress,
  ["understood", "Reachy understood what I needed.", 1, 7],
  ["comfortable", "I felt comfortable interacting with Reachy.", 1, 7],
  ["coordinated", "Reachy and I worked well together.", 1, 7],
  ["connected", "I felt a connection with Reachy.", 1, 7],
  ["reuse", "I would use Reachy for another puzzle.", 1, 7],
  ["warmth", "Reachy came across as warm and friendly.", 1, 7],
  ["competence", "Reachy came across as capable and knowledgeable.", 1, 7]
];
function makeRatings(id, items) {
  for (const [key, title, min, max, low = "Strongly disagree", high = "Strongly agree"] of items) {
    const field = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = title;
    const choices = document.createElement("div");
    choices.className = "ratings";
    choices.style.setProperty("--count", max - min + 1);
    for (let value = min; value <= max; value++) {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      Object.assign(radio, { type: "radio", name: key, value, required: true });
      radio.setAttribute("aria-label", String(value));
      const chip = document.createElement("span");
      chip.textContent = value;
      const position = (value - min) / (max - min);
      const favorable = key === "stress" ? 1 - position : position;
      chip.style.setProperty("--tone", ["direction", "initiative"].includes(key) ? "#e9e9ff" : "hsl(" + (5 + 140 * favorable) + " 72% 86%)");
      label.append(radio, chip);
      choices.append(label);
    }
    const anchors = document.createElement("div");
    anchors.className = "anchors";
    for (const text of [low, high]) {
      const anchor = document.createElement("span");
      anchor.textContent = text;
      anchors.append(anchor);
    }
    field.append(legend, choices, anchors);
    $(id).append(field);
  }
}
makeRatings("preRatings", [stress]);
makeRatings("midRatings", [stress]);
makeRatings("postRatings", followup);
makeRatings("bonusRatings", [
  ["bonusUseful", "How useful was it to have Reachy available for help during the bonus round?", 1, 7, "Not at all useful", "Very useful"],
  ["bonusReuse", "How likely are you to choose Reachy for another difficult puzzle?", 1, 7, "Very unlikely", "Very likely"]
]);
makeRatings("checks", [
  ["direction", "How did Reachy guide you?", 1, 7, "Gave instructions", "Made suggestions"],
  ["initiative", "Who took the lead in offering or asking for help?", 1, 7, "I did", "Reachy did"],
  ["natural", "Reachy’s voice sounded natural.", 1, 7]
]);
const natural = document.querySelector("[name=natural]").closest("fieldset");
const perception = $("perceived");
perception.after(natural);
perception.onchange = () => {
  natural.hidden = natural.disabled = !perception.value || perception.value === "unheard";
};
perception.onchange();
// Distinguish an offer from a displayed clue. Audio alone is not evidence of help.
function routeSurvey(events) {
  const clue = events.some(e => e.type === "hint_shown");
  const contact = clue || events.some(e => e.type === "help_offered" || e.type === "help_requested");
  run.exposure = clue ? "clue" : contact ? "contact" : "none";
  for (const key of ["understood","comfortable","coordinated","connected","competence","direction","initiative"]) {
    const field = document.querySelector('[name="' + key + '"]').closest("fieldset");
    field.disabled = field.hidden = !(key === "initiative" ? contact : clue);
  }
  $("surveyNote").hidden = clue;
  $("surveyNote").textContent = contact
    ? "You didn’t receive a hint, so we’ve skipped questions about using one."
    : "You played without a help exchange. We’ve skipped the teamwork and guidance questions.";
  $("guidanceTitle").hidden = !contact;
}
function screen(id) {
  const screens = ["before", "puzzle", "between", "after"];
  const current = id === "puzzle" ? (assisted ? 2 : 1) : id === "between" ? 1 : id === "after" ? 3 : 0;
  screens.forEach((name, i) => {
    $(name).hidden = id !== name;
    const step = $("progress").children[i];
    if (i === current) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  });
  window.scrollTo(0, 0);
  const title = $(id).querySelector("h1");
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}
screen("before");

const pegCount = config.pegs;
const roundRules = document.querySelector("#before .rules").cloneNode(true);
roundRules.open = false;
document.querySelector(".board-panel").append(roundRules);
let bonus = false, assisted = false, diskCount = config.soloDisks;
let board = Array(diskCount).fill(0), selected = null, drag = null;
let phase = "orientation", started, deadline, t, count = 0, replyId = 0;
let advice, lastProgress, offered, given, roundSeconds;
let offerReason = "no_progress";
function resetProgress() {
  lastProgress = Date.now();
  offered = given = false;
}
let clipTimer;
const voicePlayer = $("coachVoice");
const colors = ["#ff963b", "#fa6474", "#26bda8", "#8972fa", "#f9c945", "#3482e5"];
const colorNames = ["orange", "coral", "teal", "purple", "yellow", "blue"];
const time = () => started === undefined ? null : Math.round(performance.now() - started);
let orientationStart;
function log(type, details = {}) {
  const ms = time();
  const pre = ms === null ? {preMs: Math.round(performance.now() - orientationStart)} : {};
  run.events.push({ type, ms, ...pre, ...details });
}
const topDisk = (state, peg) => state.indexOf(peg);
function neighbors(state) {
  const moves = [];
  for (let from = 0; from < pegCount; from++) {
    const disk = topDisk(state, from);
    if (disk < 0) continue;
    for (let to = 0; to < pegCount; to++) {
      const dest = topDisk(state, to);
      if (to !== from && (dest < 0 || dest > disk)) {
        const next = [...state];
        next[disk] = to;
        moves.push({ from, to, disk, next });
      }
    }
  }
  return moves;
}
// Reverse BFS gives an exact distance for every legal board, including detours.
const distanceTables = new Map();
function distance(state) {
  if (!distanceTables.has(state.length)) {
    const goal = Array(state.length).fill(pegCount - 1);
    const queue = [goal], table = new Map([[goal.join(""), 0]]);
    for (const node of queue) {
      const d = table.get(node.join(""));
      for (const {next} of neighbors(node)) {
        const key = next.join("");
        if (table.has(key)) continue;
        table.set(key, d + 1);
        queue.push(next);
      }
    }
    distanceTables.set(state.length, table);
  }
  return distanceTables.get(state.length).get(state.join(""));
}
function solve(state) {
  return neighbors(state).find(move => distance(move.next) < distance(state));
}
function draw() {
  $("board").replaceChildren();
  for (let peg = 0; peg < pegCount; peg++) {
    const button = document.createElement("button");
    button.className = "peg";
    button.disabled = phase !== "running";
    button.dataset.peg = peg;
    button.setAttribute("aria-pressed", String(selected === peg));
    const rod = document.createElement("span");
    rod.className = "rod";
    const stack = document.createElement("span");
    stack.className = "stack";
    board.forEach((position, disk) => {
      if (position !== peg) return;
      const piece = document.createElement("span");
      piece.className = "disk";
      piece.dataset.disk = disk;
      piece.style.width = (bonus ? 37 + disk * 11 : 43 + disk * 12) + "%";
      piece.style.setProperty("--ring", colors[disk]);
      piece.setAttribute("aria-hidden", "true");
      stack.append(piece);
    });
    const label = document.createElement("span");
    label.textContent = "Peg " + (peg + 1) + (peg === pegCount - 1 ? " · Goal" : "");
    button.setAttribute("aria-label", label.textContent + ", " + stack.childElementCount + (stack.childElementCount === 1 ? " disk" : " disks"));
    if (stack.childElementCount) button.setAttribute("aria-label", button.getAttribute("aria-label") + ", " + colorNames[topDisk(board, peg)] + " on top");
    button.append(rod, stack, label);
    $("board").append(button);
  }
}
function move(from, to, input) {
  if (phase !== "running") return;
  if (Date.now() >= deadline) return end("time_limit");
  const moving = neighbors(board).find(move => move.from === from && move.to === to);
  selected = null;
  if (!moving) {
    $("moveNote").textContent = "Choose an empty peg or one with a larger disk on top.";
    log("illegal_move", { from: from + 1, to: to + 1, input });
    if (assisted && $("offer").hidden && voicePlayer.paused) clip("retry");
  } else {
    const before = distance(board);
    board = moving.next;
    const remaining = distance(board), progress = remaining < before;
    if (progress) resetProgress();
    if (assisted && (!$("offer").hidden || advice)) {
      if (!$("offer").hidden) log("offer_passed", { reason: offerReason });
      closeOffer();
      silence();
      clip("idle");
      $("reply").textContent = "You can ask for the next move at any time.";
    }
    if (phase === "running") {
      count++;
      const moveMs = time();
      log("move", { ms: moveMs, progress, remaining, from: from + 1, to: to + 1, disk: moving.disk + 1, input, board: board.map(peg => peg + 1) });
      if (advice) {
        const followed = advice.from === from && advice.to === to;
        log("hint_outcome", { ms: moveMs, request: advice.request, input: advice.input, elapsedMs: moveMs - advice.shownMs, followed });
        if (followed && remaining > 0) encourage(advice.request, moveMs);
        advice = null;
      }
    }
    $("moveNote").textContent = "Choose your next ring.";
  }
  draw();
  $("moves").textContent = count + (count === 1 ? " move" : " moves");
  if (input === "keyboard") $("board").children[to]?.focus();
  if (phase === "running" && board.every(peg => peg === pegCount - 1)) end("solved");
}
let suppressClickUntil = 0;
$("board").onclick = event => {
  if (phase !== "running" || performance.now() < suppressClickUntil) return;
  const pegButton = event.target.closest(".peg");
  if (!pegButton) return;
  const peg = Number(pegButton.dataset.peg);
  if (selected !== null && selected !== peg) return move(selected, peg, event.detail === 0 ? "keyboard" : "tap");
  selected = selected === peg || topDisk(board, peg) < 0 ? null : peg;
  $("moveNote").textContent = selected === null ? "Choose a peg with a disk." : "Now choose a destination.";
  draw();
  if (event.detail === 0) $("board").children[peg].focus();
};
$("board").onpointerdown = event => {
  if (!event.isPrimary || event.button !== 0 || phase !== "running") return;
  const disk = event.target.closest(".disk");
  if (!disk) return;
  const from = Number(disk.closest(".peg").dataset.peg);
  if (+disk.dataset.disk !== topDisk(board, from)) return;
  drag = { id: event.pointerId, from, disk, x: event.clientX, y: event.clientY };
};
$("board").onpointermove = event => {
  if (drag?.id !== event.pointerId) return;
  if (!drag.ghost && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
  if (!drag.ghost) {
    drag.ghost = drag.disk.cloneNode();
    drag.ghost.classList.add("ghost");
    drag.ghost.style.width = drag.disk.getBoundingClientRect().width + "px";
    document.body.append(drag.ghost);
    $("board").setPointerCapture(event.pointerId);
  }
  drag.ghost.style.left = event.clientX + "px";
  drag.ghost.style.top = event.clientY + "px";
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".peg");
  for (const peg of $("board").children) peg.classList.toggle("drop", peg === target);
};
function release(event) {
  if (drag?.id !== event.pointerId) return;
  const active = drag;
  drag = null;
  if (!active.ghost) return;
  active.ghost.remove();
  for (const peg of $("board").children) peg.classList.remove("drop");
  suppressClickUntil = performance.now() + 350;
  if (event.type !== "pointerup") return;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".peg");
  if (target && +target.dataset.peg !== active.from) move(active.from, +target.dataset.peg, event.pointerType + "_drag");
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
function clip(name) {
  clearTimeout(clipTimer);
  const robot = $("robot");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { robot.pause(); return; }
  robot.src = "media/" + name + ".webm?v=3";
  robot.play().catch(() => {});
  if (name !== "idle") clipTimer = setTimeout(() => clip("idle"), 2900);
}
function checkAssistance() {
  if (!assisted || phase !== "running" || run.assignment.initiative !== "active") return;
  const waitMs = Date.now() - lastProgress;
  if (waitMs >= config.clueMs && !given) {
    given = offered = true;
    // Never replay a hint for the same board if it is already visible.
    if (!advice) help("", "automatic");
  } else if (waitMs >= config.offerMs && !offered && !given && !advice) {
    offered = true;
    log("help_offered", { reason: offerReason, waitMs });
    $("offer").hidden = false;
    $("hint").hidden = true;
    say([cue("offer")], "thinking");
  }
}
function tick() {
  const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  $("timer").textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  $("timer").classList.toggle("urgent", seconds <= 60);
  if (!seconds) end("time_limit");
  else checkAssistance();
}
$("start").onclick = () => {
  if (phase !== "orientation") return;
  silence();
  $("hearRules").hidden = true;
  if (assisted) {
    clip("idle");
    $("reply").textContent = window.REACHY_LINES[cue("ready")];
  } else {
    clearTimeout(clipTimer);
    $("robot").pause();
    $("coachPanel").hidden = true;
    $("puzzle").classList.add("solo");
    window.scrollTo(0, 0);
  }
  board = Array(diskCount).fill(0);
  selected = null;
  phase = "running";
  started = performance.now();
  resetProgress();
  deadline = lastProgress + roundSeconds * 1000;
  draw();
  $("start").hidden = true;
  $("stop").hidden = false;
  $("hint").hidden = $("ask").hidden = !assisted;
  $("moveNote").textContent = "Drag a top ring or choose two pegs.";
  log("task_started", { ms: 0, limitSeconds: roundSeconds, remaining: distance(board),
    soundEnabled: $("sound").checked, orientationMs: Math.round(started - orientationStart),
    startedUtc: new Date(lastProgress).toISOString() });
  t = setInterval(tick, 250);
  tick();
};
function prepareRound(withReachy) {
  assisted = withReachy;
  diskCount = bonus ? config.bonusDisks : assisted ? config.assistedDisks : config.soloDisks;
  roundSeconds = bonus ? config.bonusSeconds : assisted ? config.assistedSeconds : config.soloSeconds;
  $("puzzle").classList.toggle("bonus", bonus);
  $("progress").hidden = bonus;
  requestId = 0;
  cheers = 0;
  lastCheer = -Infinity;
  $("offer").hidden = $("hint").hidden = $("ask").hidden = true;
  $("question").value = "";
  roundRules.open = false;
  phase = "orientation";
  orientationStart = performance.now();
  board = Array(diskCount).fill(0);
  started = undefined;
  selected = advice = null;
  count = 0;
  // Reachy introduces the task before solo play. Only the timed solo task is unassisted.
  $("coachPanel").hidden = false;
  $("hearRules").hidden = assisted;
  $("puzzle").classList.remove("solo");
  $("board").style.setProperty("--pegs", pegCount);
  $("taskTitle").textContent = "Move the tower to Peg " + pegCount;
  $("roundLabel").textContent = (bonus ? "Bonus · With Reachy" : assisted ? "Round 2 · With Reachy" : "Round 1 · Solo") + " · " + diskCount + " rings";
  $("moveNote").textContent = "Start the timer to unlock the rings.";
  $("start").textContent = bonus ? "Start bonus" : "Start round " + (assisted ? 2 : 1);
  log("assignment", { ...run.assignment, round: bonus ? "bonus" : assisted ? "assisted" : "solo", parentId: bonus ? run.id : undefined,
    soundEnabled: $("sound").checked, orientationUtc: new Date().toISOString() });
  $("timer").textContent = Math.floor(roundSeconds / 60) + ":" + String(roundSeconds % 60).padStart(2, "0");
  $("timer").classList.remove("urgent");
  $("moves").textContent = "0 moves";
  $("start").hidden = false;
  $("stop").hidden = true;
  screen("puzzle");
  draw();
  if (assisted) {
    say([bonus ? "bonus" : "rejoin"], "hint");
  } else {
    briefRules();
  }
}
function end(outcome) {
  if (phase !== "running") return;
  phase = "done";
  clearInterval(t);
  silence();
  if (advice) log("hint_unresolved", { request: advice.request, input: advice.input });
  if (assisted && !$("offer").hidden) log("offer_expired", { reason: "round_end" });
  if (drag) { drag.ghost?.remove(); drag = null; }
  const durationMs = time();
  log("task_ended", { ms: durationMs, outcome, endedUtc: new Date().toISOString() });
  const round = bonus ? "bonus" : assisted ? "assisted" : "solo";
  const record = { outcome, durationMs, pegs: pegCount, disks: diskCount, events: run.events };
  run[round] = record;
  run.events = [];
  // Save completed play even if the participant leaves during the final questionnaire.
  if (!bonus) queueRecord(round, record);
  if (assisted) {
    $("robot").pause();
    clearTimeout(clipTimer);
  }
  const result = {
    solved: "You solved the puzzle in " + count + " moves.",
    time_limit: "The time is up.",
    stopped: "You ended the round."
  }[outcome];
  if (!assisted) {
    $("soloOutcome").textContent = result;
    screen("between");
    return;
  }
  if (bonus) {
    $("after").querySelector("h1").textContent = "Bonus complete";
    $("bonusSurvey").hidden = false;
    $("after").querySelector(".eyebrow").textContent = "Six rings";
    $("outcome").textContent = result + (outcome === "solved" ? "" : " Moves made: " + count + ".");
    screen("after");
    saveBonus();
  } else {
    routeSurvey(record.events);
    $("outcome").textContent = result;
    screen("after");
  }
  const closing = $("closing");
  closing.src = outcome === "solved" ? "media/success.webm" : "media/finish.webm";
  closing.src += "?v=3";
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) closing.play().catch(() => {});
}
$("stop").onclick = () => end("stopped");
let cheers = 0, lastCheer = -Infinity;
function encourage(request, ms) {
  const lines = ["team-one","team-two","team-three"];
  if (run.assignment.style !== "collaborative" || cheers >= lines.length || ms - lastCheer < 15000) return;
  const line = lines[cheers++];
  lastCheer = ms;
  log("encouragement", {line, request});
  say([line], "success", request);
}
let speaking = null, speakingRequest;
const cue = kind => run.assignment.style + "-" + kind;
function silence() {
  replyId++;
  if (!assisted && phase === "orientation") $("start").textContent = "Start round 1";
  voicePlayer.onended = voicePlayer.onerror = null;
  voicePlayer.pause();
  if (speaking) log("audio_interrupted", { line: speaking, request: speakingRequest });
  speaking = null;
  speakingRequest = undefined;
  $("voiceStatus").textContent = $("sound").checked ? "Sound on" : "Captions only";
}
function closeOffer() {
  $("offer").hidden = true;
  $("hint").hidden = false;
}
function say(lines, animation = "hint", request) {
  silence();
  const id = replyId;
  const captions = lines.map(key => window.REACHY_LINES[key]);
  const briefing = lines.length > 2;
  $("reply").textContent = briefing ? captions[0] : captions.join(" ");
  clip(animation);
  if (!$("sound").checked) {
    log("audio_muted", { lines, request });
    if (briefing) roundRules.open = true;
    return;
  }
  let index = 0;
  if (briefing) $("start").textContent = "Skip intro & start";
  function advance() {
    if (id !== replyId || phase === "done") return;
    if (index === lines.length) {
      if (briefing) $("start").textContent = "Start round 1";
      $("voiceStatus").textContent = "Sound on";
      return clip("idle");
    }
    if (briefing) $("reply").textContent = captions[index];
    const key = lines[index++];
    const url = "media/voice/" + run.assignment.voice + "/" + key + ".wav" +
      (["bonus","rules-moves"].includes(key) ? "?v=minimum2" : "");
    const requested = performance.now();
    $("voiceStatus").textContent = "Loading audio…";
    const failed = () => {
      if (id !== replyId) return;
      silence();
      log("audio_failed", { line: key, request });
      $("voiceStatus").textContent = "Audio unavailable · captions on";
      if (briefing) roundRules.open = true;
      clip("idle");
    };
    voicePlayer.src = url;
    voicePlayer.onended = () => {
      if (id !== replyId) return;
      log("audio_ended", { line: key, request });
      speaking = null;
      advance();
    };
    voicePlayer.onerror = failed;
    voicePlayer.play().then(() => {
      if (id !== replyId || phase === "done") return;
      speaking = key;
      speakingRequest = request;
      log("audio_started", { line: key, request, delayMs: Math.round(performance.now() - requested) });
      $("voiceStatus").textContent = "Speaking…";
      if (index === 1) clearTimeout(clipTimer);
    }).catch(failed);
  }
  advance();
}
function briefRules() {
  if (assisted || phase !== "orientation") return;
  say(["hello", "rules-goal", "rules-two", "rules-moves"]);
}
$("sound").onchange = () => {
  log("sound_setting", { enabled: $("sound").checked });
  silence();
  clip("idle");
  if (!assisted && phase === "orientation") briefRules();
};
$("hearRules").onclick = () => {
  if (!assisted && phase === "orientation") {
    $("sound").checked = true;
    log("rules_replayed");
    briefRules();
  }
};
let requestId = 0;
function help(question, input) {
  if (!assisted || phase !== "running") return;
  if (Date.now() >= deadline) return end("time_limit");
  const then = performance.now();
  const hint = solve(board);
  if (!hint) return;
  const id = ++requestId;
  if (input !== "offer" && !$("offer").hidden) log(input === "automatic" ? "offer_expired" : "offer_passed", { reason: offerReason });
  closeOffer();
  log(input === "automatic" ? "automatic_hint" : input === "offer" ? "offer_accepted" : "help_requested",
      { input, request: id, waitMs: Date.now() - lastProgress });
  if (advice) log("hint_superseded", { request: advice.request });
  advice = { ...hint, request: id, input, shownMs: time() };
  const style = run.assignment.style === "firm" ? "directive" : run.assignment.style;
  const key = [style, hint.disk, hint.from + 1, hint.to + 1].join("-");
  const lines = question ? [explainRule(question), key] : [key];
  say(lines, "hint", id);
  advice.shownMs = time();
  log("hint_shown", { ms: advice.shownMs, request: id, input, disk: hint.disk + 1, line: key, from: hint.from + 1, to: hint.to + 1, latencyMs: Math.round(performance.now() - then), soundEnabled: $("sound").checked });
}
function explainRule(question) {
  if (/larger|smaller|size|big/i.test(question)) return "size";
  if (/goal|finish|win/i.test(question)) return "goal";
  return "top";
}
$("hint").onclick = () => help("", "button");
$("ask").onsubmit = event => {
  event.preventDefault();
  const question = $("question").value.trim();
  if (!question) return;
  $("question").value = "";
  help(question, "typed");
};
$("accept").onclick = () => help("", "offer");
$("dismiss").onclick = () => {
  closeOffer();
  log("offer_dismissed", { reason: offerReason });
  silence();
  clip("idle");
  $("reply").textContent = "Keep playing. I’ll give a hint if you still need it.";
};

function submitToForms(record) {
  if (!config.formsEndpoint) return Promise.resolve(false);
  record = { ...record, assignment: run.assignment };
  return new Promise((resolve, reject) => {
    const nonce = uuid();
    const form = document.createElement("form");
    const frame = document.createElement("iframe");
    frame.name = "study_" + nonce;
    frame.hidden = form.hidden = true;
    Object.assign(form, { action: config.formsEndpoint, target: frame.name, method: "POST" });
    for (const [name, value] of Object.entries({ payload: JSON.stringify(record), nonce, origin: location.origin })) {
      const input = document.createElement("input");
      Object.assign(input, { name, value, type: "hidden" });
      form.append(input);
    }
    const cleanup = () => {
      clearTimeout(timeout);
      window.removeEventListener("message", receipt);
      frame.remove();
      form.remove();
    };
    function receipt(event) {
      const hostname = new URL(event.origin === "null" ? "https://invalid.local" : event.origin).hostname;
      if (!(hostname === "script.google.com" || hostname.endsWith(".googleusercontent.com")) || event.data?.nonce !== nonce) return;
      cleanup();
      if (event.data.ok) resolve(true);
      else reject(new Error("Google Forms could not save the response."));
    }
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Google Forms did not confirm the response."));
    }, 35000);
    window.addEventListener("message", receipt);
    document.body.append(frame, form);
    form.submit();
  });
}
const readRatings = form => Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, Number(value)]));
const uploads = new Map();
function sendRecord(record) {
  return submitToForms(record).catch(() => false);
}
function queueRecord(stage, fields) {
  const record = { id: run.id, code: run.code, condition: run.condition, stage, ...fields };
  uploads.set(stage, { record, pending: sendRecord(record) });
}
$("baseline").onsubmit = event => {
  event.preventDefault();
  const fields = new FormData(event.currentTarget);
  run.pre = { stress: Number(fields.get("stress")) };
  run.demographics = { age: fields.get("age") ? Number(fields.get("age")) : null, sex: fields.get("sex") || null };
  assign();
  queueRecord("before", { ratings: run.pre, demographics: run.demographics });
  prepareRound(false);
};
$("checkpoint").onsubmit = event => {
  event.preventDefault();
  run.mid = readRatings(event.currentTarget);
  queueRecord("between", { ratings: run.mid });
  prepareRound(true);
};
$("followup").onsubmit = async event => {
  event.preventDefault();
  const button = event.currentTarget.querySelector("button");
  button.disabled = true;
  if (!run.post) {
    const { direction, initiative, natural, ...post } = readRatings(event.currentTarget);
    run.post = post;
    run.checks = { direction, initiative: initiative ?? null, natural: natural ?? null, perceived: perception.value };
    for (const control of event.currentTarget.querySelectorAll("input,select")) control.disabled = true;
  }
  const record = { id: run.id, code: run.code, condition: run.condition, stage: "after", ratings: run.post, checks: run.checks, exposure: run.exposure };
  $("download").hidden = false;
  if (!config.formsEndpoint) {
    showChallenge();
    $("saveStatus").textContent = "Preview complete. Download the session record below.";
    return;
  }
  $("saveStatus").textContent = "Saving your questionnaires and task record…";
  try {
    for (const upload of uploads.values()) {
      if (!(await upload.pending)) upload.pending = sendRecord(upload.record);
      if (!(await upload.pending)) throw new Error("Google Forms did not confirm the " + upload.record.stage + " record.");
    }
    await submitToForms(record);
    showChallenge();
    $("saveStatus").textContent = "Session saved to Google Forms. Thank you.";
  } catch (error) {
    $("saveStatus").textContent = error.message + " Retry or download the record.";
    button.textContent = "Retry save";
    button.disabled = false;
  }
};
function showChallenge() {
  $("followup").hidden = true;
  $("after").querySelector("h1").textContent = "Thank you!";
  $("after").querySelector(".eyebrow").textContent = "Study complete";
  $("challenge").hidden = false;
  screen("after");
}
$("leave").onclick = () => {
  $("challenge").hidden = true;
  $("outcome").textContent = "You’re all done. You can close this page.";
  screen("after");
};
$("bonusStart").onclick = () => {
  if (bonus || $("challenge").hidden) return;
  $("challenge").hidden = true;
  $("closing").pause();
  bonus = true;
  run.bonusId = uuid();
  prepareRound(true);
};
async function saveBonus() {
  $("bonusRetry").hidden = true;
  const submit = $("bonusSurvey").querySelector("[type=submit]");
  if (!config.formsEndpoint) {
    $("saveStatus").textContent = "Preview only. Nothing will be uploaded.";
    submit.disabled = false;
    return;
  }
  $("saveStatus").textContent = "Your survey is saved. Saving your bonus round…";
  // The existing form accepts puzzle stage assisted. Round and a fresh ID isolate bonus rows.
  const ok = await sendRecord({ id: run.bonusId, code: run.code, condition: run.condition, stage: "assisted", ...run.bonus });
  $("saveStatus").textContent = ok ? "Bonus saved." : "Your main survey is saved. Retry the bonus save or download your record.";
  submit.disabled = !ok;
  $("bonusRetry").hidden = ok;
}
$("bonusRetry").onclick = saveBonus;
const bonusForm = $("bonusSurvey");
$("skipBonusFeedback").onclick = () => {
  bonusForm.hidden = true;
  $("outcome").textContent += " Thank you for playing!";
};
bonusForm.onsubmit = async event => {
  event.preventDefault();
  const submit = bonusForm.querySelector("[type=submit]");
  if (submit.disabled || bonusForm.hidden) return;
  if (!run.bonusFeedback) run.bonusFeedback = readRatings(bonusForm);
  for (const el of bonusForm.elements) el.disabled = true;
  $("saveStatus").textContent = "Saving bonus answers…";
  const ok = !config.formsEndpoint || await sendRecord({
    id: run.bonusId, code: run.code, condition: run.condition, stage: "bonus_feedback", ratings: run.bonusFeedback
  });
  if (!ok) {
    submit.disabled = false;
    submit.textContent = "Retry answers";
    $("saveStatus").textContent = "Your moves are saved. Retry your answers or download your record.";
    return;
  }
  bonusForm.hidden = true;
  $("saveStatus").textContent = config.formsEndpoint ? "Bonus answers saved. Thank you!" : "Preview complete. Nothing was uploaded.";
  screen("after");
};
$("download").onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "hanoi-" + run.code + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

if (demo) {
  assign();
  prepareRound(true);
}
})();
