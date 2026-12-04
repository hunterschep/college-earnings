"""Derived metrics: peer ranks, field distributions, school ranks and similar schools.

Definitions live in site/src/pages/methodology.astro; keep the two in sync.
"""

import math

import duckdb

from .clean import YEARS
from .labels import carnegie

MIN_PEERS = 20  # fewest programs in a field before we show a percentile instead of only a rank
MIX_MIN_COVERAGE = 0.5  # share of a school's graduates that must have a peer percentile
MIX_MIN_PROGRAMS = 3  # fewest ranked programs before a school gets a mix-adjusted rank
QUANTILES = [i / 20 for i in range(21)]  # 0, 5, ..., 100th percentile of program medians
SIMILAR_COUNT = 6


def _pct_sql(rank: str, n: str) -> str:
    return f"case when {n} >= {MIN_PEERS} then cast(round(100.0 * ({n} - {rank}) / ({n} - 1)) as integer) end"


def program_ranks(con: duckdb.DuckDBPyConnection) -> None:
    """Rank each program among programs in the same field and credential, per year."""
    parts = []
    for y in YEARS:
        parts.append(f"""
            select unitid, cip, cred, {y} as year,
                rank() over w as r, count(*) over (partition by cip, cred) as n
            from programs where e{y} is not null
            window w as (partition by cip, cred order by e{y} desc)
        """)
    con.execute(f"create or replace table program_ranks as {' union all '.join(parts)}")
    con.execute("alter table program_ranks add column pct integer")
    con.execute(f"update program_ranks set pct = {_pct_sql('r', 'n')}")


def field_stats(con: duckdb.DuckDBPyConnection) -> None:
    """National figures and the spread of program medians for each field."""
    q = ", ".join(str(x) for x in QUANTILES)
    dist = []
    for y in YEARS:
        dist.append(f"""
            select cip, cred, {y} as year, count(e{y}) as n,
                quantile_cont(e{y}, [{q}]) as q,
                max(nat{y}_25) as nat25, max(nat{y}_50) as nat50, max(nat{y}_75) as nat75
            from programs group by cip, cred
        """)
    con.execute(f"create or replace table field_years as {' union all '.join(dist)}")
    con.execute("""
        create or replace table fields as
        select cip, cred, any_value(cip_name) as name, left(cip, 2) as family,
            count(*) filter (where coalesce(e1, e4, e5, e7) is not null) as programs,
            sum(grads) as grads
        from programs group by cip, cred
    """)


def school_metrics(con: duckdb.DuckDBPyConnection) -> None:
    """School rank on 5-year earnings and the major-mix adjusted rank."""
    con.execute(f"""
        create or replace table school_metrics as
        with included as (
            select s.id, s.e5 from schools s
            where coalesce(s.e1, s.e4, s.e5, s.e7, s.p10_50) is not null
               or exists (select 1 from programs p where p.unitid = s.id and coalesce(p.e1, p.e4, p.e5, p.e7) is not null)
               or exists (select 1 from programs p where list_contains(p.branches, s.id) and coalesce(p.e1, p.e4, p.e5, p.e7) is not null)
        ),
        ranked as (
            select id, rank() over (order by e5 desc) as r, count(*) over () as n
            from included where e5 is not null
        ),
        mix as (
            select p.unitid as id,
                sum(p.grads * r.pct) filter (where r.pct is not null) / nullif(sum(p.grads) filter (where r.pct is not null), 0) as mix_pct,
                sum(p.grads) filter (where r.pct is not null) / nullif(sum(p.grads), 0) as coverage,
                count(*) filter (where r.pct is not null) as ranked_programs
            from programs p
            left join program_ranks r on r.unitid = p.unitid and r.cip = p.cip and r.cred = p.cred and r.year = 5
            where p.cred = 3
            group by p.unitid
        )
        select i.id, ranked.r as rank5, ranked.n as rank5_of,
            {_pct_sql("ranked.r", "ranked.n")} as pct5,
            case when mix.coverage >= {MIX_MIN_COVERAGE} and mix.ranked_programs >= {MIX_MIN_PROGRAMS} then cast(round(mix.mix_pct) as integer) end as mix_pct,
            mix.coverage as mix_coverage
        from included i
        left join ranked using (id)
        left join mix using (id)
    """)
    con.execute("""
        create or replace table school_mix_ranks as
        select id, rank() over (order by mix_pct desc) as mix_rank, count(*) over () as mix_rank_of
        from school_metrics where mix_pct is not null
    """)


def similar_schools(con: duckdb.DuckDBPyConnection) -> dict[int, list[int]]:
    """Nearest schools in the same Carnegie peer group by selectivity, SAT, size and earnings."""
    rows = con.execute("""
        select s.id, s.ccbasic, s.admit, s.sat, s.size, s.e5
        from schools s join school_metrics m using (id)
    """).fetchall()
    feats = {}
    for id_, cc, admit, sat, size, e5 in rows:
        feats[id_] = (carnegie(cc)[0], [admit, sat, math.log(size) if size else None, math.log(e5) if e5 else None])

    # z-score each feature; missing values sit at the mean so they neither help nor hurt
    cols = list(zip(*(f[1] for f in feats.values()), strict=True))
    stats = []
    for col in cols:
        vals = [v for v in col if v is not None] or [0.0]
        mean = sum(vals) / len(vals)
        sd = math.sqrt(sum((v - mean) ** 2 for v in vals) / len(vals)) or 1.0
        stats.append((mean, sd))
    norm = {
        id_: (group, [((v if v is not None else m) - m) / sd for v, (m, sd) in zip(vec, stats, strict=True)])
        for id_, (group, vec) in feats.items()
    }

    by_group: dict[str, list[int]] = {}
    for id_, (group, _) in norm.items():
        by_group.setdefault(group, []).append(id_)

    result = {}
    for id_, (group, vec) in norm.items():
        peers = by_group[group] if len(by_group[group]) > SIMILAR_COUNT else list(norm)
        scored = sorted((sum((a - b) ** 2 for a, b in zip(vec, norm[o][1], strict=True)), o) for o in peers if o != id_)
        result[id_] = [o for _, o in scored[:SIMILAR_COUNT]]
    return result


def compute(con: duckdb.DuckDBPyConnection) -> dict[int, list[int]]:
    program_ranks(con)
    field_stats(con)
    school_metrics(con)
    return similar_schools(con)
