// Run with node integrations/assignment.test.cjs. No Google account or data needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const api = {};
vm.runInNewContext(fs.readFileSync(__dirname + "/Code.gs", "utf8"), api);
for (const voice of ["lily", "atlas"]) {
  for (const initiative of ["active", "on_request"]) {
    const assignment = {voice, style: "collaborative", initiative};
    const events = [{type: "assignment", ...assignment}, {type: "perception", initiative: 6}];
    for (const data of [{assignment}, {assignment, events}, {events}]) {
      const row = api.assignmentAnswers_(data);
      assert.equal(row.voice, voice === "atlas" ? "Atlas" : "Lily");
      assert.equal(row.initiative, initiative === "active" ? "Active" : "Passive");
      assert.equal(row.condition, "Collaborative");
    }
    assert.throws(() => api.assignmentAnswers_({events, assignment: {...assignment, style: "directive"}}));
  }
}
assert.equal(api.assignmentAnswers_({condition: "friendly"}).condition, "friendly");
assert.throws(() => api.assignmentAnswers_({assignment: {voice: "unknown"}}));
console.log("All four assignments, legacy events and validation passed.");
