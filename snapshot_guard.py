"""Prevent a code-only deploy from rolling back a newer public snapshot."""
from datetime import datetime
import json
import os
from pathlib import Path


def choose(old, new, event):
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
