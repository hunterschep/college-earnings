"""ce-pipeline: build site data from a College Scorecard release."""

import argparse
import time
from pathlib import Path

import duckdb

from . import clean, export, ingest, metrics, validate

ROOT = Path(__file__).resolve().parents[3]


def build(fos_csv: Path, inst_csv: Path, out_dir: Path, meta: dict, check_counts: bool = True) -> list[str]:
    con = duckdb.connect()
    clean.load(con, fos_csv, inst_csv)
    similar = metrics.compute(con)
    report = validate.run(con, check_counts=check_counts)
    counts = export.write(con, out_dir, similar, {**meta, "validation": report})
    return [*report, f"wrote {counts} to {out_dir}"]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release", help="release id from releases.toml (default: newest)")
    parser.add_argument("--raw", type=Path, default=ROOT / "data" / "raw")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "build")
    args = parser.parse_args()

    start = time.time()
    release = ingest.prepare(ROOT / "pipeline" / "releases.toml", args.raw, args.release)
    meta = {"release": release.id, "fosReleased": release.fos_released, "instReleased": release.inst_released}
    for line in build(release.fos_csv, release.inst_csv, args.out, meta):
        print(line)
    print(f"done in {time.time() - start:.1f}s")


if __name__ == "__main__":
    main()
