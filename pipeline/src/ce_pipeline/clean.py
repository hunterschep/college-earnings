"""Load raw Scorecard CSVs into typed DuckDB tables.

Creates two tables:
  schools   one row per operating institution that grants bachelor's degrees or higher
  programs  one row per reporting unit (OPEID6) + 4-digit CIP + credential level,
            with branch campuses collapsed onto one representative campus
"""

from pathlib import Path

import duckdb

YEARS = (1, 4, 5, 7)  # years after completion reported in the Field of Study file
CREDENTIALS = (3, 5, 6, 7)  # bachelor's, master's, doctoral, first professional

MACROS = """
create or replace macro num(x) as try_cast(nullif(nullif(trim(x), 'PS'), 'NULL') as double);
create or replace macro money(x) as case when num(x) > 0 then num(x) end;
create or replace macro share(x) as case when num(x) between 0 and 1 then num(x) end;
"""


def _load_schools(con: duckdb.DuckDBPyConnection, inst_csv: Path) -> None:
    npt = ", ".join(
        f"money(case when CONTROL = '1' then NPT4{i}_PUB else NPT4{i}_PRIV end) as net_inc{i}" for i in range(1, 6)
    )
    con.execute(f"""
        create or replace table schools as
        select
            cast(UNITID as integer) as id,
            OPEID6 as opeid6,
            trim(INSTNM) as name,
            nullif(trim(ALIAS), '') as alias,
            trim(CITY) as city,
            STABBR as state,
            nullif(trim(INSTURL), '') as url,
            num(LATITUDE) as lat,
            num(LONGITUDE) as lon,
            CONTROL as control_code,
            try_cast(CCBASIC as integer) as ccbasic,
            left(LOCALE, 1) as locale_code,
            HBCU = '1' as hbcu,
            MAIN = '1' as main,
            try_cast(HIGHDEG as integer) as highdeg,
            try_cast(PREDDEG as integer) as preddeg,
            share(ADM_RATE) as admit,
            money(SAT_AVG) as sat,
            money(UGDS) as size,
            money(COSTT4_A) as cost,
            money(TUITIONFEE_IN) as tuition_in,
            money(TUITIONFEE_OUT) as tuition_out,
            money(case when CONTROL = '1' then NPT4_PUB else NPT4_PRIV end) as net_price,
            {npt},
            money(GRAD_DEBT_MDN) as debt,
            share(C150_4) as completion,
            share(RET_FT4) as retention,
            share(PCTPELL) as pell_share,
            share(FIRST_GEN) as first_gen,
            money(MD_FAMINC) as fam_income,
            share(UGDS_WOMEN) as women,
            share(UGDS_WHITE) as r_white, share(UGDS_BLACK) as r_black, share(UGDS_HISP) as r_hispanic,
            share(UGDS_ASIAN) as r_asian, share(UGDS_2MOR) as r_multi, share(UGDS_NRA) as r_intl,
            money(MD_EARN_WNE_1YR) as e1, money(MD_EARN_WNE_4YR) as e4,
            money(MD_EARN_WNE_5YR) as e5, money(MD_EARN_WNE_7YR) as e7,
            money(PCT25_EARN_WNE_P6) as p6_25, money(MD_EARN_WNE_P6) as p6_50, money(PCT75_EARN_WNE_P6) as p6_75,
            money(PCT25_EARN_WNE_P8) as p8_25, money(MD_EARN_WNE_P8) as p8_50, money(PCT75_EARN_WNE_P8) as p8_75,
            money(PCT25_EARN_WNE_P10) as p10_25, money(MD_EARN_WNE_P10) as p10_50, money(PCT75_EARN_WNE_P10) as p10_75,
            money(PCT90_EARN_WNE_P10) as p10_90,
            share(GT_THRESHOLD_P6) as above_hs_p6,
            share(GT_THRESHOLD_P10) as above_hs_p10,
            money(MD_EARN_PELL_WNE_5YR) as pell_e5,
            money(MD_EARN_NOPELL_WNE_5YR) as nopell_e5
        from read_csv('{inst_csv}', all_varchar = true)
        where CURROPER = '1' and try_cast(HIGHDEG as integer) >= 3
    """)


def _load_programs(con: duckdb.DuckDBPyConnection, fos_csv: Path) -> None:
    earn = ",\n".join(
        f"money(EARN_MDN_{y}YR) as e{y}, num(EARN_COUNT_WNE_{y}YR) as n{y}, "
        f"money(EARN_MDN_{y}YR_NAT) as nat{y}_50, money(EARN_P25_{y}YR_NAT) as nat{y}_25, "
        f"money(EARN_P75_{y}YR_NAT) as nat{y}_75"
        for y in YEARS
    )
    creds = ", ".join(f"'{c}'" for c in CREDENTIALS)
    con.execute(f"""
        create or replace table programs_raw as
        select
            try_cast(UNITID as integer) as unitid,
            OPEID6 as opeid6,
            CIPCODE as cip,
            regexp_replace(trim(CIPDESC), '\\.$', '') as cip_name,
            cast(CREDLEV as integer) as cred,
            MAIN = '1' as main,
            num(IPEDSCOUNT1) as grads1,
            num(IPEDSCOUNT2) as grads2,
            {earn},
            money(DEBT_ALL_STGP_EVAL_MDN) as debt,
            money(EARN_PELL_WNE_MDN_5YR) as pell_e5,
            money(EARN_NOPELL_WNE_MDN_5YR) as nopell_e5,
            money(EARN_MALE_WNE_MDN_5YR) as male_e5,
            money(EARN_NOMALE_WNE_MDN_5YR) as female_e5,
            share(EARN_IN_STATE_5YR) as in_state5,
            share(EARN_GT_THRESHOLD_5YR) as above_hs5
        from read_csv('{fos_csv}', all_varchar = true)
        where CREDLEV in ({creds})
    """)
    # Earnings are pooled per OPEID6, so branch campuses carry identical copies.
    # Keep one row per OPEID6 + CIP + credential on the main (or largest) campus that is a known school.
    con.execute("""
        create or replace table programs as
        with joined as (
            select p.*, coalesce(p.grads1, 0) + coalesce(p.grads2, 0) as grads_sum
            from programs_raw p join schools s on s.id = p.unitid
        ),
        ranked as (
            select *,
                row_number() over (partition by opeid6, cip, cred order by main desc, grads_sum desc, unitid) as rn,
                list(unitid) over (partition by opeid6, cip, cred) as campus_ids,
                sum(grads_sum) over (partition by opeid6, cip, cred) / 2.0 as grads
            from joined
        )
        select * exclude (rn, campus_ids, grads_sum, grads1, grads2),
            list_filter(campus_ids, lambda x: x <> unitid) as branches
        from ranked
        where rn = 1
    """)


def load(con: duckdb.DuckDBPyConnection, fos_csv: Path, inst_csv: Path) -> None:
    con.execute(MACROS)
    _load_schools(con, inst_csv)
    _load_programs(con, fos_csv)
