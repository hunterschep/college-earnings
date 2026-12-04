"""ce-logos: download each college's website icon into data/logos/{unitid}.png.

Icons come from Google's favicon service, keyed by the college's own domain from the
Scorecard. When that only has a small icon, the college's own homepage is read for a
touch icon or a large favicon. Colleges still without one get a square mark from
Wikimedia, found by IPEDS id (the Scorecard's UNITID): the icon or logo on Wikidata, the
image in its English Wikipedia infobox, or its seal. A college with no mark of at least
MIN_SIZE pixels gets none, and the site shows its initials instead, as it does for marks
that would not show on a white tile.
Files are resized to SIZE pixels and served from the site,
so visitors never contact a third party. Run after a new release; existing files are
kept unless --refresh is given.
"""

import argparse
import hashlib
import io
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
SOURCE = "https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url={url}"
SIZE = 64
MIN_SIZE = 48
WIKIDATA = "https://www.wikidata.org/w/api.php"
WIKIPEDIA = "https://en.wikipedia.org/w/api.php"
# Renders any Commons or Wikipedia file, SVG included, as a PNG of the given width.
FILE = "https://en.wikipedia.org/wiki/Special:FilePath/{name}?width=192"


def domain_url(url: str) -> str:
    """Scorecard URLs come with or without a scheme and with paths; keep the host, over https."""
    parsed = urllib.parse.urlparse(url if "://" in url else f"https://{url}")
    return f"https://{parsed.netloc or parsed.path.split('/')[0]}"


def get(url: str, limit: int = 2_000_000) -> bytes | None:
    """The response body, or None when the resource is missing or forbidden. Rate limits
    (429) are waited out with a few retries."""
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; ce-logos)"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                return response.read(limit)
        except urllib.error.HTTPError as e:
            if e.code in (403, 404, 410):
                return None
            if e.code != 429 or attempt == 3:
                raise
            time.sleep(10 * (attempt + 1))
    return None


def fetch(url: str) -> bytes | None:
    return get(SOURCE.format(url=urllib.parse.quote(domain_url(url), safe="")))


LINK = re.compile(r"<link\b[^>]*>", re.I)
ATTR = re.compile(r'(\w+)\s*=\s*["\']([^"\']*)["\']')


def site_icons(url: str) -> list[str]:
    """Large icon URLs the college's homepage declares, best first, plus the conventional
    /apple-touch-icon.png."""
    base = domain_url(url)
    page = get(base, 500_000)
    found: list[tuple[int, str]] = []
    for tag in LINK.findall(page.decode("utf-8", "ignore") if page else ""):
        attrs = {k.lower(): v for k, v in ATTR.findall(tag)}
        rel, href = attrs.get("rel", "").lower(), attrs.get("href", "")
        if "icon" not in rel or not href or href.endswith(".svg"):
            continue
        size = max((int(n) for n in re.findall(r"(\d+)x\d+", attrs.get("sizes", ""))), default=180 if "apple" in rel else 0)
        if size >= MIN_SIZE:
            found.append((size, urllib.parse.urljoin(base + "/", href)))
    return [u for _, u in sorted(found, reverse=True)] + [f"{base}/apple-touch-icon.png"]


def find_icon(url: str) -> bytes | None:
    """The first usable icon: Google's, then the college's own large icons."""
    data = fetch(url)
    icon = to_icon(data) if data else None
    if icon:
        return icon
    for candidate in site_icons(url):
        try:
            data = get(candidate)
            icon = to_icon(data) if data else None
        except (OSError, ValueError, urllib.error.URLError):
            continue  # a broken or non-image link; try the next one
        if icon:
            return icon
    return None


def wiki_api(url: str, **params: str) -> dict:
    return json.loads(get(f"{url}?{urllib.parse.urlencode({**params, 'format': 'json'})}") or b"{}")


def wikimedia_marks(unitids: list[int]) -> dict[int, list[str]]:
    """File names of each college's square marks on Wikimedia, best first: Wikidata's icon
    and logo, the English Wikipedia infobox image, then the seal. Colleges are matched by
    IPEDS id (Wikidata property P1771), never by name."""
    entities: dict = {}
    for i in range(0, len(unitids), 25):
        ids = "|".join(f"P1771={u}" for u in unitids[i : i + 25])
        hits = wiki_api(WIKIDATA, action="query", list="search", srlimit="50", srsearch=f"haswbstatement:{ids}")
        qids = [h["title"] for h in hits.get("query", {}).get("search", [])]
        if qids:
            found = wiki_api(WIKIDATA, action="wbgetentities", ids="|".join(qids), props="claims|sitelinks", sitefilter="enwiki")
            entities.update(found.get("entities", {}))

    def claims(entity: dict, prop: str) -> list[str]:
        values = (c["mainsnak"].get("datavalue", {}).get("value") for c in entity.get("claims", {}).get(prop, []))
        return [v for v in values if isinstance(v, str)]

    by_title: dict[str, int] = {}
    marks: dict[int, list[str]] = {}
    for entity in entities.values():
        for unitid in claims(entity, "P1771"):
            if unitid.isdigit() and int(unitid) in unitids:
                marks[int(unitid)] = claims(entity, "P8972") + claims(entity, "P154")
                if title := entity.get("sitelinks", {}).get("enwiki", {}).get("title"):
                    by_title[title] = int(unitid)
                marks[int(unitid)] += ["seal:" + n for n in claims(entity, "P158")]

    titles = list(by_title)
    for i in range(0, len(titles), 20):
        pages = wiki_api(
            WIKIPEDIA, action="query", prop="pageimages", piprop="name", redirects="1", titles="|".join(titles[i : i + 20])
        )
        query = pages.get("query", {})
        renamed = {r["to"]: r["from"] for r in query.get("redirects", []) + query.get("normalized", [])}
        for page in query.get("pages", {}).values():
            title = page.get("title", "")
            title = renamed.get(title, title)
            title = renamed.get(title, title)
            if "pageimage" in page and title in by_title:
                marks[by_title[title]].append(page["pageimage"])
    # Seals go last: detailed, but better than initials.
    return {u: sorted(names, key=lambda n: n.startswith("seal:")) for u, names in marks.items()}


def find_mark(names: list[str]) -> bytes | None:
    """The first of a college's Wikimedia files that makes a usable square mark."""
    for name in names:
        data = get(FILE.format(name=urllib.parse.quote(name.removeprefix("seal:").replace(" ", "_"))))
        mark = to_mark(data) if data else None
        if mark:
            return mark
    return None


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


def to_mark(data: bytes) -> bytes | None:
    """A Wikimedia logo or seal as a square icon, or None for wide wordmarks and photos.
    Marks sit on white or transparent backgrounds, so an image whose corners are colored
    is a photograph (Wikipedia infoboxes often show the campus)."""
    image = Image.open(io.BytesIO(data)).convert("RGBA")
    w, h = image.size
    if max(w, h) > 1.35 * min(w, h) or min(w, h) < MIN_SIZE:
        return None
    corners = [image.getpixel(xy) for xy in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))]
    if any(a > 32 and min(r, g, b) < 235 for r, g, b, a in corners):
        return None
    square = Image.new("RGBA", (max(w, h),) * 2, (0, 0, 0, 0))
    square.alpha_composite(image, ((max(w, h) - w) // 2, (max(w, h) - h) // 2))
    out = io.BytesIO()
    square.save(out, "PNG")
    return to_icon(out.getvalue())


def drop_shared(out: Path, schools: list[dict]) -> int:
    """Delete icons shared by three or more colleges whose names have nothing in common:
    a site builder's default icon rather than a brand. Campuses of one system or merged
    colleges keep theirs. Returns how many were deleted."""
    names = {s["id"]: s["name"] for s in schools}
    groups: dict[str, list[Path]] = defaultdict(list)
    for path in out.glob("*.png"):
        groups[hashlib.sha256(path.read_bytes()).hexdigest()].append(path)
    dropped = 0
    for paths in groups.values():
        first_words = Counter(names.get(int(p.stem), "").split(" ")[0] for p in paths)
        if len(paths) >= 3 and first_words.most_common(1)[0][1] == 1:
            for path in paths:
                path.unlink()
            dropped += len(paths)
    return dropped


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
            icon = find_icon(school["url"])
        except (OSError, ValueError, urllib.error.URLError) as e:
            return f"error {school['id']} {school['url']}: {e}"
        target = args.out / f"{school['id']}.png"
        if icon is None:
            target.unlink(missing_ok=True)
            return "none"
        target.write_bytes(icon)
        return "ok"

    with ThreadPoolExecutor(max_workers=16) as pool:
        results = list(pool.map(work, todo))
    dropped = drop_shared(args.out, schools)

    # Wikimedia for colleges whose sites have no usable icon. Few at a time: its API is shared.
    missing = [s["id"] for s in todo if not (args.out / f"{s['id']}.png").exists()]
    marks = wikimedia_marks(missing)

    def work_wiki(unitid: int) -> bool:
        mark = find_mark(marks[unitid])
        if mark:
            (args.out / f"{unitid}.png").write_bytes(mark)
        return mark is not None

    with ThreadPoolExecutor(max_workers=4) as pool:
        from_wiki = sum(pool.map(work_wiki, list(marks)))
    errors = [r for r in results if r.startswith("error")]
    for line in errors[:20]:
        print(line)
    print(
        f"{len(schools)} colleges with websites, {len(todo)} checked: "
        f"{results.count('ok')} icons saved, {results.count('none')} without a usable icon, {len(errors)} errors, "
        f"{dropped} shared by unrelated colleges removed, {from_wiki} marks from Wikimedia. "
        f"{len(list(args.out.glob('*.png')))} icons in {args.out}"
    )


if __name__ == "__main__":
    main()
