from s3_sync import plan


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
