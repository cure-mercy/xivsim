"""The scorecard site's ceilings from the gear model: each job's 0:00-2:00 ceiling with its best-in-slot set at the
combined optimum's GCD tier (bis.py --combined), and how far crit and direct-hit luck spreads a pull around it.

    python tools/gear/ceiling.py [--job blm]          # writes .cache/bis_site.json; build_site.py picks it up
    python tools/gear/ceiling.py --full               # only the whole phase's part, kept beside the saved 0:00-2:00 one
    python tools/gear/ceiling.py --rows [--job blm]   # the site's rotations (dps.py --site) in DPS with each GCD tier's best set
    python tools/gear/ceiling.py --factors            # check: each job's measured damage per potency against the model's

The ceiling: the job's rotation searched over 0:00-2:00 alone (the scorecard's window, our strategy's runs at the role's
worst slot, as dps.py's ceilings) at the set's speed factor and rates, its potency split by how it scales (normal hits,
DoT ticks, sure crits, autos) and priced at the set's stats (bis.value), in nDPS: no raid buffs. The gear formula takes
game potency; a job model whose potencies are in other units says so (UNIT): Black Mage's include Enochian (x1.22,
blm.ENOCHIAN), every other job's are game potency. The check (--factors, `measured`): every uploader whose stats FFLogs
logs (CombatantInfo: our groups' reports and the benchmark clears), at capped gear, their plain hits against the stats'
prediction times that unit: 2026-10-23, Black Mage 1.216 / 1.22, the other measured jobs 0.99-1.02 (one to six
uploaders each, weapon damage inferred), none for Bard, Dragoon, Pictomancer and Ninja.

The spread: the standard deviation of a pull's 0:00-2:00 damage from crit and direct-hit rolls alone (not the +-5%
damage roll, not procs), at the set's rates. The rotation's hits are recorded one by one in a replay (Acc: s.dmg keeps
its increments): a hit of plain potency b at damage K per potency varies by b^2 K^2 v, v the variance of crit x direct
hit (crit rate p at x c, direct hit q at x1.25):

  normal hits, autos, DoT ticks   v = (1 + p(c^2 - 1))(1 + 0.5625 q) - ((1 + p(c - 1))(1 + 0.25 q))^2
  sure crits (Monk, Samurai)      v = c^2 x 0.0625 q (1 - q): only the direct hit rolls
  sure critical direct hits       0 (Machinist's tools, Pictomancer's hammers, Starfall)
  Wildfire (Machinist's DoT)      0 (it neither crits nor direct-hits)

The models book a DoT at application, so its share counts as ticks of the job's tick potency. Own crit and direct-hit
buffs (Devilment, Battle Voice, Battle Litany) are priced into the hits' potency at expected value; their extra
spread under the buff is left out (it's small: a fifth of the rates on a fifth of the hits).

Proc luck (DRAWN: Monk, Bard, Dancer, Red Mage, the job models that draw their procs, engine.DRAW): the same rotation
played SEEDS times under drawn procs by a player who re-plans 20 s ahead before every step (montecarlo.draws), each
draw's hits recorded as above (record(draw=seed)) and priced at the set; and once with nothing drawn, which the draws
are measured against (what the 20 s horizon costs on its own is no luck). The sweep's width matters (REPLAN): at 300
a quarter of Red Mage's draws lost 3.1% to a pruned line (the melee combo pushed past 2:00) and the undrawn replay
itself moved -0.8% (Monk) to +1.3% (Red Mage, at 1000); at 3000 it is within 0.2% of the plan for Monk, Dancer and
Red Mage, and Bard's -0.9% is the horizon's (the same at 300). Re-planning over the whole phase instead (as a real
player, scored to 2:00) moved Red Mage's burst past 2:00 from some draws' mana: luck of the cut, not of the procs. A Monk weaponskill's crit opens a chakra, so
under draws it is booked as a sure crit or a plain hit (no crit; its direct hit still rolls) and its crit luck comes
with the chakra's. The band (lo / hi) is the p16-p84 of the draws, each spread by its own crit and direct-hit SD (a
mixture of normals): as many pulls as one SD either side, but lopsided, as proc luck is. Other jobs: the ceiling +- sd.
The draws are cached in .cache/procs/ (delete it after a job model changes).

The whole phase (`full`, 0:00-7:29): bis.py --combined's own rotation replayed at its set, nothing
searched. Its damage is also split over the scorecard's phases (`phases`) and, through the last one, by the second (`tail`,
for kills before or after the rotation's end): the same rotation replayed with every hit, swing and tick from the cut on
left out (record_to), as FFLogs' table over 0:00 to the cut counts them. Its band is crit and direct-hit luck alone for
every job: drawing the procs over the whole phase would take the four DRAWN jobs hours.
"""
import argparse, hashlib, itertools, json, math, statistics as st, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path[:0] = [str(HERE), str(ROOT / "tools" / "rotation"), str(ROOT / "tools" / "scorecard")]
import bis, gear                                     # noqa: E402
from gear import Stats                               # noqa: E402

CACHE = HERE / ".cache"
OUT = CACHE / "bis_site.json"
CI = CACHE / "ci"
PROCS = CACHE / "procs"
UNIT = {"blm": "ENOCHIAN"}     # a job model whose potencies include a multiplier the game applies on top of potency
DRAWN = ("mnk", "brd", "dnc", "rdm")    # job models that draw their random procs (engine.DRAW: montecarlo.py)
SEEDS = 400
REPLAN = (20.0, 3000)          # the player under drawn procs: re-plans this many seconds ahead, at this sweep width
BAND = (st.NormalDist().cdf(-1), st.NormalDist().cdf(1))     # the band: as much of the pulls as one SD either side
_seq = itertools.count()


class Acc(float):
    """A running total that keeps its increments as a persistent chain (earlier chain, sequence number, amount): a
    state's copies share it and each child extends it on its own."""

    def __new__(cls, v, log=None):
        o = super().__new__(cls, v)
        o.log = log
        return o

    def __add__(self, x):
        return Acc(float(self) + x, (self.log, next(_seq), x))

    def __sub__(self, x):
        return Acc(float(self) - x, (self.log, next(_seq), -x))


class Auto(float):
    """Auto-attack potency: its products stay tagged, so a damage increment made of it is known for an auto-attack."""

    def __mul__(self, o):
        return Auto(float(self) * o)

    __rmul__ = __mul__


def _log(a):
    out, node = [], getattr(a, "log", None)
    while node:
        node, seq, x = node
        out.append((seq, x))
    return out[::-1]


def _tick(job):
    """The job model's DoT tick potency at its speed (dot_tick; 0: its DoT share neither crits nor direct-hits,
    Machinist's Wildfire)."""
    if job.__name__.endswith("mch"): return 0.0
    f = getattr(job, "dot_tick", None)
    if f is None: return None
    base = getattr(job, "DOT_BASE", None)
    return st.mean(f(n) for n in base) if isinstance(base, dict) else f()


def split_to(job, fight, s, entries, at):
    """polish.split for the steps that start before `at` s: what follows may no longer be legal (a Bard's song stops
    giving Repertoire at the cut) and has no hit before it. A step's note may differ at the cut too (it reads the gauge
    after the step), so there the same actions at the same times are enough."""
    import polish
    act = lambda es: [e[:2] for e in es]
    steps, states, i = [], [s], 0
    while i < len(entries) and max(states[-1].t, entries[i][0]) < at:
        kids = polish._kids(job, fight, states[-1])
        found = [k for k in kids if k[1] == entries[i:i + len(k[1])]] or [k for k in kids if act(k[1]) == act(entries[i:i + len(k[1])])]
        if not found:     # the step runs over the cut, and what it does after it has changed: what it does before counts
            before = lambda es: act(e for e in es if e[0] < at)
            found = [k for k in kids if before(k[1]) == before(entries[i:])]
            if not found: raise ValueError(f"can't replay the rotation to {at:.1f} s at {entries[i]}")
            return steps + [found[0][0]], states + [found[0][2]]
        pick, j = found[0], i + len(found[0][1])
        if len(found) > 1 and j < len(entries):     # as polish.split: the child the next entries can follow from
            pick = next((k for k in found if any(act(g) == act(entries[j:j + len(g)]) for _, g, _ in polish._kids(job, fight, k[2]))), pick)
        steps.append(pick[0]); states.append(pick[2]); i += len(pick[1])
    return steps, states


def record(jobkey, hist, speed, params, until, draw=None, to=None):
    """The rotation's hits over 0:00-`until`, replayed at the speed factor and rates: {kind: (sum, sum of squares)},
    kinds normal, auto, sure, dot (dot's squares as ticks of the model's tick potency) and plain (a hit known not to
    crit: Monk's weaponskills with procs drawn). `draw`: replayed with the procs drawn from this seed (a history
    montecarlo.play played with it). `to`: only the steps that start before it (record_to, which also cuts their hits)."""
    dps = bis._rot()
    import polish
    job = dps.JOBS[jobkey][0]
    fight = dps.site_fight(job, until)[1]
    copies = []
    with bis.configured(job, speed, params):
        keep = {k: getattr(job, k) for k in ("AUTO", "SURE_W", "STAR_W") if hasattr(job, k)}
        copy = job.State.copy

        def capture(s):
            c = copy(s); copies.append(c); return c
        try:
            if "AUTO" in keep: job.AUTO = Auto(job.AUTO)
            for k in ("SURE_W", "STAR_W"):
                if k in keep: setattr(job, k, 1.0)     # final() then adds nothing for the sure crits' weight
            s = job.State.initial(fight)
            for k in ("dmg", "dotp", "critp", "plainp"):
                if hasattr(s, k): setattr(s, k, Acc(getattr(s, k)))
            dps.engine.DRAW = draw
            steps, states = polish.split(job, fight, s, hist) if to is None else split_to(job, fight, s, hist, to)
            job.State.copy = capture
            del copies[:]
            total = job.final(states[-1], fight)       # the swings and ticks to the window's end, on a copy
        finally:
            dps.engine.DRAW = None
            job.State.copy = copy
            for k, v in keep.items(): setattr(job, k, v)
    last = copies[-1] if copies else states[-1]
    dmg = [(q, x) for q, x in _log(total) if x]
    paired, kind = set(), {}
    for chan, name in (("dotp", "dot"), ("critp", "sure"), ("plainp", "plain")):
        for q, x in _log(getattr(last, chan, None)):
            if not x: continue
            m = next((i for i, (q2, x2) in enumerate(dmg) if i not in paired and abs(q2 - q) <= 6 and x2 == x), None)
            if m is not None: paired.add(m); kind[m] = name
    out = {k: [0.0, 0.0] for k in ("normal", "auto", "sure", "dot", "plain")}
    tick = _tick(job)
    for i, (q, x) in enumerate(dmg):
        k = kind.get(i) or ("auto" if isinstance(x, Auto) else "normal")
        out[k][0] += x
        out[k][1] += x * x if k != "dot" else math.copysign(abs(x) * min(abs(x), tick if tick is not None else abs(x)), x)
    if abs(sum(v[0] for v in out.values()) - float(total)) > 1e-6 * max(1.0, abs(float(total))):
        raise ValueError(f"{jobkey}: recorded hits {sum(v[0] for v in out.values()):,.1f} != final {float(total):,.1f}")
    return {k: tuple(v) for k, v in out.items()}


class Until(float):
    """The fight's end (its value, which the models' choices near the end read) at which nothing counts from `at` on:
    every hit, swing and tick a model books is checked as `t < fight.until` first, and that comparison asks this one."""

    def __new__(cls, v, at):
        o = super().__new__(cls, v)
        o.at = at
        return o

    def __gt__(self, t):
        return t < self.at


def phase_ends(until):
    """[(phase, from, to)]: the scorecard's phase windows as a kill at `until` plays them, the last one to the kill."""
    from scorecard import WINDOWS
    return [(n, a, b if n != WINDOWS[-1][0] else until) for n, a, b in WINDOWS]


def record_to(jobkey, hist, speed, params, at):
    """The whole-phase rotation's hits up to `at` s, as FFLogs' table over 0:00-`at` would count them ({kind: (sum, sum
    of squares)}, see record): the rotation replayed as planned for the whole phase, with every hit, swing and DoT tick
    from `at` on left out."""
    dps = bis._rot()
    job = dps.JOBS[jobkey][0]
    fight = dps.site_fight(job, dps.FULL)[1]
    keep, full = fight.until, float(fight.until)
    if at >= full: return record(jobkey, hist, speed, params, dps.FULL)
    try:
        fight.until = Until(full, at)
        return record(jobkey, hist, speed, params, dps.FULL, to=at)
    finally: fight.until = keep


def spread(job, s, rec):
    """Standard deviation of the window's damage (in the gear model's units) from crit and direct-hit rolls."""
    p, c, q = s.crit_rate, s.crit_dmg, s.dh_rate
    ec, ec2, ed, ed2 = 1 + p * (c - 1), 1 + p * (c * c - 1), 1 + 0.25 * q, 1 + 0.5625 * q
    v_hit = ec2 * ed2 - (ec * ed) ** 2
    v_sure = 0.0 if job in bis.SURE_DH else c * c * (ed2 - ed * ed)
    base = s.main_multi * s.det_multi * s.wd_multi
    k = dict(normal=s.trait * base, auto=base * s.dot_multi, sure=s.trait * base, dot=s.trait * base,   # a DoT's speed
             plain=s.trait * base)                  # bonus is in its potency already: the models' dot_tick
    v = dict(normal=v_hit, auto=v_hit, sure=v_sure, dot=0.0 if job in bis.PLAIN_DOT else v_hit, plain=ed2 - ed * ed)
    return math.sqrt(sum(k[x] ** 2 * v[x] * max(rec[x][1], 0.0) for x in rec))


def worth(job, s, rec):
    """The window's expected damage (the gear model's units) from the recorded hits: bis.value, plus the plain hits
    (no crit, the direct hit expected)."""
    plain = rec.get("plain", (0.0,))[0]
    return (bis.value(job, s, bis.Mix(*(rec[k][0] for k in ("normal", "dot", "sure", "auto"))))
            + s.trait * plain * s.main_multi * s.det_multi * s.wd_multi * (1 + 0.25 * s.dh_rate))


# ---------------------------------------------------------------------------------------------------- proc luck

def draws(jobkey, hist, setting, speed, params, until, seeds=SEEDS, log=print):
    """The rotation played under drawn procs by a player who re-plans (montecarlo.draws, REPLAN), each draw's hits
    over 0:00-`until` recorded: {ev: record() of the same player with nothing drawn, runs: [record() per draw]},
    cached in .cache/procs/ by everything it depends on but the job model (delete it after a model change, as
    .cache/rot)."""
    key = json.dumps([jobkey, hist, list(setting), speed, sorted(params.items()), until, seeds, REPLAN])
    f = PROCS / f"{jobkey}_{hashlib.sha1(key.encode()).hexdigest()[:16]}.json"
    if f.exists(): return json.loads(f.read_text(encoding="utf-8"))
    dps = bis._rot()
    import montecarlo
    job = dps.JOBS[jobkey][0]
    fight = dps.site_fight(job, until)[1]
    t0 = time.time()
    d = montecarlo.draws(jobkey, fight, hist, setting, speed, params, seeds, REPLAN)
    t1 = time.time()
    rec = lambda h, seed: record(jobkey, [tuple(x) for x in h], speed, params, until, seed)
    out = dict(ev=rec(d["ev"][4], None), runs=[rec(r[4], i) for i, r in enumerate(d["runs"], 1)])
    log(f"  {seeds} draws re-planned {REPLAN[0]:.0f} s ahead in {t1 - t0:.0f} s, recorded in {time.time() - t1:.0f} s")
    PROCS.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(out), encoding="utf-8")
    return out


def quantile(parts, p):
    """The p-quantile of an equal mixture of normals [(mean, sd)]."""
    lo, hi = min(m - 8 * s for m, s in parts), max(m + 8 * s for m, s in parts)
    dists = [st.NormalDist(m, max(s, 1e-9)) for m, s in parts]
    for _ in range(60):
        x = (lo + hi) / 2
        if sum(d.cdf(x) for d in dists) / len(dists) < p: lo = x
        else: hi = x
    return (lo + hi) / 2


# ------------------------------------------------------------------------------------------------- per-job factor

def factor(jobkey):
    """The game's damage per model potency over per game potency: the job model's own unit (UNIT), else 1."""
    job = bis._rot().JOBS[jobkey][0]
    return getattr(job, UNIT[jobkey]) if jobkey in UNIT else 1.0


def _ci(code, fight):
    """A pull's CombatantInfo and players, fetched once into .cache/ci/."""
    f = CI / f"{code}_{fight}.json"
    if not f.exists():
        import fflogs
        CI.mkdir(parents=True, exist_ok=True)
        q = '''query($c:String!,$f:[Int]!){reportData{report(code:$c){
          ci:events(fightIDs:$f,dataType:CombatantInfo,limit:100){data}
          ma:masterData{actors(type:"Player"){id name subType}}}}}'''
        try:
            r = fflogs.gql(q, {"c": code, "f": [fight]})["reportData"]["report"]
        except Exception as e:     # an archived report refuses its events
            r = {"error": str(e)[:200]}
        f.write_text(json.dumps(r), encoding="utf-8")
    return json.loads(f.read_text(encoding="utf-8"))


def uploaders():
    """[(source, report code, fight, player, job name, stats)] for every logged stat sheet: one pull of each of our groups'
    reports (the scorecard's caches) and every benchmark kill."""
    sc = ROOT / "tools" / "scorecard"
    pulls = []
    for f in sorted((sc / ".cache").glob("report_*.json")):
        rep = json.loads(f.read_text(encoding="utf-8"))
        ids = [x["id"] for x in rep.get("fights", []) if x.get("difficulty")]
        if ids: pulls.append(("ours", rep["code"], ids[-1]))
    pulls += [("clears", k["code"], k["fight"]) for k in json.loads((sc / "benchmark.json").read_text(encoding="utf-8"))["kills"]]
    out = []
    for src, code, fight in pulls:
        r = _ci(code, fight)
        actors = {a["id"]: a for a in (r.get("ma") or {}).get("actors", [])}
        for e in (r.get("ci") or {}).get("data", []):
            a = actors.get(e.get("sourceID"))
            if a and "criticalHit" in e: out.append((src, code, fight, a["name"], a["subType"], e))
    return out


def measured(jobkey, log=lambda m: None):
    """The check on `factor`: the job's measured damage per potency over the gear model's prediction, each uploader at
    capped gear (their logged main stat and determination, the weapon synced to 660 or a 665 one), their plain hits
    over 0:00-2:00 (calibrate.plain_hits, median, as dps.py's k), the median over uploaders. (ratio, uploaders);
    (None, 0) without one."""
    import calibrate, logs
    dps = bis._rot()
    job, name = dps.JOBS[jobkey]
    J = jobkey.upper()
    calibrate.use(jobkey)
    main_key = {"int": "intelligence", "dex": "dexterity", "str": "strength"}[gear.JOBS[J][0]]
    mod = gear.DB["jobs"][J][gear.JOBS[J][0]]
    # the main stat of every slot at the 660 cap (a level-100 weapon synced): with no clan bonus, and +3 and a 665 weapon
    slots = ("head", "body", "gloves", "legs", "feet", "ears", "neck", "wrists", "ring", "ring", "weapon")
    full = sum(gear.cap(gear.JOBS[J][0], x, 660, None) for x in slots) + gear.fl(gear.MAIN * mod / 100)
    capped, wd665 = gear.fl(full * 1.05) - 6, gear.fl((full + 3) * 1.05) + 4
    pools = {}
    ratios = []
    for src, code, fight, player, jn, e in uploaders():
        if jn != name or e[main_key] < capped: continue
        if src not in pools: pools[src] = logs.ours(name) if src == "ours" else logs.clears(name)
        ps = [p for p in pools[src] if p["name"] == player and p["code"] == code and (src == "ours" or p["fight"] == fight)]
        hits = [h for p in ps for h in calibrate.plain_hits(p, dps.WINDOW + 5)]
        if len(hits) < 10: continue
        k = st.median(v / m for _, _, v, m in hits)
        main, det = e[main_key], e["determination"]
        wd = 132 if main >= wd665 else 131
        pred = ((math.trunc(gear.AP_MOD * (main - gear.MAIN) / gear.MAIN) + 100) / 100
                * (1000 + gear.fl(140 * (det - gear.MAIN) / gear.DIV)) / 1000
                * gear.fl(gear.MAIN * mod / 1000 + wd) / 100 * gear.JOBS[J][2])
        ratios.append(k / pred)
        log(f"    {src:<6} {player:<20} {len(ps)} pulls  main {main}  det {det}  k {k:.2f}  predicted {pred:.2f}  {k / pred:.4f}")
    return (st.median(ratios), len(ratios)) if ratios else (None, 0)


# -------------------------------------------------------------------------------------------------------- export

POT_S, POT_RECAST, POT_FROM = 30, 270, -2    # s: a tincture's length and recast; the first one goes up to 2 s before the pull


def tinctures(damage, until, gain):
    """Where two tinctures add the most to a rotation as it stands, searching nothing: ([when], what they add).
    damage[t]: its damage from the pull to second t. Each adds `gain` of what is dealt in its 30 s. The rotation isn't
    moved around them, so this is a little low; it is also what the clears do (one at the pull, one after Athena's
    return, where they use any)."""
    at = lambda t: damage[min(max(t, 0), until)]
    worth_at = {t: gain * (at(t + POT_S) - at(t)) for t in range(POT_FROM, until)}
    best = max(((a, b) for a in worth_at for b in range(a + POT_RECAST, until)), key=lambda x: worth_at[x[0]] + worth_at[x[1]])
    return list(best), sum(worth_at[t] for t in best)


def full_ceiling(jobkey, log=print):
    """The job's ceiling over the whole phase, for the site's whole-P1 chart: the combined optimum's rotation at its set
    (nDPS over 0:00-7:29; lo / hi: crit and direct-hit luck alone, one standard deviation), its
    nDPS in each phase, and `tail`: its damage from the last phase's start to each second after it. `pots`: what two
    tinctures add to it (`ndps`) and when they go (`at`), for the chart of whole kills; nothing else here has them."""
    dps = bis._rot()
    b = json.loads((CACHE / f"bis_{jobkey}.json").read_text(encoding="utf-8"))
    J, speed, params = jobkey.upper(), b["speed"], b["params"]
    s = Stats(J, b["totals"], {k: tuple(v) for k, v in b["foodBonus"].items()})
    hist, f, T = bis.rotation(jobkey, speed, params), factor(jobkey), dps.FULL
    to = lambda at: f * worth(J, s, record_to(jobkey, hist, speed, params, at)) if at else 0.0
    rec = record(jobkey, hist, speed, params, T)
    ceiling, sd = f * worth(J, s, rec) / T, f * spread(J, s, rec) / T
    phases = [dict(name=n, start=lo, end=hi, ndps=round((to(hi) - to(lo)) / (hi - lo))) for n, lo, hi in phase_ends(T)]
    last = phases[-1]["start"]
    log(f"{J}: ceiling 0:00-{T // 60}:{T % 60:02d} {ceiling:,.0f} nDPS, crit / direct-hit luck +-{sd:,.0f} ({sd / ceiling:.2%}); "
        f"by phase " + " ".join(f"{p['ndps']:,}" for p in phases))
    from scorecard import POT
    when, more = tinctures([to(t) for t in range(T + 1)], T, 1 / (1 - POT["dps"]) - 1)
    log(f"     two tinctures at {', '.join(str(t) for t in when)} s: +{more / T:,.0f} nDPS ({more / T / ceiling:.2%})")
    return dict(ceiling=round(ceiling), sd=round(sd), lo=round(ceiling - sd), hi=round(ceiling + sd), window=T, phases=phases,
                pots=dict(at=when, ndps=round(more / T)),
                tail=[[t, round(to(t) - to(last))] for t in range(math.ceil(last), T + 1)])


def job_ceiling(jobkey, seeds=SEEDS, log=print):
    """The site's entry for a job: its 0:00-2:00 ceiling with the combined optimum's set (nDPS), the band luck spreads
    it over (lo / hi: crit and direct hit, and a job's drawn procs; sd: crit and direct hit alone, one standard
    deviation), the set and how it was made."""
    dps = bis._rot()
    b = json.loads((CACHE / f"bis_{jobkey}.json").read_text(encoding="utf-8"))
    J, W = jobkey.upper(), dps.WINDOW
    s = Stats(J, b["totals"], {k: tuple(v) for k, v in b["foodBonus"].items()})
    hist = bis.rotation(jobkey, b["speed"], b["params"], until=W, with_setting=jobkey in DRAWN)
    if jobkey in DRAWN: hist, setting = hist
    rec = record(jobkey, hist, b["speed"], b["params"], W)
    m = bis.Mix(*(rec[k][0] for k in ("normal", "dot", "sure", "auto")))
    f = factor(jobkey)
    ceiling = f * bis.value(J, s, m) / W
    sd = f * spread(J, s, rec) / W
    lo, hi, procs = ceiling - sd, ceiling + sd, None
    log(f"{J}: tier {'/'.join(f'{x:.2f}' for x in b['tier'])}, {m}; potency unit x{f:.2f}; "
        f"ceiling 0:00-2:00 {ceiling:,.0f} nDPS, crit / direct-hit luck +-{sd:,.0f} ({sd / ceiling:.2%}) one SD")
    if jobkey in DRAWN:
        d = draws(jobkey, hist, setting, b["speed"], b["params"], W, seeds, log)
        # each draw against the same player with nothing drawn (what the horizon costs is no luck), at the ceiling
        ev = worth(J, s, d["ev"])
        to = ceiling / ev
        parts = [(worth(J, s, r) * to, spread(J, s, r) * to) for r in d["runs"]]
        lo, hi = (quantile(parts, p) for p in BAND)
        r = sorted(x / ceiling - 1 for x, _ in parts)
        q = lambda p: r[min(len(r) - 1, int(p * len(r)))]
        procs = dict(seeds=len(r), replan=REPLAN[0], mean=round(st.mean(r), 5), p16=round(q(BAND[0]), 5),
                     p84=round(q(BAND[1]), 5), horizon=round(ev / bis.value(J, s, m) - 1, 5))
        log(f"  procs drawn: mean {procs['mean']:+.2%}, p16 {procs['p16']:+.2%}, p84 {procs['p84']:+.2%} (the player's "
            f"{REPLAN[0]:.0f} s horizon alone {procs['horizon']:+.2%}); with crit / direct hit "
            f"{lo:,.0f}-{hi:,.0f} ({lo / ceiling - 1:+.2%} / {hi / ceiling - 1:+.2%})")
    return dict(ceiling=round(ceiling), sd=round(sd), lo=round(lo), hi=round(hi), procs=procs, gcd=b["tier"][0],
                hasted=b["tier"][1] if len(b["tier"]) > 1 else None,
                crit_rate=s.crit_rate, crit_dmg=s.crit_dmg, dh_rate=s.dh_rate, potency=round(m.total), unit=f,
                food=b["food"], gear=b["gear"], window=W, full=full_ceiling(jobkey, log))


def tier_of(job, speed):
    """The GCD tier a rotation searched at this speed factor plays (bis.tier_speed's inverse)."""
    h, pm = gear.JOBS[job][3], round(speed * 1000)
    gcd = lambda x: gear.fl(gear.fl(pm * 2.5) * (100 - x) / 1000) / 100
    return (gcd(h),) + ((gcd(h + bis.BUFF_HASTE[job]),) if job in bis.BUFF_HASTE else ())


def row_sets(jobkey, log=print):
    """The site's rotations (dps.py --site) in DPS with the best set of each one's GCD tier: the gear model's set for the
    rotation's own mix (bis.solve), then the rotation's hits valued with it, over the whole phase and over its 0:00-2:00
    rotation. Writes dps, dps_lo / dps_hi (crit and direct-hit luck, one SD) and ceiling_2min into rotations.json in
    place of the median of our players' conversions (marked gear="set"), with the set's food and stats. Needs the
    histories dps.py --site saved (site_hists.json)."""
    dps = bis._rot()
    jm, name = dps.JOBS[jobkey]
    J, f = jobkey.upper(), factor(jobkey)
    hists = json.loads(dps.HIST_FILE.read_text(encoding="utf-8")).get(name, {}) if dps.HIST_FILE.exists() else {}
    rots = json.loads(dps.ROT_FILE.read_text(encoding="utf-8"))
    done = 0
    for key, x in rots[name]["rotations"].items():
        h = hists.get(key)
        if not h:
            log(f"  {name} {key}: no history saved (dps.py --site again), kept as it was"); continue
        params = {"CRIT": h["crit"]} if h["crit"] is not None and hasattr(jm, "CRIT") else {}
        speed, t = h["speed"], tier_of(J, h["speed"])
        full, w120 = [tuple(e) for e in h["full"]], [tuple(e) for e in h["w120"]]
        m = bis.mix(jobkey, full, speed, params)
        cands, sol = bis.solve(J, lambda _: m, [t], log=lambda _: None)
        if t not in sol:
            log(f"  {name} {key}: no set reaches the tier {t}, kept as it was"); continue
        _, fname, food, pick = sol[t]
        s = Stats(J, bis._total(cands, pick), food)
        rec, rec2 = record(jobkey, full, speed, params, dps.FULL), record(jobkey, w120, speed, params, dps.WINDOW)
        nd, sd = f * worth(J, s, rec) / dps.FULL, f * spread(J, s, rec) / dps.FULL
        x.update(dps=round(nd), dps_lo=round(nd - sd), dps_hi=round(nd + sd), ceiling_2min=round(f * worth(J, s, rec2) / dps.WINDOW),
                 gear="set", set=dict(tier=list(t), food=fname, crit_rate=round(s.crit_rate, 3), dh_rate=round(s.dh_rate, 3),
                                      det=round(s.det_multi, 3)))
        done += 1
        log(f"  {name} {key}: tier {t}, {fname}: {nd:,.0f} nDPS over 0:00-{dps.FULL // 60}:{dps.FULL % 60:02d} (+-{sd:,.0f}), "
            f"{x['ceiling_2min']:,} over 0:00-2:00")
    rots = {**json.loads(dps.ROT_FILE.read_text(encoding="utf-8")), name: rots[name]}   # another job's run may have saved meanwhile
    dps.ROT_FILE.write_text(json.dumps(rots, indent=1, ensure_ascii=False))
    log(f"{name}: {done} of {len(rots[name]['rotations'])} rotations converted with their tier's best set")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--job", help="only this job (default: every job with a bis_<job>.json)")
    ap.add_argument("--factors", action="store_true", help="check each job's potency unit against its uploaders' damage")
    ap.add_argument("--full", action="store_true", help="only the whole phase's ceiling, added to the saved 0:00-2:00 ones")
    ap.add_argument("--rows", action="store_true", help="only the site's rotations (dps.py --site) in DPS with each GCD tier's best set")
    ap.add_argument("--seeds", type=int, default=SEEDS, help=f"draws of the procs for {', '.join(DRAWN)} (default {SEEDS})")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    dps = bis._rot()
    keys = [a.job] if a.job else [k for k in dps.JOBS if (CACHE / f"bis_{k}.json").exists()]
    if a.rows:
        for k in [a.job] if a.job else [k for k in dps.JOBS]: row_sets(k)
    elif a.factors:
        for k in [a.job] if a.job else dps.JOBS:
            m, n = measured(k, print)
            f = factor(k)
            print(f"{k}: potency unit x{f:.2f}; measured " + (f"x{m:.4f} over {n} uploaders, {m / f - 1:+.2%}" if m else "-: no uploader"))
    else:
        saved = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
        for k in keys:
            if a.full: saved[dps.JOBS[k][1]]["full"] = full_ceiling(k)
            else: saved[dps.JOBS[k][1]] = job_ceiling(k, a.seeds)
        OUT.write_text(json.dumps(saved, indent=1), encoding="utf-8")
        print(f"saved {len(keys)} jobs to {OUT}")
