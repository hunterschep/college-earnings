from s3_sync import MAX_PATHS, invalidation_paths, plan


def test_uploads_new_and_changed_files_only():
    local = {"index.html": "a", "new.html": "b", "same.css": "c"}
    remote = {"index.html": "old", "same.css": "c"}
    assert plan(local, remote) == (["index.html", "new.html"], [])


def test_deletes_removed_pages_but_keeps_old_hashed_assets():
    local = {"index.html": "a"}
    remote = {
        "index.html": "a",
        "gone/index.html": "x",
        "_astro/old.js": "y",
        "fonts/old.woff2": "z",
    }
    assert plan(local, remote) == ([], ["gone/index.html"])


def test_clears_only_changed_files_from_the_cache():
    assert invalidation_paths(["index.html", "a/index.html", "_astro/new.js"], ["gone/index.html"]) == [
        "/index.html*",
        "/a/index.html*",
        "/gone/index.html*",
    ]
    assert invalidation_paths(["_astro/new.js"], []) == []


def test_clears_everything_when_many_files_change():
    many = [f"p{i}/index.html" for i in range(MAX_PATHS + 1)]
    assert invalidation_paths(many, []) == ["/*"]
