"""Upload a built site to S3, sending only files whose content changed.

`aws s3 sync` compares size and modified time, and every build rewrites every file, so
it re-uploads all 60,000+ files (about 5 GB) each deploy. This compares each local
file's MD5 with the object's ETag instead (the bucket uses SSE-S3 and files are under
the multipart threshold, so the ETag is the MD5; a file over 8 MB would just be re-sent
each time), uploads what differs with the right
cache headers, and deletes objects the build no longer has (old hashed scripts and
fonts are kept for pages cached before the deploy).

    python3 scripts/s3_sync.py <build dir> <bucket> [--distribution ID]

With --distribution it then clears CloudFront's cache for just the files that changed,
or for everything when more than MAX_PATHS did, so a small deploy leaves the rest of
the site cached.

Uses the AWS CLI with the current AWS_PROFILE and AWS_REGION. Refuses to delete more
than MAX_DELETE_SHARE of the live objects unless --allow-mass-delete is given, so a
wrong or half-written build folder can't empty the site.
"""

import argparse
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

MAX_DELETE_SHARE = 0.1

# CloudFront gives 1,000 invalidation paths a month free; a wildcard counts as one.
MAX_PATHS = 100

# Old hashed scripts and fonts stay: a browser holding a page from before the deploy
# (cached up to five minutes) still loads the chunks that page names.
KEEP_PREFIXES = ("_astro/", "fonts/")

# Cache headers by path prefix; the first match wins.
CACHE_RULES = [
    ("_astro/", "public,max-age=31536000,immutable"),  # hashed, never change
    ("fonts/", "public,max-age=2592000"),
    (
        "404.html",
        "public,max-age=0,s-maxage=60",
    ),  # a 404 seen mid-deploy must not stick
    ("", "public,max-age=300,s-maxage=86400"),
]


def aws(*args: str) -> str:
    return subprocess.run(["aws", *args], check=True, capture_output=True, text=True).stdout


def remote_etags(bucket: str) -> dict[str, str]:
    """Every object's key and ETag; the CLI follows pagination itself."""
    out = aws(
        "s3api",
        "list-objects-v2",
        "--bucket",
        bucket,
        "--query",
        "Contents[].[Key,ETag]",
        "--output",
        "json",
    )
    return {key: etag.strip('"') for key, etag in json.loads(out) or []}


def local_md5s(root: Path) -> dict[str, str]:
    return {p.relative_to(root).as_posix(): hashlib.md5(p.read_bytes()).hexdigest() for p in root.rglob("*") if p.is_file()}


def upload(root: Path, bucket: str, keys: list[str]) -> None:
    """Stage each cache group's changed files as hard links and copy the group up."""
    left = set(keys)
    for prefix, cache in CACHE_RULES:
        group = sorted(k for k in left if k.startswith(prefix))
        left.difference_update(group)
        if not group:
            continue
        with tempfile.TemporaryDirectory() as tmp:
            for key in group:
                (Path(tmp) / key).parent.mkdir(parents=True, exist_ok=True)
                os.link(root / key, Path(tmp) / key)
            aws(
                "s3",
                "cp",
                tmp,
                f"s3://{bucket}",
                "--recursive",
                "--only-show-errors",
                "--cache-control",
                cache,
            )


def delete(bucket: str, keys: list[str]) -> None:
    for i in range(0, len(keys), 1000):
        batch = {"Objects": [{"Key": k} for k in keys[i : i + 1000]], "Quiet": True}
        aws("s3api", "delete-objects", "--bucket", bucket, "--delete", json.dumps(batch))


def plan(local: dict[str, str], remote: dict[str, str]) -> tuple[list[str], list[str]]:
    """Keys to upload (new or different content) and keys to delete (gone from the build)."""
    changed = sorted(k for k, md5 in local.items() if remote.get(k) != md5)
    removed = sorted(k for k in remote if k not in local and not k.startswith(KEEP_PREFIXES))
    return changed, removed


def invalidation_paths(changed: list[str], removed: list[str]) -> list[str]:
    """CloudFront paths to clear. The URL rewrite runs before the cache, so each object is
    cached under its own key; the trailing * covers query strings. New hashed assets were
    never cached, so they need nothing."""
    keys = [k for k in changed + removed if not k.startswith(KEEP_PREFIXES)]
    if len(keys) > MAX_PATHS:
        return ["/*"]
    return [f"/{k}*" for k in keys]


def invalidate(distribution: str, paths: list[str]) -> None:
    batch = {"Paths": {"Quantity": len(paths), "Items": paths}, "CallerReference": str(time.time())}
    out = aws("cloudfront", "create-invalidation", "--distribution-id", distribution, "--invalidation-batch", json.dumps(batch))
    what = "everything" if paths == ["/*"] else f"{len(paths)} path{'' if len(paths) == 1 else 's'}"
    print(f"cleared {what} from the CDN cache ({json.loads(out)['Invalidation']['Id']})")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("root", type=Path)
    parser.add_argument("bucket")
    parser.add_argument("--allow-mass-delete", action="store_true")
    parser.add_argument("--dry-run", action="store_true", help="report what would change, change nothing")
    parser.add_argument("--distribution", help="CloudFront distribution whose cache to clear for the changed files")
    args = parser.parse_args()

    local = local_md5s(args.root)
    if "index.html" not in local:
        sys.exit(f"{args.root} has no index.html; is it a finished build?")
    remote = remote_etags(args.bucket)
    changed, removed = plan(local, remote)
    if len(removed) > MAX_DELETE_SHARE * len(remote) and not args.allow_mass_delete:
        sys.exit(f"refusing to delete {len(removed)} of {len(remote)} objects; pass --allow-mass-delete if that is intended")

    print(
        f"{len(local)} files: {len(changed)} changed, {len(local) - len(changed)} unchanged, {len(removed)} to delete", flush=True
    )
    if args.dry_run:
        return
    if changed:
        upload(args.root, args.bucket, changed)
    if removed:
        delete(args.bucket, removed)
    paths = invalidation_paths(changed, removed)
    if args.distribution and paths:
        invalidate(args.distribution, paths)


if __name__ == "__main__":
    main()
