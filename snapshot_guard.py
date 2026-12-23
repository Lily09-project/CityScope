"""Prevent a code-only deploy from rolling back a newer public snapshot."""
from datetime import datetime
import hashlib
import json
import os
import re
from pathlib import Path


def validate(data):
    """Validate both the retained snapshot and its proposed replacement."""
    periods = data["housing"]["periods"]
    if len(periods) != 4 or not all(re.fullmatch(r"\d{3}S[1-4]", p) for p in periods):
        raise ValueError("Incomplete quarters")
    quarters = [int(p[:-2]) * 4 + int(p[-1]) for p in periods]
    if quarters != list(range(quarters[0], quarters[0] + 4)):
        raise ValueError("Nonconsecutive quarters")
    if len(data["areas"]) != 12 or set(data["areas"]) != set(data["housing"]["byArea"]):
        raise ValueError("Missing district")
    counts = {"areas": 12}
    for key in periods:
        counts[key] = data["housing"]["rows"][key]
    for key in ("parks", "metro", "bike", "food"):
        raw, rejected, kept = data["stats"][key]
        actual = (sum(row[2] for row in data["food"]) if key == "food"
                  else len(data["places"][key]))
        if (not all(type(n) is int and n >= 0 for n in (raw, rejected, kept))
                or kept < 100 or kept + rejected > raw or actual != kept):
            raise ValueError("Invalid layer: " + key)
        counts[key] = raw
    for key, count in counts.items():
        source = data["sources"][key]
        if (count <= 0 or source["rows"] != count
                or datetime.fromisoformat(source["fetched"]).tzinfo is None
                or not re.fullmatch("[a-f0-9]{64}", data["sha256"][key])):
            raise ValueError("Invalid source: " + key)
    digest = hashlib.sha256(json.dumps(data["sha256"], sort_keys=True).encode()).hexdigest()
    if digest[:16] != data["revision"]:
        raise ValueError("Revision mismatch")


def verify_archive(original, restored):
    if original.read_bytes() != restored.read_bytes():
        raise ValueError("Archive differs from the published snapshot")
    data = json.loads(restored.read_bytes())
    validate(data)
    print("Verified archive", data["revision"], hashlib.sha256(restored.read_bytes()).hexdigest())


def choose(old, new, event):
    validate(old)
    validate(new)
    if (old["schema"], old["model"]) != (new["schema"], new["model"]):
        raise ValueError("Snapshot migration needs review")
    def times(data):
        periods = data["housing"]["periods"]
        if len(periods) != 4:
            raise ValueError("Incomplete quarters")
        sources = data["sources"]
        return [datetime.fromisoformat(sources[k]["fetched"]) for k in
                ["areas", "parks", "food", "bike", "metro", *periods]]
    older = any(a > b for a, b in zip(times(old), times(new)))
    for key in old["sources"].keys() & new["sources"].keys():
        older |= (datetime.fromisoformat(old["sources"][key]["fetched"]) >
                  datetime.fromisoformat(new["sources"][key]["fetched"]))
    def latest(data):
        return tuple(map(int, data["housing"]["periods"][-1].split("S")))
    if older or latest(old) > latest(new):
        if event == "push":
            return old
        raise ValueError("A source regressed. Keep current deployment.")
    for key, row in old["stats"].items():
        if not .8 <= new["stats"][key][2] / row[2] <= 1.5:
            raise ValueError("Unexpected coverage: " + key)
    return new


if __name__ == "__main__":
    path = Path("public/taipei.json")
    old = json.loads(Path(".local/prior.json").read_text(encoding="utf8"))
    new = json.loads(path.read_text(encoding="utf8"))
    selected = choose(old, new, os.environ["GITHUB_EVENT_NAME"])
    if selected is old:
        path.write_bytes(Path(".local/prior.json").read_bytes())
    print("Snapshot", old["revision"], "->", selected["revision"])
    if selected.get("retained"):
        print("::warning::Retained sources:", selected["retained"])
