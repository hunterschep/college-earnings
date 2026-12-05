"""Write the JSON files the site reads (data/build/*.json)."""

import json
import re
from collections import Counter
from pathlib import Path

import duckdb

from .clean import YEARS
from .labels import CIP_FAMILIES, CONTROL, DEGREES, LOCALE, STATES, carnegie
from .metrics import MIN_PEERS, QUANTILES


def slugify(text: str) -> str:
    text = text.lower().replace("&", " and ").replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def field_id(cip: str, cred: int) -> str:
    """Bachelor's fields use the bare CIP code; other degrees append the credential level."""
    return cip if cred == 3 else f"{cip}-{cred}"


def _rows(con: duckdb.DuckDBPyConnection, sql: str) -> list[dict]:
    cur = con.execute(sql)
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, row, strict=True)) for row in cur.fetchall()]


def _int(v):
    return None if v is None else round(v)


def _share(v):
    return None if v is None else round(float(v), 4)


def _url(u: str | None) -> str | None:
    if not u:
        return None
    u = u.strip().rstrip("/")
    return u if u.startswith("http") else f"https://{u}"


def _fields(con) -> list[dict]:
    years = {}
    for r in _rows(con, "select * from field_years"):
        years.setdefault((r["cip"], r["cred"]), {})[r["year"]] = r
    out = []
    for f in _rows(con, "select * from fields order by cip, cred"):
        fy = years[(f["cip"], f["cred"])]
        year_list = []
        for y in YEARS:
            r = fy[y]
            q = [_int(v) for v in r["q"]] if r["n"] else None
            year_list.append(
                {
                    "year": y,
                    "n": r["n"],
                    "q": q,
                    "nat": [_int(r["nat25"]), _int(r["nat50"]), _int(r["nat75"])] if r["nat50"] else None,
                }
            )
        five = year_list[YEARS.index(5)]
        mid, lo, hi = QUANTILES.index(0.5), QUANTILES.index(0.25), QUANTILES.index(0.75)
        spread = round((five["q"][hi] - five["q"][lo]) / five["q"][mid], 3) if five["n"] >= MIN_PEERS and five["q"][mid] else None
        short, full = CIP_FAMILIES.get(f["family"], ("Other", "Other"))
        degree, suffix = DEGREES[f["cred"]]
        out.append(
            {
                "id": field_id(f["cip"], f["cred"]),
                "cip": f["cip"],
                "cred": f["cred"],
                "degree": degree,
                "slug": "-".join(x for x in (slugify(f["name"]), f["cip"][:2], f["cip"][2:], suffix) if x),
                "name": f["name"],
                "family": f["family"],
                "familyShort": short,
                "familyName": full,
                "programs": f["programs"],
                "grads": _int(f["grads"]),
                "years": year_list,
                "spread5": spread,
            }
        )
    return out


def _programs(con) -> list[dict]:
    ranks = {}
    for r in _rows(con, "select * from program_ranks"):
        ranks.setdefault((r["unitid"], r["cip"], r["cred"]), {})[r["year"]] = r
    out = []
    for p in _rows(con, "select * from programs where coalesce(e1, e4, e5, e7) is not null order by unitid, cred, cip"):
        rk = ranks.get((p["unitid"], p["cip"], p["cred"]), {})
        out.append(
            {
                "s": p["unitid"],
                "c": field_id(p["cip"], p["cred"]),
                "e": [_int(p[f"e{y}"]) for y in YEARS],
                "n": [_int(p[f"n{y}"]) for y in YEARS],
                "r": [rk[y]["r"] if y in rk else None for y in YEARS],
                "p": [rk[y]["pct"] if y in rk else None for y in YEARS],
                "debt": _int(p["debt"]),
                "grads": _int(p["grads"]),
                "pell": [_int(p["pell_e5"]), _int(p["nopell_e5"])],
                "sex": [_int(p["male_e5"]), _int(p["female_e5"])],
                "inState": _share(p["in_state5"]),
                "aboveHs": _share(p["above_hs5"]),
                "branches": sorted(p["branches"]),
            }
        )
    return out


def _schools(con, similar: dict[int, list[int]], programs: list[dict]) -> list[dict]:
    rows = _rows(
        con,
        """
        select s.*, m.rank5, m.rank5_of, m.pct5, m.mix_pct, m.mix_coverage, x.mix_rank, x.mix_rank_of
        from schools s join school_metrics m using (id) left join school_mix_ranks x using (id)
        order by s.name, s.id
    """,
    )
    own = Counter(p["s"] for p in programs)
    system = {}
    for p in programs:
        for b in p["branches"]:
            system.setdefault(b, Counter())[p["s"]] += 1
    # Display names are unique: a shared name gets its city, and a branch sharing its main
    # campus's name and city is marked as the branch.
    names = Counter(r["name"] for r in rows)
    places = Counter((r["name"], r["city"], r["state"]) for r in rows)

    def display(r: dict) -> str:
        if names[r["name"]] == 1:
            return r["name"]
        branch = places[(r["name"], r["city"], r["state"])] > 1 and r["id"] in system
        return f"{r['name']} ({r['city']}, {r['state']}{', branch campus' if branch else ''})"

    out = []
    for r in rows:
        group, label = carnegie(r["ccbasic"])
        out.append(
            {
                "id": r["id"],
                "slug": f"{slugify(r['name'])}-{r['id']}",
                "name": r["name"],
                "display": display(r),
                "aliases": [a.strip() for a in re.split(r"[|,;]", r["alias"] or "") if a.strip()],
                "city": r["city"],
                "state": r["state"],
                "stateName": STATES.get(r["state"], r["state"]),
                "url": _url(r["url"]),
                "lat": r["lat"],
                "lon": r["lon"],
                "control": CONTROL.get(r["control_code"]),
                "carnegie": label,
                "peerGroup": group,
                "locale": LOCALE.get(r["locale_code"]),
                "hbcu": r["hbcu"],
                "admit": _share(r["admit"]),
                "sat": _int(r["sat"]),
                "size": _int(r["size"]),
                "cost": _int(r["cost"]),
                "tuitionIn": _int(r["tuition_in"]),
                "tuitionOut": _int(r["tuition_out"]),
                "netPrice": _int(r["net_price"]),
                "netByIncome": [_int(r[f"net_inc{i}"]) for i in range(1, 6)],
                "debt": _int(r["debt"]),
                "completion": _share(r["completion"]),
                "retention": _share(r["retention"]),
                "pellShare": _share(r["pell_share"]),
                "firstGen": _share(r["first_gen"]),
                "famIncome": _int(r["fam_income"]),
                "women": _share(r["women"]),
                "race": {k: _share(r[f"r_{k}"]) for k in ("white", "black", "hispanic", "asian", "multi", "intl")},
                "earn": [_int(r[f"e{y}"]) for y in YEARS],
                "entry": [
                    {"years": p, "p25": _int(r[f"p{p}_25"]), "p50": _int(r[f"p{p}_50"]), "p75": _int(r[f"p{p}_75"])}
                    for p in (6, 8, 10)
                ],
                "aboveHs": [_share(r["above_hs_p6"]), _share(r["above_hs_p10"])],
                "pellE5": [_int(r["pell_e5"]), _int(r["nopell_e5"])],
                "rank5": r["rank5"],
                "rank5Of": r["rank5_of"],
                "pct5": r["pct5"],
                "mixPct": r["mix_pct"],
                "mixCoverage": _share(r["mix_coverage"]),
                "mixRank": r["mix_rank"],
                "mixRankOf": r["mix_rank_of"],
                "programCount": own[r["id"]],
                "system": system[r["id"]].most_common(1)[0][0] if r["id"] in system and not own[r["id"]] else None,
                "similar": similar.get(r["id"], []),
            }
        )
    return out


def write(con: duckdb.DuckDBPyConnection, out_dir: Path, similar: dict[int, list[int]], meta: dict) -> dict:
    out_dir.mkdir(parents=True, exist_ok=True)
    programs = _programs(con)
    schools = _schools(con, similar, programs)
    fields = _fields(con)
    known = {s["id"] for s in schools}
    programs = [p for p in programs if p["s"] in known]
    meta = {
        **meta,
        "years": list(YEARS),
        "minPeers": MIN_PEERS,
        "quantiles": QUANTILES,
        "counts": {"schools": len(schools), "programs": len(programs), "fields": len(fields)},
    }
    for name, data in (("schools", schools), ("fields", fields), ("programs", programs), ("meta", meta)):
        (out_dir / f"{name}.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))
    return meta["counts"]
