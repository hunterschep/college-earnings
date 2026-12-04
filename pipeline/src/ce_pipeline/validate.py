"""Checks the built tables. Hard failures stop the build; warnings go in the report."""

import duckdb

from .clean import YEARS

CHECKS = {
    "school ids are unique": "select count(*) - count(distinct id) from schools",
    "programs are unique per unit + field + credential": """
        select count(*) - count(distinct (opeid6, cip, cred)) from programs""",
    "no program sits on two units": "select count(*) - count(distinct (unitid, cip, cred)) from programs",
    "school 25th <= median <= 75th": "select " + " + ".join(
        f"(select count(*) from schools where p{p}_25 > p{p}_50 or p{p}_50 > p{p}_75)" for p in (6, 8, 10)
    ),
    "national 25th <= median <= 75th": "select " + " + ".join(
        f"(select count(*) from programs where nat{y}_25 > nat{y}_50 or nat{y}_50 > nat{y}_75)" for y in YEARS
    ),
    "percentiles within 0-100": "select count(*) from program_ranks where pct < 0 or pct > 100",
    "ranks within field size": "select count(*) from program_ranks where r < 1 or r > n",
    "branch copies have identical earnings": f"""
        select count(*) from (
            select opeid6, cip, cred from programs_raw
            group by opeid6, cip, cred
            having count(distinct ({', '.join(f'e{y}' for y in YEARS)})) > 1
        )""",
    "every program has a field": "select count(*) from programs p left join fields f using (cip, cred) where f.cip is null",
}

MINIMUMS = {
    "schools": ("select count(*) from school_metrics", 1500),
    "programs with earnings": ("select count(*) from programs where coalesce(e1, e4, e5, e7) is not null", 20000),
    "fields": ("select count(*) from fields", 250),
}

WARNINGS = {
    "schools with 90th percentile below 75th (10 yrs after entry)": (
        "select count(*) from schools where p10_90 < p10_75"
    ),
}


def _scalar(con: duckdb.DuckDBPyConnection, sql: str) -> int:
    row = con.execute(sql).fetchone()
    assert row is not None
    return row[0]


def run(con: duckdb.DuckDBPyConnection, check_counts: bool = True) -> list[str]:
    """check_counts=False skips the size minimums (for small test fixtures)."""
    failures, report = [], []
    for name, sql in CHECKS.items():
        bad = _scalar(con, sql)
        report.append(f"{'ok ' if bad == 0 else 'FAIL'} {name}: {bad}")
        if bad:
            failures.append(name)
    for name, (sql, minimum) in MINIMUMS.items() if check_counts else ():
        count = _scalar(con, sql)
        report.append(f"{'ok ' if count >= minimum else 'FAIL'} {name}: {count} (minimum {minimum})")
        if count < minimum:
            failures.append(name)
    for name, sql in WARNINGS.items():
        report.append(f"warn {name}: {_scalar(con, sql)}")
    if failures:
        raise ValueError("Validation failed:\n" + "\n".join(report))
    return report
