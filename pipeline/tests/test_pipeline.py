import csv
import json
from pathlib import Path

import duckdb
import pytest

from ce_pipeline import clean, metrics, validate
from ce_pipeline.cli import build
from ce_pipeline.export import slugify
from ce_pipeline.logos import domain_url, drop_shared, to_mark

YEARS = (1, 4, 5, 7)

INST_COLS = (
    "UNITID OPEID6 INSTNM ALIAS CITY STABBR INSTURL LATITUDE LONGITUDE CONTROL CCBASIC LOCALE HBCU MAIN "
    "HIGHDEG PREDDEG CURROPER ADM_RATE SAT_AVG UGDS COSTT4_A TUITIONFEE_IN TUITIONFEE_OUT NPT4_PUB NPT4_PRIV "
    + " ".join(f"NPT4{i}_PUB NPT4{i}_PRIV" for i in range(1, 6))
    + " GRAD_DEBT_MDN C150_4 RET_FT4 PCTPELL FIRST_GEN MD_FAMINC UGDS_WOMEN UGDS_WHITE UGDS_BLACK UGDS_HISP "
    "UGDS_ASIAN UGDS_2MOR UGDS_NRA MD_EARN_WNE_1YR MD_EARN_WNE_4YR MD_EARN_WNE_5YR MD_EARN_WNE_7YR "
    + " ".join(f"PCT25_EARN_WNE_P{p} MD_EARN_WNE_P{p} PCT75_EARN_WNE_P{p}" for p in (6, 8, 10))
    + " PCT90_EARN_WNE_P10 GT_THRESHOLD_P6 GT_THRESHOLD_P10 MD_EARN_PELL_WNE_5YR MD_EARN_NOPELL_WNE_5YR"
).split()

FOS_COLS = (
    "UNITID OPEID6 CIPCODE CIPDESC CREDLEV MAIN IPEDSCOUNT1 IPEDSCOUNT2 "
    + " ".join(f"EARN_MDN_{y}YR EARN_COUNT_WNE_{y}YR EARN_MDN_{y}YR_NAT EARN_P25_{y}YR_NAT EARN_P75_{y}YR_NAT" for y in YEARS)
    + " DEBT_ALL_STGP_EVAL_MDN EARN_PELL_WNE_MDN_5YR EARN_NOPELL_WNE_MDN_5YR EARN_MALE_WNE_MDN_5YR "
    "EARN_NOMALE_WNE_MDN_5YR EARN_IN_STATE_5YR EARN_GT_THRESHOLD_5YR"
).split()


def _write(path: Path, cols: list[str], rows: list[dict]) -> Path:
    with path.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for r in rows:
            w.writerow({c: r.get(c, "NULL") for c in cols})
    return path


def _school(unitid: int, opeid6: str, name: str, **kw) -> dict:
    return {
        "UNITID": unitid,
        "OPEID6": opeid6,
        "INSTNM": name,
        "CITY": "Town",
        "STABBR": "MA",
        "CONTROL": "2",
        "CCBASIC": "15",
        "LOCALE": "12",
        "HBCU": "0",
        "MAIN": "1",
        "HIGHDEG": "4",
        "PREDDEG": "3",
        "CURROPER": "1",
        "UGDS": "5000",
        "MD_EARN_WNE_5YR": str(60000 + unitid),
        **kw,
    }


def _program(unitid, opeid6: str, cip: str, e5, **kw) -> dict:
    row = {
        "UNITID": unitid,
        "OPEID6": opeid6,
        "CIPCODE": cip,
        "CIPDESC": "Computer Science.",
        "CREDLEV": "3",
        "MAIN": "1",
        "IPEDSCOUNT1": "10",
        "IPEDSCOUNT2": "10",
        "EARN_MDN_1YR": "PS",
        "EARN_MDN_4YR": "PS",
        "EARN_MDN_5YR": e5,
        "EARN_MDN_7YR": "PS",
        "EARN_MDN_5YR_NAT": "80000",
        "EARN_P25_5YR_NAT": "60000",
        "EARN_P75_5YR_NAT": "100000",
    }
    return {**row, **kw}


@pytest.fixture
def raw(tmp_path: Path) -> tuple[Path, Path]:
    schools = [_school(1000 + i, f"{i:06d}", f"School {i}") for i in range(25)]
    schools += [
        _school(1100, "000000", "School 0 Branch", MAIN="0"),
        _school(1200, "777777", "Closed College", CURROPER="0"),
        _school(1300, "888888", "Two Year College", HIGHDEG="2"),
    ]
    programs = [_program(1000 + i, f"{i:06d}", "1107", str(50000 + 1000 * i)) for i in range(25)]
    programs += [
        _program(1100, "000000", "1107", "50000", MAIN="0", IPEDSCOUNT1="4", IPEDSCOUNT2="6"),
        _program(1000, "000000", "2601", "40000", CIPDESC="Biology, General."),
        _program(1001, "000001", "2601", "45000", CIPDESC="Biology, General."),
        _program(1002, "000002", "2601", "PS", CIPDESC="Biology, General."),
        _program("NA", "999999", "1107", "90000"),
        _program(1200, "777777", "1107", "99000"),
        _program(1003, "000003", "2201", "120000", CIPDESC="Law.", CREDLEV="7"),
    ]
    return _write(tmp_path / "fos.csv", FOS_COLS, programs), _write(tmp_path / "inst.csv", INST_COLS, schools)


@pytest.fixture
def con(raw) -> duckdb.DuckDBPyConnection:
    c = duckdb.connect()
    clean.load(c, *raw)
    metrics.compute(c)
    return c


def test_only_operating_bachelors_schools(con):
    names = {r[0] for r in con.execute("select name from schools").fetchall()}
    assert "Closed College" not in names and "Two Year College" not in names
    assert "School 0 Branch" in names


def test_branch_campus_collapses_onto_main(con):
    rows = con.execute("select unitid, branches, grads from programs where opeid6 = '000000' and cip = '1107'").fetchall()
    assert rows == [(1000, [1100], 15.0)]  # (10 + 10 + 4 + 6) / 2 award years


def test_suppressed_and_missing_ids_drop_out(con):
    assert con.execute("select e5 from programs where unitid = 1002 and cip = '2601'").fetchone() == (None,)
    assert con.execute("select count(*) from programs_raw where unitid is null").fetchone() == (1,)


def test_percentiles_need_enough_peers(con):
    top = con.execute("select r, n, pct from program_ranks where unitid = 1024 and cip = '1107' and year = 5").fetchone()
    bottom = con.execute("select r, pct from program_ranks where unitid = 1000 and cip = '1107' and year = 5").fetchone()
    small = con.execute("select r, n, pct from program_ranks where unitid = 1001 and cip = '2601' and year = 5").fetchone()
    assert top == (1, 25, 100)
    assert bottom == (25, 0)
    assert small == (1, 2, None)  # two programs is too few for a percentile


def test_validation_catches_duplicates(con):
    assert validate.run(con, check_counts=False)
    con.execute("insert into schools select * from schools limit 1")
    with pytest.raises(ValueError, match="school ids are unique"):
        validate.run(con, check_counts=False)


def test_build_writes_site_files(raw, tmp_path):
    out = tmp_path / "build"
    build(*raw, out, {"release": "test"}, check_counts=False)
    schools = json.loads((out / "schools.json").read_text())
    programs = json.loads((out / "programs.json").read_text())
    fields = json.loads((out / "fields.json").read_text())
    branch = next(s for s in schools if s["id"] == 1100)
    assert branch["system"] == 1000 and branch["programCount"] == 0
    cs = next(f for f in fields if f["cip"] == "1107")
    assert cs["slug"] == "computer-science-11-07" and cs["familyShort"] == "Computer Science"
    assert cs["years"][2]["n"] == 25 and cs["years"][2]["nat"] == [60000, 80000, 100000]
    assert all(p["e"][2] is None or p["e"][2] > 0 for p in programs)
    law = next(f for f in fields if f["cip"] == "2201")
    assert law["id"] == "2201-7" and law["slug"] == "law-22-01-professional" and law["degree"] == "Professional"
    assert any(p["c"] == "2201-7" and p["s"] == 1003 for p in programs)


def test_slugify():
    assert slugify("Texas A & M University-College Station") == "texas-a-and-m-university-college-station"
    assert slugify("St. John's University") == "st-johns-university"


def test_domain_url_is_the_https_host():
    assert domain_url("www.bc.edu/admissions") == "https://www.bc.edu"
    assert domain_url("http://mit.edu/") == "https://mit.edu"


def test_drop_shared_removes_generic_icons_only(tmp_path):
    schools = [
        {"id": 1, "name": "Indiana University-Kokomo"},
        {"id": 2, "name": "Indiana University-Bloomington"},
        {"id": 3, "name": "Indiana University-Southeast"},
        {"id": 4, "name": "Bard College"},
        {"id": 5, "name": "Simon's Rock at Bard College"},
        {"id": 6, "name": "American Film Institute"},
        {"id": 7, "name": "Homestead Schools"},
        {"id": 8, "name": "Rabbinical College of Ohr"},
    ]
    for ids, data in (((1, 2, 3), b"system"), ((4, 5), b"merged"), ((6, 7, 8), b"default")):
        for i in ids:
            (tmp_path / f"{i}.png").write_bytes(data)
    assert drop_shared(tmp_path, schools) == 3
    assert sorted(int(p.stem) for p in tmp_path.glob("*.png")) == [1, 2, 3, 4, 5]


def _png(size: tuple[int, int], background: tuple[int, int, int, int], mark: bool = True) -> bytes:
    from io import BytesIO

    from PIL import Image, ImageDraw

    image = Image.new("RGBA", size, background)
    if mark:
        w, h = size
        ImageDraw.Draw(image).ellipse((w * 0.1, h * 0.1, w * 0.9, h * 0.9), fill=(120, 20, 30, 255))
    out = BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


def test_to_mark_keeps_seals_and_drops_wordmarks_and_photos():
    assert to_mark(_png((192, 192), (0, 0, 0, 0))) is not None  # seal on transparent
    assert to_mark(_png((192, 170), (255, 255, 255, 255))) is not None  # near-square logo on white
    assert to_mark(_png((192, 60), (255, 255, 255, 255))) is None  # wide wordmark
    assert to_mark(_png((192, 192), (90, 130, 60, 255))) is None  # photo: colored corners
