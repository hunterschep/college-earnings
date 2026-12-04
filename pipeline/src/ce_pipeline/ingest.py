"""Locate a Scorecard release, verify its zips and extract the CSVs."""

import hashlib
import tomllib
import zipfile
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Release:
    id: str
    fos_csv: Path
    inst_csv: Path
    fos_released: str
    inst_released: str


def load_manifest(path: Path) -> list[dict]:
    with path.open("rb") as f:
        releases = tomllib.load(f)["release"]
    if not releases:
        raise ValueError(f"{path} lists no releases")
    return releases


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _extract_csv(zip_path: Path, expected_sha: str, out_dir: Path) -> Path:
    if not zip_path.exists():
        raise FileNotFoundError(f"Missing {zip_path}. Download it from https://collegescorecard.ed.gov/data/")
    actual = _sha256(zip_path)
    if actual != expected_sha:
        raise ValueError(f"{zip_path.name}: sha256 {actual} does not match releases.toml")
    with zipfile.ZipFile(zip_path) as zf:
        names = [n for n in zf.namelist() if n.endswith(".csv") and not n.startswith("__MACOSX")]
        if len(names) != 1:
            raise ValueError(f"{zip_path.name}: expected one CSV, found {names}")
        target = out_dir / Path(names[0]).name
        if not target.exists():
            out_dir.mkdir(parents=True, exist_ok=True)
            with zf.open(names[0]) as src, target.open("wb") as dst:
                while chunk := src.read(1 << 20):
                    dst.write(chunk)
    return target


def prepare(manifest: Path, raw_dir: Path, release_id: str | None = None) -> Release:
    releases = load_manifest(manifest)
    entry = next((r for r in releases if r["id"] == release_id), None) if release_id else releases[-1]
    if entry is None:
        raise ValueError(f"Release {release_id!r} is not in {manifest}")
    out_dir = raw_dir / entry["id"]
    return Release(
        id=entry["id"],
        fos_csv=_extract_csv(raw_dir / entry["fos_zip"], entry["fos_sha256"], out_dir),
        inst_csv=_extract_csv(raw_dir / entry["inst_zip"], entry["inst_sha256"], out_dir),
        fos_released=entry["fos_released"],
        inst_released=entry["inst_released"],
    )
