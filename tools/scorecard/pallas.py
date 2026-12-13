"""P12S phase 2 (Pallas Athena, FFLogs encounter 92): the groups' pulls as progress, apart from phase 1 (Athena, 91),
which scorecard.py analyses. Only how far pulls got: no mistakes, damage or rotation figures.

    python tools/scorecard/pallas.py            the mechanics' start times over the cached pulls, against MECHANICS

Called "pallas" in the code and the data, since "p2" there is Paradeigma II. What it fetches is kept in
.cache/pallas_{code}.json, next to the report's phase 1 cache (report_{code}.json), which it never touches. A report
without phase 2 pulls has a file too (no fights), so it is asked for once.
"""
import collections, json, statistics as st, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fflogs

P1, P2, SAVAGE = 91, 92, 101
VERSION = 1          # bumped when what is fetched changes: caches holding another are fetched again
# The boss's timeline as far as our pulls have seen it: when each cast bar starts, in seconds from the pull, as medians
# over the cached pulls (run this file to measure them again). On 2026-12-13, 65 pulls: the timeline is the same in every
# pull to about 0.5 s, except one that ran 4 s late throughout.
# ability: the cast's ids on FFLogs, nth: which of its casts in the pull; name: the trainer's. shown: listed on the
# site (the raidwides at the start and at the end of Gaiaochos I are not steps of progress). Add a mechanic once a pull
# reaches it: the command lists the boss's casts after the last one here.
MECHANICS = [
    dict(name="Ultima", short="Ultima", start_s=6.9, ability=(34434,), nth=1, shown=False),
    dict(name="Palladian Grasp", short="Grasp", start_s=19.1, ability=(33562,), nth=1, shown=True),
    dict(name="Gaiaochos I", short="Gaiaochos I", start_s=33.7, ability=(33574,), nth=1, shown=True),
    dict(name="Ultima after Gaiaochos I", short="Ultima", start_s=89.3, ability=(34550,), nth=1, shown=False),
    dict(name="Classical Concepts I", short="Concepts I", start_s=101.5, ability=(33585,), nth=1, shown=True),
    dict(name="Ultima after Classical Concepts I", short="Ultima", start_s=138.7, ability=(34434,), nth=2, shown=True),
    dict(name="Caloric Theory I", short="Caloric I", start_s=165.1, ability=(33592, 33597), nth=1, shown=True),
]

META = '''query($c:String!){reportData{report(code:$c){title startTime region{slug}
    masterData{actors{id name type subType server} abilities{gameID name}}
    p1:fights(encounterID:%d){difficulty}
    p2:fights(encounterID:%d){id startTime endTime kill bossPercentage difficulty friendlyPlayers}}}}''' % (P1, P2)


def cache_file(code):
    return fflogs.CACHE / f"pallas_{code}.json"


def cached(code):
    """A report's phase 2 download, or None when it isn't there (or is an older version's)."""
    cf = cache_file(code)
    data = json.loads(cf.read_text(encoding="utf-8")) if cf.exists() else None
    return data if data and data.get("v") == VERSION else None


def fetch(code, refresh=False, cached_only=False):
    """A report's Savage phase 2 pulls, from the cache or FFLogs: {code, title, startTime (ms), region, p1_pulls (how many
    Savage phase 1 pulls the report has), fights, actors, servers, echo_pulls, casts {fight id: [[t, ability id]] (the
    boss's cast bars, by when they start)}, abilities}. None when cached_only and it isn't cached."""
    data = None if refresh else cached(code)
    if data: return data
    if cached_only:
        print(f"  {code}: phase 2 not in the cache, left out (--cached)", file=sys.stderr); return None
    r = fflogs.gql(META, {"c": code})["reportData"]["report"]
    savage = lambda fs: [f for f in fs or [] if f.get("difficulty") == SAVAGE]
    fights, actors = savage(r["p2"]), r["masterData"]["actors"] or []
    data = dict(v=VERSION, code=code, title=r["title"], startTime=r["startTime"], region=(r.get("region") or {}).get("slug"),
                p1_pulls=len(savage(r["p1"])), fights=fights, actors=[], servers={}, echo_pulls=[], casts={}, abilities={})
    if fights:
        print(f"  {code}: {len(fights)} phase 2 pulls, fetching the boss's casts", file=sys.stderr)
        import scorecard
        scorecard.fetch_echo(data)   # sets echo_pulls
        boss = {a["id"] for a in actors if a["type"] == "NPC" and a["subType"] == "Boss"}
        names = {a["gameID"]: a["name"] for a in r["masterData"]["abilities"]}
        bars = collections.defaultdict(set)
        for e in fflogs.events(code, fights, "Casts", "Enemies"):
            if e["type"] == "begincast" and e.get("sourceID") in boss: bars[e["fight"]].add((e["timestamp"], e["abilityGameID"]))
        for f in fights: data["casts"][str(f["id"])] = [[round((t - f["startTime"]) / 1000, 2), a] for t, a in sorted(bars[f["id"]])]
        data["abilities"] = {str(a): names.get(a, str(a)) for c in data["casts"].values() for _, a in c}
        players = [a for a in actors if a["type"] == "Player"]
        data["actors"] = [dict(id=a["id"], name=a["name"], subType=a["subType"]) for a in players]
        data["servers"] = {a["name"]: a["server"] for a in players if a.get("server")}
    fflogs.CACHE.mkdir(exist_ok=True)
    cache_file(code).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data


def entry(data):
    """The report's phase 2 part for the site (a report's `pallas`), or None without phase 2 pulls. Its pulls are numbered
    on their own (1 = the first phase 2 pull), and have no players: these figures are the group's."""
    if not data or not data["fights"]: return None
    secs = lambda f: (f["endTime"] - f["startTime"]) / 1000
    fs, echo = data["fights"], set(data["echo_pulls"])
    return dict(pulls_total=len(fs), kills=sum(bool(f["kill"]) for f in fs), best=min(f["bossPercentage"] for f in fs), longest=max(map(secs, fs)),
                echo=len(echo) or None,
                pulls=[dict(n=n, id=f["id"], at=data["startTime"] + f["startTime"], dur=round(secs(f), 1), boss=f["bossPercentage"],
                            kill=bool(f["kill"]), echo=f["id"] in echo) for n, f in enumerate(fs, 1)])


def site_table():
    """The mechanics the site lists, for its charts."""
    return [{k: m[k] for k in ("name", "short", "start_s")} for m in MECHANICS if m["shown"]]


def measure(datas):
    """Per entry of MECHANICS, when its cast bar started in each pull that got there: [[seconds]]."""
    out = [[] for _ in MECHANICS]
    for d in datas:
        for casts in d["casts"].values():
            for k, m in enumerate(MECHANICS):
                ts = [t for t, a in casts if a == m["ability"][0]]
                if len(ts) >= m["nth"]: out[k].append(ts[m["nth"] - 1])
    return out


def main():
    datas = [d for f in sorted(fflogs.CACHE.glob("pallas_*.json")) if (d := cached(f.stem[len("pallas_"):])) and d["fights"]]
    if not datas: raise SystemExit("no phase 2 pulls in the cache: run build_site.py first")
    print(f"{sum(len(d['fights']) for d in datas)} phase 2 pulls in {len(datas)} reports. Start of each cast bar, seconds from the pull:")
    print(f"  {'mechanic':36}{'listed':>8}{'median':>8}{'pulls':>7}{'range':>16}")
    for m, ts in zip(MECHANICS, measure(datas)):
        if not ts: print(f"  {m['name']:36}{m['start_s']:8.1f}{'-':>8}"); continue
        off = "   <- update MECHANICS" if abs(st.median(ts) - m["start_s"]) >= 0.1 else ""
        print(f"  {m['name']:36}{m['start_s']:8.1f}{st.median(ts):8.2f}{len(ts):7}{min(ts):9.2f}-{max(ts):.2f}{off}")
    later = collections.defaultdict(list)   # what the boss casts after the last mechanic listed
    for d in datas:
        for casts in d["casts"].values():
            for t, a in casts:
                if t > MECHANICS[-1]["start_s"] + 2: later[(a, d["abilities"][str(a)])].append(t)
    if later: print("After the last of them, not in MECHANICS:")
    for (a, name), ts in sorted(later.items(), key=lambda x: min(x[1])): print(f"  {name} ({a}): from {min(ts):.1f} s, {len(ts)} casts")


if __name__ == "__main__":
    main()
