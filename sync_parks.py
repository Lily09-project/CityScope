"""Build the public parks-only feed without reading housing or personal data."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import pipeline as p

REMOTE = "https://github.com/Lily09-project/CityScope.git"
BRANCH = "park-data"


def extract(raw, boundaries, now):
    rows = json.loads(raw)
    if not rows:
        raise ValueError("No park data")
    area = p.unary_union(list(p.city_shapes(boundaries).values())).buffer(25)
    places, stats, _ = p.layers(
        {"parks": (rows, "pm_name", "pm_Longitude", "pm_Latitude")}, area
    )
    return dict(schema=1, model="1.0", places=places, stats=stats,
                sources={"parks": dict(url=p.URLS["parks"], rows=len(rows),
                                       fetched=now.isoformat(timespec="seconds"))},
                sha256={"parks": hashlib.sha256(raw).hexdigest()})


def publish(feed):
    # Use an isolated index. No changes from the user's working tree can be staged.
    with TemporaryDirectory() as work:
        def git(*args):
            return subprocess.run(["git", *args], cwd=work, check=True,
                                  capture_output=True, text=True).stdout.strip()
        git("init", "-b", BRANCH)
        if git("ls-remote", "--heads", REMOTE, "refs/heads/"+BRANCH):
            git("fetch", "--depth=1", REMOTE, BRANCH)
            git("checkout", "--detach", "FETCH_HEAD")
            prior = json.loads(Path(work,"parks.json").read_text(encoding="utf8"))
            if p.park_time(prior) >= p.park_time(feed):
                raise ValueError("Refusing to replace newer park data")
        Path(work,"parks.json").write_text(json.dumps(feed, ensure_ascii=False,
            allow_nan=False, separators=(",",":"))+"\n", encoding="utf8")
        git("add", "--", "parks.json")
        git("-c", "user.name=Lily09-project", "-c",
            "user.email=97659427+Lily09-project@users.noreply.github.com",
            "commit", "-m", "Refresh official Taipei park layer")
        git("push", REMOTE, "HEAD:refs/heads/"+BRANCH)
        print("Published park-data",git("rev-parse","HEAD"))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    p.LOCAL.mkdir(parents=True, exist_ok=True)
    boundary = p.download("areas",p.URLS["areas"],False)
    raw = p.fetch("parks",p.URLS["parks"],False)
    if raw is None:
        raise RuntimeError("Park API unavailable, nothing published")
    now = p.datetime.now(p.TAIPEI)
    feed = extract(raw, boundary, now)
    baseline = json.loads(Path("public/taipei.json").read_text(encoding="utf8"))
    if p.newest_layer(baseline, feed, now) is not feed:
        raise ValueError("Layer failed freshness or coverage check")
    print(feed["sources"], feed["sha256"])
    if args.publish:
        publish(feed)


if __name__ == "__main__":
    main()
