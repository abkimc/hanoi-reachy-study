const METRICS = {
  bonusUseful: "Bonus help availability", bonusReuse: "Bonus choose Reachy again", bonusParent: "Bonus parent ID",
  studyVersion: "Study version", exposure: "Help interaction", cheers: "Encouragements",
  age: "Age (years)", sex: "Sex",
  roundName: "Round", played: "Audio starts", finished: "Audio completions", failed: "Audio failures",
  interrupted: "Audio interruptions", muted: "Muted prompts", sound: "Sound at start",
  started: "Start UTC", ended: "End UTC", offerTimes: "Offers (ms)",
  moves: "Legal moves", errors: "Illegal moves", progress: "Progress moves",
  requests: "Independent requests", first: "First request (ms)", offers: "Offers",
  accepted: "Offers accepted", declined: "Offers dismissed", passed: "Offers passed", expired: "Offers expired",
  shown: "Hints shown", automatic: "Automatic hints", scorable: "Scorable hints", followed: "Hints followed",
  clueLog: "Hints (ms | source | disk | move | result | delay ms)",
  perceived: "Perceived voice", natural: "Voice naturalness", direction: "Perceived help style",
  lead: "Perceived initiative", rapport: "Rapport mean"
};

const RAPPORT = ["understood","comfortable","coordinated","connected"];
function exposure_(data) {
  if (data.assignment?.version !== 5) return null;
  if (data.stage === "assisted") {
    const has = type => data.events.some(e => e.type === type);
    return has("hint_shown") ? "clue" : has("help_offered") || has("help_requested") ? "contact" : "none";
  }
  if (data.stage !== "after") return null;
  if (!["none","contact","clue"].includes(data.exposure)) throw new Error("Missing help interaction");
  return data.exposure;
}

function metrics_(data) {
  const a = {};
  const exposure = exposure_(data);
  if (Number.isInteger(data.assignment?.version)) a.studyVersion = data.assignment.version;
  if (exposure) a.exposure = exposure;
  // Collect once at consent. Older clients and skipped questions leave the cells blank.
  if (data.stage === "before" && data.demographics) {
    const {age, sex} = data.demographics;
    if (age != null && age !== "") {
      if (!Number.isInteger(age) || age < 1 || age > 125) throw new Error("Invalid age");
      a.age = age;
    }
    if (sex != null && sex !== "") {
      if (!["Female", "Male", "Intersex", "Prefer not to say"].includes(sex)) throw new Error("Invalid sex");
      a.sex = sex;
    }
  }
  const es = data.events || [];
  const count = type => es.filter(e => e.type === type).length;
  const check = data.checks || es.find(e => e.type === "perception");
  if (check) {
    if (["masculine","feminine","neither","uncertain","unheard"].includes(check.perceived)) a.perceived = check.perceived;
    for (const k of ["natural","direction","initiative"]) {
      if (exposure && ((k === "direction" && exposure !== "clue") || (k === "initiative" && exposure === "none") ||
          (k === "natural" && check.perceived === "unheard"))) continue;
      if (Number.isInteger(check[k]) && check[k] >= 1 && check[k] <= 7) a[k === "initiative" ? "lead" : k] = check[k];
    }
  }
  if (data.stage === "after" && (!exposure || exposure === "clue") && RAPPORT.every(k => Number.isInteger(data.ratings[k]))) {
    a.rapport = RAPPORT.reduce((n,k) => n + data.ratings[k], 0) / RAPPORT.length;
  }
  if (!es.length) return a;
  const round = es.find(e => e.type === "assignment")?.round;
  a.roundName = round === "bonus" ? "bonus" : data.stage;
  const parent = es.find(e=>e.type==="assignment")?.parentId;
  if (round==="bonus" && /^[a-f0-9-]{36}$/.test(parent||"")) a.bonusParent = parent;
  a.played = count("audio_started");
  a.finished = count("audio_ended");
  a.failed = count("audio_failed");
  a.interrupted = count("audio_interrupted");
  a.muted = count("audio_muted");
  const start = es.find(e => e.type === "task_started");
  const end = es.find(e => e.type === "task_ended");
  if (typeof start?.soundEnabled === "boolean") a.sound = start.soundEnabled ? "On" : "Off";
  if (Number.isFinite(Date.parse(start?.startedUtc))) a.started = new Date(start.startedUtc).toISOString();
  if (Number.isFinite(Date.parse(end?.endedUtc))) a.ended = new Date(end.endedUtc).toISOString();
  a.moves = count("move");
  a.errors = count("illegal_move");
  a.progress = es.filter(e => e.type === "move" && e.progress).length;
  if (data.stage !== "assisted") return a;
  if (exposure) a.cheers = count("encouragement");
  a.requests = count("help_requested");
  const first = es.find(e => e.type === "help_requested");
  if (first && Number.isInteger(first.ms)) a.first = first.ms;
  a.offers = count("help_offered");
  if (a.offers) a.offerTimes = es.filter(e => e.type === "help_offered").map(e => Number(e.ms)).join("; ");
  a.accepted = count("offer_accepted");
  a.declined = count("offer_dismissed");
  a.passed = count("offer_passed");
  a.expired = count("offer_expired");
  a.shown = count("hint_shown");
  a.automatic = count("automatic_hint");
  a.scorable = count("hint_outcome");
  a.followed = es.filter(e => e.type === "hint_outcome" && e.followed === true).length;
  const results = new Map(es.filter(e => ["hint_outcome","hint_superseded","hint_unresolved"].includes(e.type)).map(e => [e.request,e]));
  const hints = es.filter(e => e.type === "hint_shown").map(e => {
    const r = results.get(e.request);
    const source = ["automatic","button","typed","offer"].includes(e.input) ? e.input : "other";
    const result = r?.type === "hint_outcome" ? (r.followed ? "yes" : "no") : r?.type === "hint_superseded" ? "replaced" : "no move";
    return [Number(e.ms),source,Number(e.disk),Number(e.from) + ">" + Number(e.to),result,r && Number.isInteger(r.elapsedMs) ? r.elapsedMs : "-"].join(" | ");
  });
  if (hints.length) a.clueLog = hints.join("; ");
  return a;
}

function setupMeasurements() {
  setupAssignments();
  const form = FormApp.openById(PropertiesService.getScriptProperties().getProperty("FORM_ID"));
  const existing = form.getItems().map(item => item.getTitle());
  for (const title of Object.values(METRICS)) {
    if (!existing.includes(title)) form.addTextItem().setTitle(title);
  }
  const fields = Object.fromEntries(form.getItems().map(i => [i.getTitle(),i]));
  for (const name of Object.values(METRICS)) fields[name].asTextItem().createResponse("1");
  console.log("Validated " + Object.keys(METRICS).length + " measurements without submitting. Responses: " + form.getResponses().length);
}

const FIELDS = {
  key: "Record ID", code: "Participant code", condition: "Help style", stage: "Study stage",
  stress: "Current stress", understood: "Felt understood", comfortable: "Felt comfortable",
  coordinated: "Worked well together", connected: "Felt connected", reuse: "Would use again",
  warmth: "Perceived warmth", competence: "Perceived competence",
  pegs: "Peg count", disks: "Disk count", outcome: "Puzzle outcome", durationMs: "Puzzle duration (ms)", events: "Task event timeline (JSON)",
  voice: "Voice", initiative: "Initiative", ...METRICS
};

// Run once in the account that should own the study responses.
function createStudyForm() {
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty("FORM_ID")) throw new Error("This script already has a study form.");
  const form = FormApp.create("Hanoi with Reachy — study responses");
  form.setCollectEmail(false).setDescription("Pilot study records from the Hanoi with Reachy website.");
  for (const [key, title] of Object.entries(FIELDS)) {
    if (key === "events") form.addParagraphTextItem().setTitle(title);
    else form.addTextItem().setTitle(title);
  }
  properties.setProperty("FORM_ID", form.getId());
  console.log(form.getEditUrl());
}

function doPost(e) {
  const allowed = PropertiesService.getScriptProperties().getProperty("SITE_ORIGIN");
  const { nonce, origin, payload } = e.parameter;
  if (!allowed || origin !== allowed || !/^[a-f0-9-]{36}$/.test(nonce || "")) {
    return HtmlService.createHtmlOutput("Invalid study submission.");
  }
  let ok = false, checked = false;
  try {
    if (!payload || payload.length > 500000) throw new Error("Invalid response size");
    const data = JSON.parse(payload);
    if (e.parameter.validateOnly === "1") {
      data.id = nonce;
      recordStudyResponse(data, true);
      checked = true;
    } else {
      recordStudyResponse(data);
      ok = true;
    }
  } catch (error) {
    console.warn(String(error));
  }
  const message = JSON.stringify({ nonce, ok, checked });
  return HtmlService.createHtmlOutput("<script>window.top.postMessage(" + message + "," + JSON.stringify(allowed) + ");</script>")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function recordStudyResponse(data, validateOnly = false) {
  if (!/^[a-f0-9-]{36}$/.test(data.id || "") || !/^[A-Za-z0-9_-]{1,32}$/.test(data.code || "")
      || !["before", "solo", "between", "assisted", "after", "bonus_feedback"].includes(data.stage) || !["friendly", "direct"].includes(data.condition)) {
    throw new Error("Invalid study record");
  }
  const isPuzzle = ["solo", "assisted"].includes(data.stage);
  const isAfter = data.stage === "after";
  const exposure = isAfter ? exposure_(data) : null;
  const isBonusFeedback = data.stage === "bonus_feedback";
  const ratings = isBonusFeedback ? ["bonusUseful", "bonusReuse"] : isPuzzle ? [] : ["stress"];
  if (isBonusFeedback && (data.events || data.checks || !data.assignment)) throw new Error("Invalid bonus feedback");
  if (isAfter) {
    ratings.push("reuse","warmth");
    if (!exposure || exposure === "clue") ratings.push(...RAPPORT,"competence");
    if (exposure) {
      const checks = data.checks || {};
      if (!["masculine","feminine","neither","uncertain","unheard"].includes(checks.perceived)) throw new Error("Invalid voice check");
      const required = [];
      if (checks.perceived !== "unheard") required.push("natural");
      if (exposure !== "none") required.push("initiative");
      if (exposure === "clue") required.push("direction");
      for (const k of required) {
        if (!Number.isInteger(checks[k]) || checks[k] < 1 || checks[k] > 7) throw new Error("Missing survey check");
      }
    }
  }
  for (const rating of ratings) {
    const value = data.ratings?.[rating];
    if (!Number.isInteger(value) || value < (rating === "stress" ? 0 : 1) || value > (rating === "stress" ? 10 : 7)) {
      throw new Error("Missing or invalid rating");
    }
  }
  if (isPuzzle && (!["solved", "stopped", "time_limit"].includes(data.outcome)
      || !Number.isInteger(data.pegs) || !Number.isInteger(data.disks)
      || !Number.isInteger(data.durationMs) || data.durationMs < 0 || !Array.isArray(data.events))) {
    throw new Error("Invalid puzzle outcome");
  }
  const key = data.id + ":" + data.stage;
  const properties = PropertiesService.getScriptProperties();
  const form = FormApp.openById(properties.getProperty("FORM_ID"));
  const items = Object.fromEntries(form.getItems().map(item => [item.getTitle(), item]));
  const answers = { key, code: data.code, ...assignmentAnswers_(data), stage: data.stage, ...metrics_(data) };
  if (isBonusFeedback) answers.roundName = "bonus";
  for (const field of ratings) answers[field] = data.ratings[field];
  if (isPuzzle) Object.assign(answers, { pegs: data.pegs, disks: data.disks, outcome: data.outcome, durationMs: data.durationMs, events: encodeTimeline_(data.events) });
  const response = form.createResponse();
  for (const [field, value] of Object.entries(answers)) {
    const item = items[FIELDS[field]];
    response.withItemResponse(field === "events"
      ? item.asParagraphTextItem().createResponse(value)
      : item.asTextItem().createResponse(String(value)));
  }

  // Serialize only a short reservation. Different participants can use Forms concurrently.
  const reservation = (validateOnly ? "check:" : "write:") + key;
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (Number(properties.getProperty(reservation)) > Date.now()) throw new Error("Save in progress. Retry shortly.");
    properties.setProperty(reservation, String(Date.now() + 420000));
  } finally {
    lock.releaseLock();
  }
  try {
    const keyItem = items[FIELDS.key];
    const duplicate = form.getResponses().some(saved => saved.getResponseForItem(keyItem)?.getResponse() === key);
    if (isBonusFeedback && !validateOnly && !duplicate) {
      const matches = saved => saved.getResponseForItem(keyItem)?.getResponse() === data.id + ":assisted" &&
        saved.getResponseForItem(items[FIELDS.roundName])?.getResponse() === "bonus" &&
        saved.getResponseForItem(items[FIELDS.code])?.getResponse() === data.code &&
        saved.getResponseForItem(items[FIELDS.disks])?.getResponse() === "6";
      if (!form.getResponses().some(matches)) throw new Error("Missing six-ring bonus");
    }
    if (!duplicate && !validateOnly) response.submit();
  } finally {
    properties.deleteProperty(reservation);
  }
}

// Run once on the existing linked form. Existing responses and item IDs stay intact.
function setupAssignments() {
  const form = FormApp.openById(
    PropertiesService.getScriptProperties().getProperty("FORM_ID")
  );

  let items = Object.fromEntries(
    form.getItems().map(item => [item.getTitle(), item])
  );

  // Validate existing form structure.
  for (const name of [
    FIELDS.key,
    FIELDS.code,
    FIELDS.condition,
    FIELDS.stage
  ]) {
    if (!items[name]) {
      throw new Error("Missing form field: " + name);
    }
  }

  // Add missing assignment fields.
  for (const name of [FIELDS.voice, FIELDS.initiative]) {
    if (!items[name]) {
      form.addTextItem().setTitle(name);
      console.log("Created field: " + name);
    } else {
      console.log("Field already exists: " + name);
    }
  }

  // Reload all items as generic Item objects.
  items = Object.fromEntries(
    form.getItems().map(item => [item.getTitle(), item])
  );

  // Validate field types.
  for (const name of [
    FIELDS.voice,
    FIELDS.condition,
    FIELDS.initiative
  ]) {
    if (items[name].getType() !== FormApp.ItemType.TEXT) {
      throw new Error("Expected text field: " + name);
    }
  }

  // Test all eight experimental conditions.
  let tested = 0;

  for (const voice of ["lily", "atlas"]) {
    for (const style of ["collaborative", "directive"]) {
      for (const initiative of ["active", "on_request"]) {

        const values = assignmentAnswers_({
          assignment: { voice, style, initiative }
        });

        for (const [key, value] of Object.entries(values)) {
          const answer = items[FIELDS[key]]
            .asTextItem()
            .createResponse(value);

          if (answer.getResponse() !== value) {
            throw new Error("Invalid field: " + key);
          }
        }

        console.log([
          values.voice,
          values.condition,
          values.initiative
        ].join(" / "));

        tested++;
      }
    }
  }

  console.log("SUCCESS: All " + tested + " conditions validated.");
  console.log("Existing responses preserved.");
  console.log("Form URL: " + form.getEditUrl());
}

function assignmentAnswers_(data) {
  const logged = Array.isArray(data.events) && data.events.find(e => e && e.type === "assignment");
  const a = data.assignment || logged;
  if (!a) return {condition: data.condition};
  if (!["lily", "atlas"].includes(a.voice) ||
      !["collaborative", "directive", "warm", "firm"].includes(a.style) ||
      !["active", "on_request", "passive"].includes(a.initiative)) {
    throw new Error("Unknown study assignment");
  }
  if (logged && data.assignment && ["voice", "style", "initiative"].some(k => logged[k] !== a[k])) {
    throw new Error("Conflicting study assignment");
  }
  return {
    voice: a.voice === "lily" ? "Lily" : "Atlas",
    condition: a.style[0].toUpperCase() + a.style.slice(1),
    initiative: a.initiative === "active" ? "Active" : "Passive"
  };
}

function encodeTimeline_(events) {
  const raw = JSON.stringify(events);
  if (raw.length < 44000) return raw;
  const compressed = "gzip:" + Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(raw)).getBytes());
  if (compressed.length >= 49000) throw new Error("Timeline exceeds cell limit");
  return compressed;
}
