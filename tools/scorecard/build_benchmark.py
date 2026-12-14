"""Rebuilds benchmark.json: what other groups' players do over 0:00-2:00 of P12S P1, per job.

    python tools/scorecard/build_benchmark.py [--since 2025-01-01] [--until today] [--out benchmark.json]
    python tools/scorecard/build_benchmark.py --pulls        (a job whose kit changed after its clears: KIT_CHANGES)

1. Scans every Anabaseios report in the date range (half-month slices, split further when a slice has more
   than the API's 25 pages) for Savage Athena kills that took 5:30-7:50, the speed of a level 90 clear.
2. Keeps the kills played at level 90 with capped gear, like ours: every player level 90, no ability that
   needs level 92 or higher, and the logging player's main stat 3,400-3,560. Level 100 runs and the many
   lower-gear runs are dropped, and so are our own groups' kills: our reports, and parties with four or more of
   our players whoever uploaded them (needs site/data.json).
3. Takes rDPS, nDPS and GCD uptime over 0:00-2:00 for each player still alive at 2:00, removes the damage
   gained from tinctures (Medicated: +10.57% damage for DPS and healers, +10.42% for tanks, over its window),
   and averages per distinct player, then per job, over every clear without The Echo. A kill uploaded more than once
   counts once (unique_kills). The rDPS over the whole kill
   (`whole`), tinctures left in, of the players who lived through it, is for the rotation pages' whole-P1 chart.

A full rebuild over two years reads several thousand report pages and can take an hour or more of API
budget; the script waits out the hourly rate limit on its own. Progress is cached in .cache/benchmark/.
"""
import argparse, calendar, collections, datetime, json, statistics as st, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acts, fflogs
from scorecard import DD, POT, ROLE, ROLES, P1, SAVAGE, AWAY_S, LAST_PHASE_S, WINDOW, WINDOWS, best_quarter

HERE = Path(__file__).resolve().parent
CACHE = fflogs.CACHE / "benchmark"
ZONE = 54                          # Anabaseios
MIN_S, MAX_S, PEER_S = 330, 470, 430
MAIN_STAT = (3400, 3560)
DT_START = datetime.date(2024, 6, 28)   # Dawntrail (7.0) early access: jobs before it played differently, so no earlier clear is used
DT_START_TS = 1719565200                # ... from 09:00 UTC that day (servers came back with 7.0); earlier reports are Endwalker
ENRAGE_S = 458                     # the slowest clears seen end at 7:38-7:39
# when each major mechanic's cast begins, seconds into the pull (the timeline is fixed)
CHECKPOINTS = [("Paradeigma II", 55.4), ("Superchain I", 112.4), ("Paradeigma III", 193.9), ("Palladion", 284.0),
               ("Superchain II (1st)", 349.0), ("Superchain II (2nd)", 399.1)]
# Most clears skip Paradeigma I's movement: two tanks invuln at 0:30-0:40 and the party stands still. Our groups move.
INVULN = {"Hallowed Ground", "Holmgang", "Living Dead", "Superbolide"}
ECHO, THIN = 1.20, 3          # The Echo: a flat +20% damage; a job with fewer clear players than THIN without it also gets
                               # its Echo clears, their damage divided by ECHO (marked echo_corrected)
# Jobs whose kit at level 90 changed after some of the clears: {job: (the patch day, the reason the pages show)}. A clear played up to
# that day can't be compared with the job as it is now, so its player on the job counts for none of the job's figures (they
# stay in the party's, and in the role's uptime, which the change does not touch). What our players are compared with
# while fewer than THIN are left: checks.py, source().
# Patch 7.4 (the site's dates are UTC days; the last Athena pull logged before its maintenance is of 15 December 2025, the
# first after it of 17 December) grants White Mages full Lilies and a Blood Lily in bloom at the start of a duty.
KIT_CHANGES = {"WhiteMage": ("2025-12-16", "Patch 7.4 (16 December 2025) gave White Mage a free Afflatus Misery at the pull, and fewer than three at our gear in other groups have cleared since")}
LEVEL92 = ["High Thunder", "High Thunder II", "Flare Star", "Solar Bahamut", "Sunflare", "Lux Solaris", "Necrotize", "Vice of Thorns",
           "Grand Impact", "Prefulgence", "Star Prism", "Rainbow Drip", "Ouroboros", "Leaping Opo", "Rising Raptor", "Pouncing Coeurl",
           "Fire's Reply", "Wind's Reply", "Elixir Burst", "Rise of the Dragon", "Lance Barrage", "Spiral Blow", "Starcross", "Kunai's Bane",
           "Deathfrog Medium", "Zesho Meppo", "Tenri Jindo", "Tendo Setsugekka", "Tendo Kaeshi Setsugekka", "Zanshin", "Gyofu", "Tendo Goken",
           "Perfectio", "Executioner's Gibbet", "Executioner's Gallows", "Sacrificium", "Resonant Arrow", "Radiant Encore", "Heartbreak Shot",
           "Excavator", "Full Metal Field", "Dance of the Dawn", "Last Dance", "Finishing Move", "Imperator", "Blade of Honor", "Primal Wrath",
           "Primal Ruination", "Damnation", "Disesteem", "Scarlet Delirium", "Comeuppance", "Torcleaver", "Impalement", "Reign of Beasts",
           "Noble Blood", "Lion Heart", "Fated Brand", "Glare IV", "Divine Caress", "Seraphism", "Concitation", "Accession", "Manifestation",
           "Baneful Impaction", "Oracle", "Sun Sign", "Helios Conjunction", "Philosophia", "Eukrasian Dyskrasia", "Psyche"]
# (Drakesbane, Supplication, Sepulchre and Blazing Shot were moved below level 90 in 7.0, so they prove nothing.)


def same_kit(job, day):
    """Whether a kill of that day was played with the job's kit as it is now (KIT_CHANGES)."""
    return job not in KIT_CHANGES or day > KIT_CHANGES[job][0]


def cached(name, fn):
    f = CACHE / f"{name}.json"
    if f.exists(): return json.loads(f.read_text())
    v = fn(); CACHE.mkdir(parents=True, exist_ok=True); f.write_text(json.dumps(v)); return v


class Archived(Exception):
    """FFLogs has archived the report(s): only subscribers can read them, through the user API."""


def gql_or_archived(q, v):
    try: return fflogs.gql(q, v)
    except RuntimeError as e:
        if "archived" in str(e).lower(): raise Archived(str(e))
        raise


def scan_slice(s, e):
    q = '''query($s:Float,$e:Float,$p:Int){reportData{reports(zoneID:%d,startTime:$s,endTime:$e,limit:50,page:$p){has_more_pages
           data{code startTime fights(encounterID:%d,killType:Kills){id startTime endTime difficulty}}}}}''' % (ZONE, P1)
    kills = []
    for page in range(1, 26):
        d = gql_or_archived(q, {"s": s, "e": e, "p": page})["reportData"]["reports"]
        kills += [dict(code=x["code"], fight=f["id"], start=f["startTime"], dur=(f["endTime"] - f["startTime"]) / 1000, ts=x["startTime"],
                       day=datetime.datetime.utcfromtimestamp(x["startTime"] / 1000).strftime("%Y-%m-%d"))
                  for x in d["data"] for f in (x["fights"] or []) if f.get("difficulty") == SAVAGE]
        if not d["has_more_pages"]: return kills
    mid = (s + e) // 2                         # more than 25 pages: split the slice and scan both halves
    return scan_slice(s, mid) + scan_slice(mid, e)


def scan(since, until):
    kills, d = [], since.replace(day=1)
    while d < until:
        for half in (1, 16):
            a = datetime.datetime(d.year, d.month, half)
            b = datetime.datetime(d.year, d.month, 16) if half == 1 else datetime.datetime(d.year + (d.month == 12), d.month % 12 + 1, 1)
            if b.date() <= since or a.date() > until: continue
            key = f"scan_{a:%Y%m%d}"
            done = b.date() < datetime.date.today() - datetime.timedelta(days=2)   # a slice is kept once it is over
            span = (calendar.timegm(a.timetuple()) * 1000, calendar.timegm(b.timetuple()) * 1000)
            if span[0] < DT_START_TS * 1000 < span[1]:   # the slice with the 7.0 release: list only from the release
                key, span = f"scan_{a:%Y%m%d}_dt", (DT_START_TS * 1000, span[1])
            try:
                got = cached(key, lambda: scan_slice(*span)) if done else scan_slice(*span)
            except Archived:   # the listing itself refuses archived reports; nothing in this slice can be read
                print(f"  {a:%Y-%m-%d}: archived, skipped", file=sys.stderr); continue
            kills += got
            print(f"  {a:%Y-%m-%d}: {len(got)} Savage kills", file=sys.stderr)
        d = datetime.date(d.year + (d.month == 12), d.month % 12 + 1, 1)
    after = lambda k: k["ts"] >= DT_START_TS * 1000 if "ts" in k else k["day"] > DT_START.isoformat()
    return [k for k in kills if MIN_S <= k["dur"] <= MAX_S and after(k)]


def eligible(k):
    def check():
        fx = "ability.name IN (" + ",".join('"' + n + '"' for n in LEVEL92) + ")"
        try:
            r = gql_or_archived('''query($c:String!,$f:[Int]!,$fx:String){reportData{report(code:$c){
                dt:events(fightIDs:$f,dataType:Casts,hostilityType:Friendlies,filterExpression:$fx,limit:50){data}
                ci:events(fightIDs:$f,dataType:CombatantInfo,limit:100){data}}}}''', {"c": k["code"], "f": [k["fight"]], "fx": fx})["reportData"]["report"]
        except Archived:
            return dict(archived=True, level92=None, levels=[], main=None)
        ci = r["ci"]["data"]
        main = [max(e["strength"], e["dexterity"], e["intelligence"], e["mind"]) for e in ci if "strength" in e]
        return dict(level92=len(r["dt"]["data"]), levels=sorted({e.get("level") for e in ci}), main=main[0] if main else None)
    c = cached(f"check_{k['code']}_{k['fight']}", check)
    return not c.get("archived") and c["level92"] == 0 and c["levels"] == [90] and c["main"] is not None and MAIN_STAT[0] <= c["main"] <= MAIN_STAT[1]


def kill_tables(k):
    """One kill's damage tables over 0:00-2:00 and 0:00-0:38, its tinctures and the deaths before 2:00."""
    def get():
        f = fflogs.gql('query($c:String!){reportData{report(code:$c){fights(fightIDs:[%d]){startTime endTime}}}}' % k["fight"],
                       {"c": k["code"]})["reportData"]["report"]["fights"][0]
        s = f["startTime"]
        t120, t38 = fflogs.tables(k["code"], [(s, s + 120000), (s, s + 38000)])
        pots = fflogs.tables(k["code"], [(s - 30000, f["endTime"])], "Buffs", extra=",abilityID:1000049")[0]
        deaths = fflogs.tables(k["code"], [(s, s + 120000)], "Deaths")[0]
        return dict(start=s, t120=t120["entries"], t38=t38["entries"], pots=pots.get("auras", []), deaths=deaths.get("entries", []))
    return cached(f"kill_{k['code']}_{k['fight']}", get)


# ---------- pulls of other groups, for a job whose kit changed after its clears ----------
# 0:00-2:00 of a wipe says as much about a job as 0:00-2:00 of a clear, and there are far more of them: while fewer than
# THIN players of such a job have cleared since the change, its 0:00-2:00 figures come from other groups' pulls.
PULL_PACE = (300, 750)        # seconds a whole kill would take at the pull's pace: groups above level 90 kill in 2-4 minutes
PULL_WINDOWS = [w for w in WINDOWS if w[2] <= WINDOW]   # the phases such a pull covers
OURS_IN_PARTY = 4             # a party with this many of our players is one of our groups', whoever uploaded it


def our_groups():
    """(our reports' codes, {(name, world)} of everyone in them), from the site's data: our own kills are no benchmark."""
    f = HERE / "site" / "data.json"
    if not f.exists(): raise SystemExit(f"{f} is missing: without it our own groups' kills would count as other groups'")
    site = json.loads(f.read_text(encoding="utf-8"))["reports"]
    return set(site), {(x["name"], x["world"]) for r in site.values() for x in r.get("roster", [])}


def ours_in(k, our_players):
    """How many of our players (our_groups) are in a kill's party, whoever uploaded it."""
    def party():
        r = fflogs.gql("query($c:String!,$f:[Int]!){reportData{report(code:$c){fights(fightIDs:$f){friendlyPlayers} masterData{actors(type:\"Player\"){id name server}}}}}",
                       {"c": k["code"], "f": [k["fight"]]})["reportData"]["report"]
        there = set(r["fights"][0]["friendlyPlayers"] or [])
        return [[a["name"], a["server"]] for a in r["masterData"]["actors"] if a["id"] in there]
    return sum(tuple(x) in our_players for x in cached(f"party_{k['code']}_{k['fight']}", party))


def scan_pulls(since, until):
    """Every report in the zone with Savage Athena pulls, wipes included: {code: {startTime, fights}}; in slices of five
    days, each cached once it is over (about 130 points of API budget a slice)."""
    q = '''query($s:Float,$e:Float,$p:Int){reportData{reports(zoneID:%d,startTime:$s,endTime:$e,limit:25,page:$p){has_more_pages
           data{code startTime fights(encounterID:%d,difficulty:%d){id startTime endTime kill bossPercentage friendlyPlayers}}}}}''' % (ZONE, P1, SAVAGE)
    ms = lambda d: calendar.timegm(d.timetuple()) * 1000
    def listing(a, b):
        rows, page = [], 1
        while True:
            r = gql_or_archived(q, {"s": ms(a), "e": ms(b), "p": page})["reportData"]["reports"]
            rows += [x for x in r["data"] if x["fights"]]
            if not r["has_more_pages"]: return rows
            page += 1
    out, step, a = {}, datetime.timedelta(days=5), since
    while a < until:
        b = a + step
        done = b < datetime.date.today() - datetime.timedelta(days=2)
        rows = cached(f"pulls_{a:%Y%m%d}", lambda: listing(a, b)) if done else listing(a, b)
        out.update({x["code"]: x for x in rows}); a = b
    return out


def pull_candidates(report):
    """[(fight, its length in s)] of a report's pulls that lasted to 2:00 at the pace of a level 90 group."""
    out = []
    for f in report["fights"]:
        dur, done = (f["endTime"] - f["startTime"]) / 1000, 100 - (f["bossPercentage"] or 0)
        if dur >= WINDOW and done > 0 and PULL_PACE[0] <= dur / done * 100 <= PULL_PACE[1]: out.append((f, dur))
    return out


def outside_pulls(job, reports, ours, our_players):
    """[dict(code, fight, dur, day, kill, job, player, actor)]: other groups' pulls through 2:00 with the job in them, on
    the same conditions as the clears (level 90, capped gear, no Echo), the player without a death or Damage Down until
    then. player: a number of their own, the same over all their nights; actor: their id in the report. A night uploaded twice counts once.
    reports: scan_pulls'; ours: our reports' codes; our_players: {(name, world)}."""
    fx = "ability.name IN (" + ",".join('"' + n + '"' for n in LEVEL92) + ")"
    q = '''query($c:String!,$f:[Int]!,$fx:String){reportData{report(code:$c){masterData{actors(type:"Player"){id name server subType}}
           dt:events(fightIDs:$f,dataType:Casts,hostilityType:Friendlies,filterExpression:$fx,limit:100){data}
           ci:events(fightIDs:$f,dataType:CombatantInfo,limit:10000){data}}}}'''
    def check(code, ids):
        r = gql_or_archived(q, {"c": code, "f": ids, "fx": fx})["reportData"]["report"]
        info = collections.defaultdict(lambda: dict(levels=set(), main=None))
        for e in r["ci"]["data"]:
            i = info[str(e["fight"])]; i["levels"].add(e.get("level"))
            if i["main"] is None and "strength" in e: i["main"] = max(e["strength"], e["dexterity"], e["intelligence"], e["mind"])
        return dict(actors=r["masterData"]["actors"], level92=sorted({e["fight"] for e in r["dt"]["data"]}),
                    info={k: dict(levels=sorted(v["levels"], key=str), main=v["main"]) for k, v in info.items()})
    rows, seen, people = [], collections.defaultdict(list), {}
    for code, rep in sorted(reports.items(), key=lambda x: (x[1]["startTime"], x[0])):
        day = datetime.datetime.fromtimestamp(rep["startTime"] / 1000, datetime.UTC).strftime("%Y-%m-%d")
        cand = pull_candidates(rep) if code not in ours and same_kit(job, day) else []
        if not cand: continue
        try: c = cached(f"pullcheck_{code}", lambda: check(code, [f["id"] for f, _ in cand]))
        except Archived: continue
        who = {a["id"]: a for a in c["actors"]}
        good = []
        for f, dur in cand:
            i, party = c["info"].get(str(f["id"]), {}), [who[x] for x in f["friendlyPlayers"] if x in who]
            if i.get("levels") != [90] or f["id"] in c["level92"] or not i["main"] or not MAIN_STAT[0] <= i["main"] <= MAIN_STAT[1]: continue
            if sum((a["name"], a["server"]) in our_players for a in party) >= OURS_IN_PARTY: continue
            good += [(f, dur, a) for a in party if a["subType"] == job and (a["name"], a["server"]) not in our_players]
        if not good: continue
        d = pull_tables(code, [f for f, _, _ in good])
        for f, dur, a in good:
            t = d[str(f["id"])]
            if t["echo"] or a["id"] in t["hurt"]: continue
            at, key = rep["startTime"] + f["startTime"], (a["name"], a["server"])
            if any(abs(at - x) <= 10000 for x in seen[key]): continue
            seen[key].append(at)
            rows.append(dict(code=code, fight=f["id"], dur=round(dur, 1), day=day, kill=bool(f["kill"]), job=job, player=people.setdefault(key, len(people) + 1), actor=a["id"]))
    return rows


def pull_tables(code, fights):
    """{fight id: dict(start, echo, invuln=they skipped Paradeigma I's movement (as invuln_strategy), hurt=[ids of who died or
    got a Damage Down before 2:00], t120, t38, wins=[each of PULL_WINDOWS' entries], pots={actor id: [[from, to], ...]} in
    s)} of pulls of another group's report."""
    def get():
        fs = sorted({f["id"]: f for f in fights}.values(), key=lambda f: f["startTime"])
        span = (fs[0]["startTime"] - 30000, fs[-1]["endTime"])
        bad = fflogs.events(code, fs, "Deaths") + [x for x in fflogs.events(code, fs, "Debuffs", filter=f"ability.id={DD}") if x["type"] in ("applydebuff", "refreshdebuff")]
        inv = fflogs.events(code, fs, "Casts", filter="ability.name IN (" + ",".join(f'"{n}"' for n in sorted(INVULN)) + ")")
        bands = lambda t, ok: [(a, b["startTime"], b["endTime"]) for a in t.get("auras", []) if ok(a) for b in a.get("bands", [])]
        echo = bands(fflogs.tables(code, [span], "Buffs")[0], lambda a: "echo" in a["name"].lower())
        pots = bands(fflogs.tables(code, [span], "Buffs", extra=",abilityID:1000049")[0], lambda a: a.get("type") in ROLE)
        parts = [(0, WINDOW), (0, 38)] + [(a, b) for _, a, b in PULL_WINDOWS]
        tabs = iter(fflogs.tables(code, [(f["startTime"] + int(a * 1000), f["startTime"] + int(b * 1000)) for f in fs for a, b in parts]))
        out = {}
        for f in fs:
            s = f["startTime"]
            t120, t38, *wins = [next(tabs)["entries"] for _ in parts]
            mine = collections.defaultdict(list)
            for a, x, y in pots:
                if x < f["endTime"] and y > s: mine[str(a["id"])].append([(x - s) / 1000, (y - s) / 1000])
            out[str(f["id"])] = dict(start=s, echo=any(x < f["endTime"] and y > s for _, x, y in echo), t120=t120, t38=t38, wins=wins, pots=mine,
                                     invuln=any(x["type"] == "cast" and s <= x["timestamp"] < s + 60000 for x in inv),
                                     hurt=sorted({x["targetID"] for x in bad if s <= x["timestamp"] <= s + WINDOW * 1000 and "targetID" in x}))
        return out
    return cached(f"pulltables_{code}", get)


def pull_players(job, pulls, factors):
    """Per player of outside_pulls on the job: dict(rdps, ndps, given, uptime over 0:00-2:00, phases={phase: dict(ndps,
    uptime)}), tinctures taken out. The rDPS is measured as our players' is who are compared with it (their best quarter of a night's
    pulls, the median over their nights), the rest is the mean over their pulls. factors: strategy_factors', for the first
    phase of pulls that skipped Paradeigma I's movement, as in phases()."""
    pulls, per = [k for k in pulls if k["job"] == job], collections.defaultdict(lambda: dict(nights=collections.defaultdict(list), rows=[], phases=collections.defaultdict(list)))
    for code in {k["code"] for k in pulls}:      # (fetched again when this machine's cache hasn't got them)
        if not (CACHE / f"pulltables_{code}.json").exists():
            pull_tables(code, fflogs.gql("query($c:String!,$f:[Int]!){reportData{report(code:$c){fights(fightIDs:$f){id startTime endTime}}}}",
                                         {"c": code, "f": [k["fight"] for k in pulls if k["code"] == code]})["reportData"]["report"]["fights"])
    for k in pulls:
        d = json.loads((CACHE / f"pulltables_{k['code']}.json").read_text())[str(k["fight"])]
        row = lambda entries: next(y for y in entries if y["id"] == k["actor"])
        under = lambda a, b: sum(max(0, min(y, b) - max(x, a)) for x, y in d["pots"].get(str(k["actor"]), []))
        share, y = POT["tank" if ROLE[job] == "Tank" else "dps"], row(d["t120"])
        gain = under(0, WINDOW) * row(d["t38"])["total"] / 38 * share / WINDOW       # as kill_players
        o = per[k["player"]]
        o["nights"][k["day"]].append(y["totalRDPS"] / WINDOW - gain)
        o["rows"].append(dict(ndps=y["totalNDPS"] / WINDOW - gain, given=y.get("totalRDPSGiven", 0) / WINDOW, uptime=y["activeTime"] / (10 * WINDOW)))
        for (w, a, b), entries in zip(PULL_WINDOWS, d["wins"]):
            y, span, scale = row(entries), b - a, factors[ROLE[job]] if d["invuln"] and w == WINDOWS[0][0] else 1
            o["phases"][w].append(dict(ndps=(y["totalNDPS"] / span - under(a, b) * (y["total"] / span) * share / span) * scale, uptime=y["activeTime"] / (10 * span)))
    mean = lambda rows: {m: st.mean(r[m] for r in rows) for m in rows[0]}
    return [dict(mean(o["rows"]), rdps=st.median(best_quarter(v) for v in o["nights"].values()), pulls=len(o["rows"]),
                 phases={w: mean(v) for w, v in o["phases"].items()}) for o in per.values()]


SAME_DUR_S, SAME_DMG = 2, 0.005   # uploads of one kill: lengths this close, and each player's 0:00-2:00 damage within this share


def unique_kills(kills):
    """(kills with each counted once, the further uploads of them): several players of a party upload the same night, and
    FFLogs lists every report. Two uploads are the same kill when they are as long and the same eight jobs dealt the same
    damage over 0:00-2:00, player by player; names may be hidden in one, and reports start at different times. The first
    one listed stays; the others get `same_as`, its [code, fight]."""
    out, again, seen = [], [], []
    for k in kills:
        dealt = sorted((y["type"], y["total"]) for y in kill_tables(k)["t120"] if y["type"] in ROLE)
        first = next((u for u, d in seen if abs(u["dur"] - k["dur"]) <= SAME_DUR_S and [j for j, _ in d] == [j for j, _ in dealt]
                      and all(abs(x - y) <= SAME_DMG * max(x, y) for (_, x), (_, y) in zip(d, dealt))), None)
        if first: again.append(dict(k, same_as=[first["code"], first["fight"]]))
        else: out.append(k); seen.append((k, dealt))
    return out, again


def kill_players(k):
    """Per player in one kill: pot-stripped rDPS / nDPS over 0:00-2:00, the rDPS their buffs gave others, and uptime;
    players dead before 2:00 left out."""
    d = kill_tables(k)
    dead = {x["name"] for x in d["deaths"]}
    o38 = {y["name"]: y for y in d["t38"] if y["type"] in ROLE}
    bands = collections.defaultdict(list)
    for a in d["pots"]:
        if a.get("type") in ROLE: bands[a["name"]] += [(b["startTime"] - d["start"], b["endTime"] - d["start"]) for b in a.get("bands", [])]
    out, party = [], 0
    for y in d["t120"]:
        if y["type"] not in ROLE or y["name"] not in o38: continue
        kind = "tank" if ROLE[y["type"]] == "Tank" else "dps"
        overlap = sum(max(0, min(e, 120000) - max(b, 0)) for b, e in bands[y["name"]]) / 1000
        gain = overlap * o38[y["name"]]["total"] / 38 * POT[kind] / 120
        party += y["total"] / 120 - gain
        if y["name"] not in dead:
            out.append(dict(name=y["name"], job=y["type"], rdps=y["totalRDPS"] / 120 - gain, ndps=y["totalNDPS"] / 120 - gain,
                            given=y.get("totalRDPSGiven", 0) / 120, uptime=y["activeTime"] / 1200))
    return out, party


def kill_hp(k):
    """Boss HP % left when each mechanic starts, from the party's damage up to that moment over the kill's total."""
    def get():
        f = fflogs.gql('query($c:String!){reportData{report(code:$c){fights(fightIDs:[%d]){startTime endTime}}}}' % k["fight"],
                       {"c": k["code"]})["reportData"]["report"]["fights"][0]
        s, e = f["startTime"], f["endTime"]
        ts = fflogs.tables(k["code"], [(s, s + int(t * 1000)) for _, t in CHECKPOINTS] + [(s, e)])
        return [sum(y["total"] for y in t["entries"]) for t in ts]
    d = cached(f"hp_{k['code']}_{k['fight']}", get)
    return d[-1], [100 * (1 - x / d[-1]) for x in d[:-1]]


def checkpoints(kills):
    """Per mechanic, the HP % a kill at enrage (break-even) and 13 s earlier (comfortable) has left, from a line fitted
    through every benchmark kill: HP % at the mechanic against the kill's length."""
    rows = [(k["dur"], *kill_hp(k)) for k in kills]
    out = []
    for i, (name, t) in enumerate(CHECKPOINTS):
        xs = [r[0] for r in rows]; ys = [r[2][i] for r in rows]
        mx, my = st.mean(xs), st.mean(ys)
        b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs); a = my - b * mx
        r = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / (sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys)) ** .5
        out.append(dict(mechanic=name, start_s=t, breakeven=round(a + b * ENRAGE_S, 1), comfortable=round(a + b * (ENRAGE_S - 13), 1),
                        kills_median=round(st.median(ys), 1), fit_r=round(r, 2)))
    return dict(boss_hp=round(st.median(r[1] for r in rows)), enrage_s=ENRAGE_S, kills=len(rows), mechanics=out)


def kill_whole(k):
    """One kill's damage tables over the whole of it and over its last phase, which ends at the kill, not at enrage:
    {start, dur, whole, last} (None for a report FFLogs no longer serves: archived)."""
    def get():
        try:
            f = gql_or_archived('query($c:String!){reportData{report(code:$c){fights(fightIDs:[%d]){startTime endTime}}}}' % k["fight"],
                                {"c": k["code"]})["reportData"]["report"]["fights"][0]
            s, e = f["startTime"], f["endTime"]
            whole, last = fflogs.tables(k["code"], [(s, e), (s + int(WINDOWS[-1][1] * 1000), e)])
        except (Archived, RuntimeError) as x:
            if "archived" not in str(x).lower(): raise
            return None
        return dict(start=s, dur=(e - s) / 1000, whole=whole["entries"], last=last["entries"])
    return cached(f"whole_{k['code']}_{k['fight']}", get)


def kill_players_whole(k):
    """Per player in one kill: rDPS over the whole of it as FFLogs counts it, per second Athena can be hit and with
    tinctures left in, and whether they used one; players who died in it left out."""
    w = kill_whole(k)
    if not w: print(f"  {k['code']} #{k['fight']}: archived, no whole-kill table", file=sys.stderr); return []
    kill_phases(k)      # (fills the cache)
    d = json.loads((CACHE / f"phases_{k['code']}_{k['fight']}.json").read_text())
    dead, potted = {x["name"] for x in d["deaths"]}, {a["name"] for a in d["pots"] if any(b["endTime"] > d["start"] for b in a.get("bands", []))}
    return [dict(name=y["name"], job=y["type"], rdps=y["totalRDPS"] / (w["dur"] - AWAY_S), ndps=y["totalNDPS"] / (w["dur"] - AWAY_S), pot=y["name"] in potted)
            for y in w["whole"] if y["type"] in ROLE and y["name"] not in dead]


def kill_phases(k):
    """Per player and phase window of one kill: pot-stripped nDPS, the rDPS their buffs gave others, and GCD uptime.
    Only phases the kill lived through (the last one ends at the kill, after
    LAST_PHASE_S or more of it), and only players alive through the whole phase."""
    def get():
        f = fflogs.gql('query($c:String!){reportData{report(code:$c){fights(fightIDs:[%d]){startTime endTime}}}}' % k["fight"],
                       {"c": k["code"]})["reportData"]["report"]["fights"][0]
        s, e = f["startTime"], f["endTime"]
        wins = [(n, a, b) for n, a, b in WINDOWS if s + b * 1000 <= e]
        tabs = fflogs.tables(k["code"], [(s + int(a * 1000), s + int(b * 1000)) for _, a, b in wins])
        pots = fflogs.tables(k["code"], [(s - 30000, e)], "Buffs", extra=",abilityID:1000049")[0]
        deaths = fflogs.tables(k["code"], [(s, e)], "Deaths")[0]
        return dict(start=s, wins=[dict(name=n, a=a, b=b, entries=t["entries"]) for (n, a, b), t in zip(wins, tabs)],
                    pots=pots.get("auras", []), deaths=[dict(name=x["name"], t=(x["timestamp"] - s) / 1000) for x in deaths.get("entries", [])])
    d = cached(f"phases_{k['code']}_{k['fight']}", get)
    died = {}
    for x in d["deaths"]: died[x["name"]] = min(died.get(x["name"], 1e9), x["t"])
    bands = collections.defaultdict(list)
    for a in d["pots"]:
        if a.get("type") in ROLE: bands[a["name"]] += [((b["startTime"] - d["start"]) / 1000, (b["endTime"] - d["start"]) / 1000) for b in a.get("bands", [])]
    out, (last, a, _) = [], WINDOWS[-1]
    wins = [w for w in d["wins"] if w["name"] != last]
    if (whole := kill_whole(k)) and whole["dur"] - a >= LAST_PHASE_S: wins.append(dict(name=last, a=a, b=whole["dur"], entries=whole["last"]))
    for w in wins:
        span = w["b"] - w["a"]
        for y in w["entries"]:
            if y["type"] not in ROLE or died.get(y["name"], 1e9) <= w["b"]: continue
            kind = "tank" if ROLE[y["type"]] == "Tank" else "dps"
            overlap = sum(max(0, min(e, w["b"]) - max(s, w["a"])) for s, e in bands[y["name"]])
            gain = overlap * (y["total"] / span) * POT[kind] / span
            out.append(dict(window=w["name"], name=y["name"], job=y["type"], ndps=y["totalNDPS"] / span - gain,
                            given=y.get("totalRDPSGiven", 0) / span, uptime=y["activeTime"] / (10 * span)))
    return out


GIVEN_UNTIL = 284.0   # the end of the phase window Palladion falls in: nobody deals damage after Athena leaves (4:41.65)
GIVEN_BURSTS = [(-10, 40), (100, 160), (220, GIVEN_UNTIL)]   # the 2-minute bursts before it, as the optimizer plays them


def given_ratios(kills):
    """Per job: the rDPS its raid buffs gave others from the pull to GIVEN_UNTIL, as a rate over that stretch, over
    the rate in 0:00-2:00 (one burst against three, and steady buffs like Dance Partner), the median over clear
    players alive through both. The site scales our players' 0:00-2:00 credit by it for the optimized rotations'
    expected rDPS, which run to Palladion. The Echo changes both alike, so its clears count too. Only players who used
    their raid buff in each of GIVEN_BURSTS count, as the optimized rotations do: about half the clears' Reapers hold
    the second Arcane Circle to 2:56-3:12, leaving two before Palladion (all of them: 0.74 instead of ~1.2).
    "*": the median over every player, for a job without clears. Each value is (ratio, players, full-phase ratio,
    players): the same rate over the whole kill (kill_given_full; players alive to the kill), for the site's full-phase
    rDPS; a kill FFLogs won't serve the whole of (archived) is left out of it."""
    first = [(n, a, b) for n, a, b in WINDOWS if b <= GIVEN_UNTIL]
    per, full = collections.defaultdict(list), collections.defaultdict(list)
    for k in kills:
        g120 = {(p["name"], p["job"]): p["given"] for p in kill_players(k)[0]}
        try: whole = kill_given_full(k)
        except Exception as e: print(f"  no whole-kill table for {k['code']} #{k['fight']}: {e}", file=sys.stderr); whole = None
        raw = CACHE / f"phases_{k['code']}_{k['fight']}.json"
        died = {d["name"]: d["t"] for d in (json.loads(raw.read_text()).get("deaths", []) if raw.exists() else [])}
        a = kill_acts(k)
        uses = collections.defaultdict(list)
        for when, _, job, src in acts.buff_uses(a): uses[(a["players"][str(src)][0], job)].append(when)
        held = {key for key, ts in uses.items() if not all(any(lo <= x < hi for x in ts) for lo, hi in GIVEN_BURSTS)}
        by = collections.defaultdict(dict)
        for x in kill_phases(k): by[(x["name"], x["job"])][x["window"]] = x
        for key, w in by.items():
            if g120.get(key, 0) > 0 and key not in held and all(n in w for n, _, _ in first):
                per[key[1]].append(sum(w[n]["given"] * (b - a) for n, a, b in first) / GIVEN_UNTIL / g120[key])
                if whole and key[0] in whole["given"] and died.get(key[0], 1e9) >= whole["dur"] - 2:
                    full[key[1]].append(whole["given"][key[0]] / whole["dur"] / g120[key])
    med = lambda v: (round(st.median(v), 3), len(v)) if v else (None, 0)
    out = {j: med(v) + med(full.get(j, [])) for j, v in per.items()}
    every, every_full = [r for v in per.values() for r in v], [r for v in full.values() for r in v]
    if every: out["*"] = med(every) + med(every_full)
    return out


def kill_opener(k, seconds=20):
    """Per player of one kill: nDPS over the first `seconds`, tincture gain removed."""
    def get():
        f = fflogs.gql('query($c:String!){reportData{report(code:$c){fights(fightIDs:[%d]){startTime endTime}}}}' % k["fight"],
                       {"c": k["code"]})["reportData"]["report"]["fights"][0]
        t = fflogs.tables(k["code"], [(f["startTime"], f["startTime"] + seconds * 1000)])[0]
        return dict(start=f["startTime"], entries=t["entries"])
    d = cached(f"opener_{k['code']}_{k['fight']}", get)
    pots = kill_phases_raw(k)
    bands = collections.defaultdict(list)
    for a in pots:
        if a.get("type") in ROLE: bands[a["name"]] += [((b["startTime"] - d["start"]) / 1000, (b["endTime"] - d["start"]) / 1000) for b in a.get("bands", [])]
    out = []
    for y in d["entries"]:
        if y["type"] not in ROLE: continue
        kind = "tank" if ROLE[y["type"]] == "Tank" else "dps"
        overlap = sum(max(0, min(e, seconds) - max(s, 0)) for s, e in bands[y["name"]])
        nd = y["totalNDPS"] / seconds
        out.append(dict(name=y["name"], job=y["type"], ndps=nd - overlap * nd * POT[kind] / seconds))
    return out


def kill_given_full(k):
    """Per player of one kill: the rDPS their buffs gave others from the pull to the kill, and the kill's length (the
    whole phase, which the phase windows don't reach: the last one ends at enrage)."""
    def get():
        f = fflogs.gql('query($c:String!){reportData{report(code:$c){fights(fightIDs:[%d]){startTime endTime}}}}' % k["fight"],
                       {"c": k["code"]})["reportData"]["report"]["fights"][0]
        s, e = f["startTime"], f["endTime"]
        t = fflogs.tables(k["code"], [(s, e)])[0]
        return dict(dur=(e - s) / 1000, given={y["name"]: y.get("totalRDPSGiven", 0) for y in t["entries"]})
    return cached(f"given_full_{k['code']}_{k['fight']}", get)


def kill_phases_raw(k):
    """The tincture auras cached with the kill's phase tables (see kill_phases)."""
    f = CACHE / f"phases_{k['code']}_{k['fight']}.json"
    return json.loads(f.read_text()).get("pots", []) if f.exists() else []


def kill_buff_names(k):
    """Names of every buff anyone had during the kill (cached), e.g. to spot the Echo."""
    def get():
        f = fflogs.gql('query($c:String!){reportData{report(code:$c){fights(fightIDs:[%d]){startTime endTime}}}}' % k["fight"],
                       {"c": k["code"]})["reportData"]["report"]["fights"][0]
        t = fflogs.tables(k["code"], [(f["startTime"], f["endTime"])], "Buffs")[0]
        return sorted({a["name"] for a in t.get("auras", [])})
    return cached(f"buffs_{k['code']}_{k['fight']}", get)


def has_echo(k):
    """The Echo (+20% damage, HP and healing in older duties when the party turns it on) makes a kill incomparable."""
    return any("echo" in n.lower() for n in kill_buff_names(k))


def kill_acts(k):
    """Casts and outgoing damage of one kill (see acts.py)."""
    d = cached(f"acts_{k['code']}_{k['fight']}", lambda: acts.pulls(k["code"], [k["fight"]])[k["fight"]])
    if d.get("v") != acts.VERSION:      # cached by an older version of acts.py
        d = acts.pulls(k["code"], [k["fight"]])[k["fight"]]
        (CACHE / f"acts_{k['code']}_{k['fight']}.json").write_text(json.dumps(d))
    return d


def invuln_strategy(k):
    """True when the kill skipped Paradeigma I's movement with tank invulnerabilities."""
    p = kill_acts(k)
    return any(p["names"].get(str(a)) in INVULN for t, _, a in p["casts"] if 0 <= t < 60)


def strategy_factors(kills, min_n=5):
    """Per role: a player's nDPS in the Paradeigma I window, relative to their own Paradeigma II nDPS, in clears that
    move through Paradeigma I divided by the same in clears that skip it. Roles with fewer than min_n players either way get 1."""
    w0, w1 = WINDOWS[0][0], WINDOWS[1][0]
    ratio = {True: collections.defaultdict(list), False: collections.defaultdict(list)}
    for k in kills:
        by = collections.defaultdict(dict)
        for x in kill_phases(k): by[x["name"]][x["window"]] = x
        for w in by.values():
            if w0 in w and w1 in w and w[w1]["ndps"] > 0: ratio[invuln_strategy(k)][ROLE[w[w0]["job"]]].append(w[w0]["ndps"] / w[w1]["ndps"])
    return {r: round(st.mean(ratio[False][r]) / st.mean(ratio[True][r]), 3) if min(len(ratio[False][r]), len(ratio[True][r])) >= min_n else 1.0
            for r in ROLES}, {"moving": sum(not invuln_strategy(k) for k in kills), "invuln": sum(invuln_strategy(k) for k in kills)}


def echo_fill(jobs, echo_per, fields):
    """For jobs with fewer than THIN players, add all the Echo clears' players (damage fields divided by ECHO). Which jobs
    those are is decided before any is added: until 2026-12-14 a job took Echo players only until it had THIN, so the order
    the clears are listed in left some out."""
    corrected, thin = set(), {j for _, j in echo_per if len(jobs.get(j, [])) < THIN}
    for (n, j), v in echo_per.items():
        if j not in thin: continue
        jobs[j].append({m: st.mean(x[m] for x in v) / (ECHO if m in ("rdps", "ndps", "given") else 1) for m in fields})
        corrected.add(j)
    return corrected


def phases(kills, echo_kills=()):
    """Clearers' nDPS and uptime per phase window, per job. In the first window, the nDPS of
    clears that skipped Paradeigma I with invulnerabilities is scaled by the role's strategy factor, since we move.
    Jobs with fewer than THIN players also get the Echo clears' players, damage divided by ECHO."""
    res = []
    factors, counts = strategy_factors(kills)
    for name, a, b in WINDOWS:
        entry = dict(name=name, start=a, end=b, pools={})
        for pool in ("clears",):
            per = collections.defaultdict(list)
            for k in kills:
                scale = name == WINDOWS[0][0] and invuln_strategy(k)
                for x in kill_phases(k):
                    if x["window"] != name: continue
                    if scale: x = dict(x, ndps=x["ndps"] * factors[ROLE[x["job"]]])
                    per[(x["name"], x["job"], same_kit(x["job"], k["day"]))].append(x)
            jobs, roles = collections.defaultdict(list), collections.defaultdict(list)
            for (n, j, now), v in per.items():
                m = dict(ndps=st.mean(x["ndps"] for x in v), uptime=st.mean(x["uptime"] for x in v))
                roles[ROLE[j]].append(m["uptime"])
                if now: jobs[j].append(m)
            eper = collections.defaultdict(list)
            for k in echo_kills:
                scale = name == WINDOWS[0][0] and invuln_strategy(k)
                for x in kill_phases(k):
                    if x["window"] == name and same_kit(x["job"], k["day"]): eper[(x["name"], x["job"])].append(dict(x, ndps=x["ndps"] * (factors[ROLE[x["job"]]] if scale else 1)))
            corrected = echo_fill(jobs, eper, ("ndps", "uptime"))
            entry["pools"][pool] = dict(jobs={j: dict(ndps=round(st.mean(x["ndps"] for x in v)), uptime=round(st.mean(x["uptime"] for x in v), 2),
                                                      players=len(v), echo_corrected=j in corrected) for j, v in jobs.items()},
                                        role_uptime={r: round(st.mean(v), 2) for r, v in roles.items()})
        if name == WINDOWS[0][0]: entry["strategy"] = dict(counts, factors=factors)
        res.append(entry)
    return res


def add_pulls(res):
    """Put other groups' pulls (res["pulls"]) in for a job whose kit changed after its clears, while fewer than THIN
    players have cleared since and THIN or more are in the pulls: its figures over 0:00-2:00 and in PULL_WINDOWS."""
    clears = res["pools"]["clears"]["jobs"]
    entry = lambda v, ms: dict({m: round(st.mean(x[m] for x in v), 2 if m == "uptime" else None) for m in ms}, players=len(v), echo_corrected=False, source="pulls")
    for j in KIT_CHANGES:
        if clears.get(j, {}).get("players", 0) >= THIN and clears[j].get("source") != "pulls": continue
        them = pull_players(j, res.get("pulls", []), res["windows"][0]["strategy"]["factors"])
        if len(them) < THIN: continue
        clears[j] = dict(entry(them, ("rdps", "ndps", "given", "uptime")), pulls=sum(x["pulls"] for x in them),
                         **{f"{m}_each": sorted(round(x[m]) for x in them) for m in ("rdps", "ndps")})
        for w in res["windows"]:
            if w["name"] in them[0]["phases"]: w["pools"]["clears"]["jobs"][j] = entry([x["phases"][w["name"]] for x in them], ("ndps", "uptime"))


def listed(res):
    """Every kill a benchmark file lists, further uploads included (build tells them apart again)."""
    return res["kills"] + res.get("duplicates", [])


def build(kills, pulls=()):
    """The benchmark of these kills, and for a job whose kit changed since (KIT_CHANGES) of other groups' pulls (outside_pulls)."""
    kills, again = unique_kills(kills)
    row = lambda k: dict(code=k["code"], fight=k["fight"], dur=round(k["dur"], 1), day=k["day"], echo=has_echo(k))
    res = {"built": datetime.date.today().isoformat(), "pools": {},
           "method": "Savage P1 (Athena) clears from FFLogs, level 90, no level-92+ abilities, logger main stat 3400-3560 (capped gear). "
                     "rDPS over the whole kill as played; rDPS/nDPS over 0:00-2:00 with pots stripped (+10.57% DPS/healer, +10.42% tank for the Medicated window); deaths before 2:00 "
                     "excluded. Job values are averages of distinct players over all clears. "
                     "A kill uploaded more than once counts once (the other uploads are under duplicates). "
                     "Kills with The Echo (+20% damage) count for casts and timing only, not for damage, HP or kill time, except "
                     "that a job with fewer than three other players also gets its Echo clears, damage divided by 1.2. "
                     "A job whose kit has changed since (kit_changes) counts only its players from after the change; with fewer than "
                     "three of them, 0:00-2:00 and the phases in it come from other groups' pulls since, wipes included (pulls; marked source: pulls).",
           "kills": [row(k) for k in kills], "duplicates": [dict(row(k), same_as=k["same_as"]) for k in again],
           "pulls": list(pulls)}
    echo_kills = [k for k in kills if has_echo(k)]
    kills = [k for k in kills if not has_echo(k)]       # damage, boss HP and kill time: kills without The Echo only
    res["echo_excluded"] = len(res["kills"]) - len(kills)
    res["hp_checkpoints"] = checkpoints(kills)
    boss = res["hp_checkpoints"]["boss_hp"]
    for pool in ("clears",):
        ks = kills
        per, parties, ratios = collections.defaultdict(list), [], []
        for k in ks:
            ps, party = kill_players(k); parties.append(party)
            if party: ratios.append(party / (boss / k["dur"]))     # 0:00-2:00 party DPS over the whole fight's average
            for p in ps: per[(p["name"], p["job"], same_kit(p["job"], k["day"]))].append(p)
        jobs, roles = collections.defaultdict(list), collections.defaultdict(list)
        for (n, j, now), v in per.items():
            m = {m: st.mean(x[m] for x in v) for m in ("rdps", "ndps", "given", "uptime")}
            roles[ROLE[j]].append(m["uptime"])
            if now: jobs[j].append(m)
        eper = collections.defaultdict(list)
        for k in echo_kills:
            for p in kill_players(k)[0]:
                if same_kit(p["job"], k["day"]): eper[(p["name"], p["job"])].append(p)
        corrected = echo_fill(jobs, eper, ("rdps", "ndps", "given", "uptime"))
        # over the whole kill, each in their own length: for the rotation pages' whole-P1 chart
        wper, weper, whole = collections.defaultdict(list), collections.defaultdict(list), collections.defaultdict(list)
        for kk, into in [(k, wper) for k in ks] + [(k, weper) for k in echo_kills]:
            for p in kill_players_whole(kk):
                if same_kit(p["job"], kk["day"]): into[(p["name"], p["job"], p["pot"])].append(p)
        for (n, j, pot), v in wper.items(): whole[j].append(dict(name=n, pot=pot, **{m: st.mean(x[m] for x in v) for m in ("rdps", "ndps")}))
        wcorrected, few = set(), {j for _, j, _ in weper if len({x["name"] for x in whole[j]}) < THIN}   # as echo_fill
        for (n, j, pot), v in weper.items():
            if j in few: whole[j].append(dict(name=n, pot=pot, **{m: st.mean(x[m] for x in v) / ECHO for m in ("rdps", "ndps")})); wcorrected.add(j)
        res["pools"][pool] = dict(kills=len(ks), kill_median_s=round(st.median(k["dur"] for k in ks)) if ks else None,
                                  party_dps_median=round(st.median(parties)) if parties else None,
                                  # 0:00-2:00 party DPS that is on pace to kill at enrage, if the rest goes like a clear
                                  party_dps_min=round(st.median(ratios) * boss / ENRAGE_S) if ratios else None,
                                  role_uptime={r: round(st.mean(v), 2) for r, v in roles.items()},
                                  jobs={j: dict(rdps=round(st.mean(x["rdps"] for x in v)), ndps=round(st.mean(x["ndps"] for x in v)),
                                                given=round(st.mean(x["given"] for x in v)),   # rDPS - nDPS: what their buffs gave others
                                                uptime=round(st.mean(x["uptime"] for x in v), 2), players=len(v), echo_corrected=j in corrected,
                                                **{f"{m}_each": sorted(round(x[m]) for x in v) for m in ("rdps", "ndps")})   # each player's, for the site's job chart
                                        for j, v in jobs.items()},
                                  # rDPS over the whole kill as FFLogs counts it, of the players who lived through it; each:
                                  # [a player's mean rDPS over their kills with a tincture or those without, 1 or 0, their nDPS over them]
                                  whole={j: dict(rdps=round(st.mean(x["rdps"] for x in v)), ndps=round(st.mean(x["ndps"] for x in v)), echo_corrected=j in wcorrected,
                                                 players=len({x["name"] for x in v}), each=sorted([round(x["rdps"]), int(x["pot"]), round(x["ndps"])] for x in v))
                                         for j, v in whole.items()})
        # jobs whose clears from before a change to their kit are left out, for the page to say so
        old = {j: {p["name"] for k in kills + echo_kills for p in kill_players(k)[0] if p["job"] == j and not same_kit(j, k["day"])} for j in KIT_CHANGES}
        res["pools"][pool]["kit_changes"] = {j: dict(day=day, why=why, left_out=len(old[j])) for j, (day, why) in KIT_CHANGES.items()}
    res["windows"] = phases(kills, echo_kills)
    add_pulls(res)
    ratios = given_ratios(kills + echo_kills)
    res["pools"]["clears"]["given_until"] = GIVEN_UNTIL
    if "*" in ratios: res["pools"]["clears"]["given_ratio_all"], res["pools"]["clears"]["given_ratio_full_all"] = ratios["*"][0], ratios["*"][2]
    for j, v in res["pools"]["clears"]["jobs"].items():
        if j in ratios: v["given_ratio"], v["given_ratio_n"], v["given_ratio_full"], v["given_ratio_full_n"] = ratios[j]
    return res


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--since", default="2025-01-01"); ap.add_argument("--until", default=datetime.date.today().isoformat())
    ap.add_argument("--out", default=str(HERE / "benchmark.json"))
    ap.add_argument("--checkpoints-only", action="store_true", help="only recompute the boss HP checkpoints for the kills already in --out")
    ap.add_argument("--windows-only", action="store_true", help="only recompute the per-phase values for the kills already in --out")
    ap.add_argument("--add", action="store_true", help="scan only --since..--until and add the eligible kills to those already in --out")
    ap.add_argument("--rebuild", action="store_true", help="recompute everything from the kills already in --out (no scan)")
    ap.add_argument("--acts-only", action="store_true", help="only fetch the casts and outgoing damage of the kills already in --out")
    ap.add_argument("--pulls", action="store_true", help="look for other groups' pulls with a job whose kit changed after its clears "
                    "(KIT_CHANGES), from the change to --until, and recompute everything (needs site/data.json, to leave our own groups out)")
    a = ap.parse_args()
    if a.pulls:
        res, (codes, roster), found = json.loads(Path(a.out).read_text()), our_groups(), []
        reports = scan_pulls(min(datetime.date.fromisoformat(d) for d, _ in KIT_CHANGES.values()), datetime.date.fromisoformat(a.until))
        for j in KIT_CHANGES:
            rows = outside_pulls(j, reports, codes, roster); found += rows
            print(f"{j}: {len(rows)} pulls of {len({r['player'] for r in rows})} players", file=sys.stderr)
        res = build(listed(res), found)
        Path(a.out).write_text(json.dumps(res, indent=1)); return
    if a.rebuild:
        old = json.loads(Path(a.out).read_text())
        res = build(listed(old), old.get("pulls", []))
        Path(a.out).write_text(json.dumps(res, indent=1))
        print(f"rebuilt {a.out}: " + ", ".join(f"{p} {v['kills']} kills" for p, v in res["pools"].items())
              + f"; {res['echo_excluded']} with The Echo kept out of damage, {len(res['duplicates'])} further uploads left out")
        return
    if a.acts_only:
        kills = json.loads(Path(a.out).read_text())["kills"]
        for i, k in enumerate(kills): kill_acts(k); print(f"  {i + 1}/{len(kills)} {k['code']} #{k['fight']}", file=sys.stderr)
        return
    if a.windows_only:
        res = json.loads(Path(a.out).read_text())
        kills = unique_kills(res["kills"])[0]       # as build: without The Echo, whose clears only fill thin jobs
        res["windows"] = phases([k for k in kills if not has_echo(k)], [k for k in kills if has_echo(k)])
        add_pulls(res)
        Path(a.out).write_text(json.dumps(res, indent=1))
        for w in res["windows"]: print(f"{w['name']:<32} " + "  ".join(f"{p} {len(v['jobs']):>2} jobs, {sum(j['players'] for j in v['jobs'].values()):>3} players"
                                                                        for p, v in w["pools"].items()))
        return
    if a.checkpoints_only:
        res = json.loads(Path(a.out).read_text())
        res["hp_checkpoints"] = checkpoints([k for k in unique_kills(res["kills"])[0] if not has_echo(k)])   # as build
        Path(a.out).write_text(json.dumps(res, indent=1))
        print(json.dumps(res["hp_checkpoints"], indent=1)); return
    since, until = max(datetime.date.fromisoformat(a.since), DT_START), datetime.date.fromisoformat(a.until)
    codes, roster = our_groups()
    cand = [k for k in scan(since, until) if k["code"] not in codes]
    print(f"{len(cand)} kills at level 90 speed; checking level and gear", file=sys.stderr)
    kept = [k for k in cand if eligible(k)]
    archived = sum(1 for k in cand if cached(f"check_{k['code']}_{k['fight']}", lambda: {}).get("archived"))
    print(f"{len(kept)} kept ({archived} archived, unreadable)", file=sys.stderr)
    own = {(k["code"], k["fight"]): n for k in kept if (n := ours_in(k, roster))}
    kept = [k for k in kept if own.get((k["code"], k["fight"]), 0) < OURS_IN_PARTY]
    print(f"{sum(n >= OURS_IN_PARTY for n in own.values())} of our own groups' kills left out; others with some of our players in them: "
          f"{ {k: n for k, n in own.items() if n < OURS_IN_PARTY} or 'none'}", file=sys.stderr)
    kills = kept
    if a.add:   # merge with the kills already in the benchmark
        old = [k for k in listed(json.loads(Path(a.out).read_text())) if k["day"] > DT_START.isoformat() or k.get("ts", 0) >= DT_START_TS * 1000]
        have = {(k["code"], k["fight"]) for k in old}
        kills = old + [k for k in kept if (k["code"], k["fight"]) not in have]
        print(f"adding {len(kills) - len(old)} new kills to {len(old)}", file=sys.stderr)
    print("reading tables", file=sys.stderr)
    res = build(kills, json.loads(Path(a.out).read_text()).get("pulls", []) if Path(a.out).exists() else [])
    Path(a.out).write_text(json.dumps(res, indent=1))
    print(f"wrote {a.out}: " + ", ".join(f"{p} {v['kills']} kills / {sum(j['players'] for j in v['jobs'].values())} players" for p, v in res["pools"].items()))
    print("kills by year:", dict(collections.Counter(k["day"][:4] for k in res["kills"])))


if __name__ == "__main__":
    main()
