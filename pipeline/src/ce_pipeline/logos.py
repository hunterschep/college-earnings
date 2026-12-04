"""ce-logos: download each college's website icon into data/logos/{unitid}.png.

Icons come from Google's favicon service, keyed by the college's own domain from the
Scorecard. A college with no icon of at least MIN_SIZE pixels gets none, and the site
shows its initials instead, as it does for icons that would not show on a white tile.
Files are resized to SIZE pixels and served from the site,
so visitors never contact a third party. Run after a new release; existing files are
kept unless --refresh is given.
"""

import argparse
import io
import json
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SOURCE = "https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url={url}"
SIZE = 64
MIN_SIZE = 48


def domain_url(url: str) -> str:
    """Scorecard URLs come with or without a scheme and with paths; keep scheme and host."""
    parsed = urllib.parse.urlparse(url if "://" in url else f"https://{url}")
    return f"https://{parsed.netloc or parsed.path.split('/')[0]}"


def fetch(url: str) -> bytes | None:
    request = urllib.request.Request(SOURCE.format(url=urllib.parse.quote(domain_url(url), safe="")), headers={"User-Agent": "ce-logos"})
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.read()
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def visible_on_white(image: Image.Image) -> bool:
    """False for icons that would vanish on the white tile: nearly empty, or white artwork."""
    pixels = [p for p in image.getdata() if p[3] > 128]
    if len(pixels) < image.width * image.height * 0.06:
        return False
    light = sum(1 for r, g, b, _ in pixels if min(r, g, b) > 225)
    return light < len(pixels) * 0.85


def to_icon(data: bytes) -> bytes | None:
    """Square RGBA PNG at SIZE pixels, or None when the source is too small to look sharp
    or would not show on a white tile."""
    image = Image.open(io.BytesIO(data))
    if min(image.size) < MIN_SIZE:
        return None
    image = image.convert("RGBA").resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    if not visible_on_white(image):
        return None
    out = io.BytesIO()
    image.save(out, "PNG", optimize=True)
    return out.getvalue()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--schools", type=Path, default=ROOT / "data" / "build" / "schools.json")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "logos")
    parser.add_argument("--refresh", action="store_true", help="download again even when a file exists")
    args = parser.parse_args()

    args.out.mkdir(parents=True, exist_ok=True)
    schools = [s for s in json.loads(args.schools.read_text()) if s["url"]]
    todo = [s for s in schools if args.refresh or not (args.out / f"{s['id']}.png").exists()]

    def work(school: dict) -> str:
        try:
            data = fetch(school["url"])
            icon = to_icon(data) if data else None
        except (OSError, urllib.error.URLError) as e:
            return f"error {school['id']} {school['url']}: {e}"
        target = args.out / f"{school['id']}.png"
        if icon is None:
            target.unlink(missing_ok=True)
            return "none"
        target.write_bytes(icon)
        return "ok"

    with ThreadPoolExecutor(max_workers=16) as pool:
        results = list(pool.map(work, todo))
    errors = [r for r in results if r.startswith("error")]
    for line in errors[:20]:
        print(line)
    print(
        f"{len(schools)} colleges with websites, {len(todo)} checked: "
        f"{results.count('ok')} icons saved, {results.count('none')} without a usable icon, {len(errors)} errors. "
        f"{len(list(args.out.glob('*.png')))} icons in {args.out}"
    )


if __name__ == "__main__":
    main()
