"""Convert a linked Form sheet CSV into one row per study run. No network access."""
import csv
import json
import sys
from collections import defaultdict
from statistics import mean, median

def summarize(rows):
    sessions = defaultdict(dict)
    for row in rows:
        if not row["Record ID"]:
            continue
        session, stage = row["Record ID"].rsplit(":", 1)
        if stage != row["Study stage"] or stage in sessions[session]:
            raise ValueError(f"Check duplicate or inconsistent stage in {session}")
        sessions[session][stage] = row
    # The deployed Form accepts only the original five stages. Optional tasks
    # use a distinct run ID, so join them by explicit parent, never by code.
    bonuses = {}
    for session, stages in list(sessions.items()):
        events = json.loads(stages.get("assisted", {}).get("Task event timeline (JSON)") or "[]")
        tag = next((e for e in events if e["type"] == "assignment" and e.get("round") == "bonus"), None)
        if tag:
            parent = tag["parentId"]
            if parent in bonuses or len(stages) != 1:
                raise ValueError(f"Ambiguous optional challenge for {parent}")
            bonuses[parent] = sessions.pop(session)["assisted"]
            sessions.setdefault(parent, {})
    for session, stages in sessions.items():
        def events(stage):
            return json.loads(stages.get(stage, {}).get("Task event timeline (JSON)") or "[]")
        solo, task = events("solo"), events("assisted")
        assignment = next((e for e in task+solo if e["type"]=="assignment"), {})
        checks = next((e for e in task if e["type"]=="perception"), {})
        result = {"session": session, "complete": len(stages)==5}
        for key in ("version","protocol","voice","style","initiative"):
            result[key] = assignment.get(key)
        # Early exits can leave only questionnaire rows. Prefer task logs when available.
        for name, column in (("voice","Voice"), ("style","Help style"), ("initiative","Initiative")):
            values = {(row.get(column) or "").strip().lower() for row in stages.values()}
            values -= {"", "friendly", "direct"}
            if name == "initiative" and "passive" in values:
                values.discard("passive")
                values.add("on_request")
            if result[name]:
                values.add(result[name])
            if len(values) > 1:
                raise ValueError(f"Conflicting {name} in {session}")
            result[name] = next(iter(values), None)
        result["assistance_mode"] = {"active": "Active", "on_request": "Passive"}.get(result["initiative"])
        for key in ("perceived","natural","direction","initiative"):
            result["check_"+key] = checks.get(key)
        for stage in ("before","between","after"):
            result["stress_"+stage] = stages.get(stage, {}).get("Current stress")
        for name, timeline in (("solo",solo), ("assisted",task)):
            row = stages.get(name, {})
            result[name+"_outcome"] = row.get("Puzzle outcome")
            result[name+"_ms"] = row.get("Puzzle duration (ms)")
            for kind in ("move","illegal_move"):
                result[name+"_"+kind] = sum(e["type"]==kind for e in timeline) if row else None
        bonus = bonuses.get(session, {})
        result["bonus_outcome"] = bonus.get("Puzzle outcome")
        result["bonus_ms"] = bonus.get("Puzzle duration (ms)")
        result["progress_moves"] = sum(e.get("progress") is True for e in task) if assignment.get("version")==4 and task else None
        for source in ("automatic", "offer", "button", "typed"):
            observed = [e for e in task if e["type"]=="hint_outcome" and e.get("input")==source]
            available = task and assignment.get("version")==4
            result[source+"_shown"] = sum(e["type"]=="hint_shown" and e.get("input")==source for e in task) if available else None
            result[source+"_scorable"] = len(observed) if available else None
            result[source+"_followed"] = sum(e["followed"] for e in observed) if available else None
            result[source+"_median_next_move_ms"] = median(e["elapsedMs"] for e in observed) if observed else None
        for kind in ("automatic_hint","offer_expired","hint_unresolved","audio_started","audio_failed","help_offered","offer_accepted","offer_dismissed","offer_passed","help_requested","hint_shown","hint_superseded","hint_outcome"):
            result[kind] = sum(e["type"]==kind for e in task) if task else None
        result["first_request_ms"] = next((e["ms"] for e in task if e["type"]=="help_requested"),None)
        outcomes = [e["followed"] for e in task if e["type"]=="hint_outcome"]
        result["followed_fraction"] = mean(outcomes) if outcomes else None
        rapport = ["Felt understood","Felt comfortable","Worked well together","Felt connected"]
        for key in rapport + ["Would use again","Perceived warmth","Perceived competence"]:
            value = stages.get("after",{}).get(key)
            result[key] = int(value) if value else None
        result["rapport"] = mean(result[k] for k in rapport) if all(result[k] for k in rapport) else None
        yield result

if __name__ == "__main__":
    csv.field_size_limit(1000000)
    with open(sys.argv[1], encoding="utf-8-sig", newline="") as f:
        rows = list(summarize(csv.DictReader(f)))
    if not rows:
        sys.exit("No sessions in this file.")
    with open(sys.argv[2], "x", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
