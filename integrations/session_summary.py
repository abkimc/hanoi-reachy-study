"""Convert a linked Form sheet CSV into one row per study run. No network access."""
import base64
import gzip
import csv
import json
import sys
from datetime import datetime
from collections import defaultdict
from statistics import mean, median

def read_events(row):
    raw = row.get("Task event timeline (JSON)") or "[]"
    if raw.startswith("gzip:"):
        raw = gzip.decompress(base64.b64decode(raw[5:])).decode("utf-8")
    return json.loads(raw)


def hints(rows):
    """One row per displayed clue. Preserve unresolved observations as missing."""
    for row in rows:
        if row.get("Study stage") != "assisted" or not row.get("Record ID"):
            continue
        events = read_events(row)
        tag = next((e for e in events if e["type"] == "assignment"), {})
        start = next((e for e in events if e["type"] == "task_started"), {})
        session = row["Record ID"].rsplit(":", 1)[0]
        for hint in events:
            if hint["type"] != "hint_shown":
                continue
            request = hint.get("request")
            related = [e for e in events if request is not None and e.get("request") == request]
            result = next((e for e in related if e["type"] in
                           ("hint_outcome", "hint_superseded", "hint_unresolved")), {})
            trigger = next((e for e in related if e["type"] in
                            ("help_requested", "offer_accepted", "automatic_hint")), {})
            audio = [e for e in related if e.get("line") == hint.get("line")]
            yield {
                "session": tag.get("parentId", session), "run": session,
                "round": tag.get("round", "assisted"), "start_utc": start.get("startedUtc"),
                "voice": tag.get("voice"), "style": tag.get("style"), "initiative": tag.get("initiative"),
                "request": request, "source": hint.get("input"), "trigger_ms": trigger.get("ms"),
                "since_progress_ms": trigger.get("waitMs"), "shown_ms": hint.get("ms"),
                "disk": hint.get("disk"), "from": hint.get("from"), "to": hint.get("to"),
                "sound_enabled": hint.get("soundEnabled"),
                "audio_start_ms": next((e["ms"] for e in audio if e["type"] == "audio_started"), None),
                "audio_result": next((e["type"] for e in reversed(audio) if e["type"].startswith("audio_")), None),
                "resolution": result.get("type"), "followed": result.get("followed"),
                "next_move_ms": result.get("ms") if result.get("type") == "hint_outcome" else None,
                "reaction_ms": result.get("elapsedMs")
            }


def recruitment_wave(stages):
    # Sheet-local Israel time, grouped by the opening response, including overnight sessions.
    def timestamp(row):
        raw = next(iter(row.values()), "")
        for fmt in ("%d/%m/%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S", "%d/%m/%Y %H:%M", "%Y-%m-%d %H:%M",
                    "%d/%m/%Y %I:%M:%S %p", "%m/%d/%Y %I:%M:%S %p"):
            try:
                return datetime.strptime(raw, fmt)
            except (ValueError, TypeError):
                pass
    stamp = timestamp(stages.get("before", {})) or min(filter(None, map(timestamp, stages.values())), default=None)
    if not stamp:
        return None
    return 2 if stamp > datetime(2026, 12, 24, 21, 1, 56) else 1


def summarize(rows):
    sessions = defaultdict(dict)
    for row in rows:
        if not row["Record ID"]:
            continue
        session, stage = row["Record ID"].rsplit(":", 1)
        if stage != row["Study stage"] or stage in sessions[session]:
            raise ValueError(f"Check duplicate or inconsistent stage in {session}")
        sessions[session][stage] = row
    # Bonus play and its optional questionnaire share a separate UUID.
    bonuses = {}
    for session, stages in list(sessions.items()):
        events = read_events(stages.get("assisted", {}))
        tag = next((e for e in events if e["type"] == "assignment" and e.get("round") == "bonus"), None)
        if tag:
            parent = tag["parentId"]
            if parent in bonuses or set(stages) - {"assisted","bonus_feedback"}:
                raise ValueError(f"Ambiguous optional challenge for {parent}")
            bonuses[parent] = sessions.pop(session)
            sessions.setdefault(parent, {})
        elif "bonus_feedback" in stages:
            raise ValueError(f"Missing bonus play for {session}")
    for session, stages in sessions.items():
        def events(stage):
            return read_events(stages.get(stage, {}))
        solo, task = events("solo"), events("assisted")
        assignment = next((e for e in task+solo if e["type"]=="assignment"), {})
        checks = next((e for e in task if e["type"]=="perception"), {})
        result = {"session": session, "complete": len(stages)==5, "recruitment_wave": recruitment_wave(stages)}
        before = stages.get("before", {})
        age = (before.get("Age (years)") or "").strip()
        result["age_years"] = int(age) if age else None
        result["sex"] = before.get("Sex") or None
        for key in ("version","protocol","voice","style","initiative"):
            result[key] = assignment.get(key)
        result["version"] = result["version"] or next((int(row["Study version"]) for row in stages.values() if row.get("Study version")), None)
        result["assisted_disks"] = stages.get("assisted", {}).get("Disk count")
        result["help_interaction"] = stages.get("assisted", {}).get("Help interaction") or stages.get("after", {}).get("Help interaction")
        result["encouragements"] = stages.get("assisted", {}).get("Encouragements")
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
        for key, label in (("perceived", "Perceived voice"), ("natural", "Voice naturalness"),
                           ("direction", "Perceived help style"), ("initiative", "Perceived initiative")):
            value = (stages.get("after", {}).get(label) or stages.get("assisted", {}).get(label)
                     or checks.get(key) or None)
            result["check_"+key] = int(value) if value and key != "perceived" else value
        for stage in ("before","between","after"):
            result["stress_"+stage] = stages.get(stage, {}).get("Current stress")
        for name, timeline in (("solo",solo), ("assisted",task)):
            row = stages.get(name, {})
            result[name+"_outcome"] = row.get("Puzzle outcome")
            result[name+"_ms"] = row.get("Puzzle duration (ms)")
            start = next((e for e in timeline if e["type"] == "task_started"), {})
            end = next((e for e in timeline if e["type"] == "task_ended"), {})
            result[name+"_start_utc"] = start.get("startedUtc")
            result[name+"_end_utc"] = end.get("endedUtc")
            result[name+"_sound_on"] = start.get("soundEnabled")
            result[name+"_orientation_ms"] = start.get("orientationMs")
            for kind in ("move","illegal_move","audio_started","audio_ended","audio_interrupted",
                         "audio_muted","audio_failed","sound_setting","rules_replayed"):
                result[name+"_"+kind] = sum(e["type"]==kind for e in timeline) if row else None
        extra = bonuses.get(session, {})
        bonus = extra.get("assisted", {})
        feedback = extra.get("bonus_feedback", {})
        result["bonus_disks"] = bonus.get("Disk count")
        for name, col in (("useful","Bonus help availability"), ("reuse","Bonus choose Reachy again")):
            result["bonus_"+name] = int(feedback[col]) if feedback.get(col) else None
        for name, col in (("moves","Legal moves"), ("errors","Illegal moves"), ("requests","Independent requests"),
                          ("accepted","Offers accepted"), ("auto","Automatic hints"), ("shown","Hints shown"),
                          ("scorable","Scorable hints"), ("followed","Hints followed")):
            result["bonus_"+name] = int(bonus[col]) if bonus.get(col) else None
        result["bonus_followed_fraction"] = (result["bonus_followed"]/result["bonus_scorable"]
                                             if result["bonus_scorable"] and result["bonus_followed"] is not None else None)
        result["bonus_outcome"] = bonus.get("Puzzle outcome")
        result["bonus_ms"] = bonus.get("Puzzle duration (ms)")
        result["progress_moves"] = sum(e.get("progress") is True for e in task) if assignment.get("version") in (4,5) and task else None
        for source in ("automatic", "offer", "button", "typed"):
            observed = [e for e in task if e["type"]=="hint_outcome" and e.get("input")==source]
            available = task and assignment.get("version") in (4,5)
            result[source+"_shown"] = sum(e["type"]=="hint_shown" and e.get("input")==source for e in task) if available else None
            result[source+"_scorable"] = len(observed) if available else None
            result[source+"_followed"] = sum(e["followed"] for e in observed) if available else None
            result[source+"_followed_fraction"] = mean(e["followed"] for e in observed) if observed else None
            result[source+"_median_next_move_ms"] = median(e["elapsedMs"] for e in observed) if observed else None
        for kind in ("automatic_hint","offer_expired","hint_unresolved","audio_started","audio_failed","help_offered","offer_accepted","offer_dismissed","offer_passed","help_requested","hint_shown","hint_superseded","hint_outcome"):
            result[kind] = sum(e["type"]==kind for e in task) if task else None
        result["first_request_ms"] = next((e["ms"] for e in task if e["type"]=="help_requested"),None)
        result["offer_acceptance_fraction"] = (result["offer_accepted"] / result["help_offered"]
                                               if result["help_offered"] else None)
        result["offer_times_ms"] = "|".join(str(e["ms"]) for e in task if e["type"] == "help_offered")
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
        inputs = list(csv.DictReader(f))
        rows = list(summarize(inputs))
    if not rows:
        sys.exit("No sessions in this file.")
    with open(sys.argv[2], "x", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    if len(sys.argv) > 3:
        detail = list(hints(inputs))
        if detail:
            with open(sys.argv[3], "x", encoding="utf-8-sig", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=list(detail[0]))
                writer.writeheader()
                writer.writerows(detail)
        else:
            print("No hints shown. No hint file created.")
