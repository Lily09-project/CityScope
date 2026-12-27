"""Turn Taoyuan Metro timetables into single trains, compactly stored in src/tymcSchedule.ts.

Input: Station, StationTimeTable and S2STravelTime for TYMC, saved as JSON from the API page of
the transport ministry's TDX platform into .local/tymc. Raise $top on that page, which otherwise
returns 30 rows. Every gap is listed and nothing is written while one remains. See docs/TRANSIT.md.
"""
from collections import defaultdict
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".local" / "tymc"
TARGET = ROOT / "src" / "tymcSchedule.ts"
# The trial replays a Monday and a Sunday, as the Taipei lines do.
DAYS = ["Monday", "Sunday"]
CITIES = {"臺北市": "a", "新北市": "f", "桃園市": "h"}
DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz"
# A train may differ this much from the stated running time. Trains of one kind are 15 minutes apart.
SLACK = 6


def minutes(text):
    """Trains after midnight belong to the service day before."""
    hour, minute = map(int, text.split(":"))
    if not (0 <= hour < 24 and 0 <= minute < 60):
        raise ValueError(f"時刻無法辨識：{text}")
    return (hour + 24 if hour < 4 else hour) * 60 + minute


def base36(n):
    text = ""
    while True:
        n, digit = divmod(n, 36)
        text = DIGITS[digit] + text
        if not n:
            return text


def follow(feeds):
    """Join the station tables into trains. A train missing from the next table ends there."""
    problems = []
    order = {s["StationID"]: i for i, s in enumerate(feeds["Station"])}
    run = {}
    for row in feeds["S2STravelTime"]:
        for leg in row["TravelTimes"]:
            run[row["TrainType"], leg["FromStationID"], leg["ToStationID"]] = leg["RunTime"]
    groups = defaultdict(lambda: defaultdict(list))
    seen = 0
    for table in feeds["StationTimeTable"]:
        days = [i for i, day in enumerate(DAYS) if table["ServiceDay"][day]]
        for t in table["Timetables"]:
            times = minutes(t["ArrivalTime"]), minutes(t["DepartureTime"])
            if not 0 <= times[1] - times[0] <= SLACK:
                problems.append(f"{table['StationID']} {t['ArrivalTime']} 的停靠時間不合理")
            for day in days:
                key = t["TrainType"], t["StoppingPatternID"], table["Direction"], table["DestinationStaionID"], day
                groups[key][table["StationID"]].append(times)
                seen += 1
    trains = []
    for (kind, _, direction, to, day), tables in sorted(groups.items()):
        active = []
        for station in sorted(tables, key=lambda s: order[s], reverse=direction == 1):
            waiting = sorted(tables[station], key=lambda t: t[1])
            still = []
            for train in active:
                before, _, left = train["stops"][-1]
                seconds = run.get((kind, before, station))
                if not seconds:
                    problems.append(f"{before} 到 {station} 沒有行駛時間")
                    continue
                due = left + seconds / 60
                best = min((t for t in waiting if t[0] >= left), key=lambda t: abs(t[0] - due), default=None)
                if best and abs(best[0] - due) <= SLACK:
                    waiting.remove(best)
                    train["stops"].append((station, *best))
                    still.append(train)
                else:
                    # It may have skipped stops. Later stops are not guessed.
                    train["last"] = None
            for t in waiting:
                still.append({"kind": kind, "to": to, "day": day, "stops": [(station, *t)]})
                trains.append(still[-1])
            active = still
        for train in active:
            train["last"] = run.get((kind, train["stops"][-1][0], to))
            if not train["last"]:
                problems.append(f"{train['stops'][-1][0]} 到 {to} 沒有行駛時間")
    if sum(len(t["stops"]) for t in trains) != seen:
        problems.append("有時刻沒有對應到列車")
    for day, name in enumerate(DAYS):
        served = {s[0] for t in trains if t["day"] == day for s in t["stops"]}
        problems += [f"{name} 沒有 {s} 的班次" for s in order if s not in served]
    return trains, problems


def pack(trains):
    """Trains with the same stops and running times share a row: path, minutes, departures per day."""
    rows = defaultdict(lambda: ([], []))
    for t in trains:
        steps, before = "", None
        for _, arrive, leave in t["stops"]:
            if before is not None:
                steps += DIGITS[arrive - before]
            steps += DIGITS[leave - arrive]
            before = leave
        path = t["kind"], t["to"], t["last"], " ".join(s[0] for s in t["stops"])
        rows[path, steps][t["day"]].append(t["stops"][0][1])
    paths = sorted({k[0] for k in rows}, key=str)

    def short(times):
        gaps, before = [], 0
        for time in sorted(times):
            gap = base36(time - before)
            before = time
            if gaps and gaps[-1][0] == gap:
                gaps[-1][1] += 1
            else:
                gaps.append([gap, 1])
        return ".".join(g if n == 1 else f"{g}*{n}" for g, n in gaps)

    return [list(p) for p in paths], [
        [paths.index(path), steps, short(days[0]), short(days[1])]
        for (path, steps), days in sorted(rows.items(), key=str)
    ]


def build(feeds):
    trains, problems = follow(feeds)
    stations = []
    for s in feeds["Station"]:
        city = CITIES.get(s["LocationCity"])
        if not city:
            problems.append(f"{s['StationID']} 的縣市不明")
        stations.append([s["StationID"], s["StationName"]["Zh_tw"], city])
    paths, rows = pack(trains)
    updated = max(t["SrcUpdateTime"] for t in feeds["StationTimeTable"])
    return {"updated": updated, "stations": stations, "paths": paths, "trains": rows}, problems, len(trains)


def write(data, target=TARGET):
    target.write_text(
        "// Generated by scripts/tymc_build.py. Source: 交通部運輸資料流通服務平臺, Taoyuan Metro. See docs/TRANSIT.md.\n"
        "export const tymc: {updated:string;stations:[string,string,\"a\"|\"f\"|\"h\"][];"
        "paths:[number,string,number|null,string][];trains:[number,string,string,string][]} = "
        + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf8",
    )


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8")
    names = ["Station", "StationTimeTable", "S2STravelTime"]
    data, problems, count = build({n: json.loads((SOURCE / (n + ".json")).read_text(encoding="utf-8-sig")) for n in names})
    if problems:
        raise SystemExit("資料不完整，沒有更新：\n" + "\n".join(dict.fromkeys(problems)))
    write(data)
    print(len(data["stations"]), "站", count, "班", TARGET)
