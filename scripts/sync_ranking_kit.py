"""Refresh the publisher's ranking documentation, schemas and preview data."""

import argparse
import io
import json
import re
import stat
import sys
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from zipfile import ZipFile

URL = "https://dbd-dev.shena.dev/ranking/website-kit.zip"
DEST = Path(__file__).resolve().parents[1] / "docs/ranking-kit"
MAX_DOWNLOAD = 5 * 1024 * 1024
MAX_EXPANDED = 20 * 1024 * 1024


def download():
    request = Request(URL, headers={"User-Agent": "dbd-arena-web/ranking-kit-sync"})
    with urlopen(request, timeout=30) as response:
        data = response.read(MAX_DOWNLOAD + 1)
    if len(data) > MAX_DOWNLOAD:
        raise ValueError("Ranking kit exceeds 5 MiB")
    return data


def safe_path(name):
    if not isinstance(name, str) or not all(
        re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9_.-]*", part) and not part.endswith(".")
        for part in name.split("/")
    ):
        raise ValueError(f"Invalid kit path {name!r}")
    return PurePosixPath(name)


def unpack(data, stage):
    documents = {}
    with ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        if len(entries) > 1000 or sum(e.file_size for e in entries) > MAX_EXPANDED:
            raise ValueError("Too many files or expanded kit exceeds 20 MiB")
        seen = set()
        for entry in entries:
            path = safe_path(entry.filename.removesuffix("/"))
            mode = stat.S_IFMT(entry.external_attr >> 16)
            if mode not in (0, stat.S_IFDIR if entry.is_dir() else stat.S_IFREG):
                raise ValueError(f"Unexpected file type for {path}")
            if entry.is_dir():
                continue
            key = str(path).lower()
            if key in seen or path.suffix not in (".json", ".md"):
                raise ValueError(f"Duplicate or unsupported file {path}")
            seen.add(key)
            content = archive.read(entry)
            text = content.decode("utf-8")
            if not text.strip():
                raise ValueError(f"Empty file {path}")
            if path.suffix == ".json":
                documents[path] = json.loads(text)
                if not isinstance(documents[path], dict):
                    raise ValueError(f"Expected JSON object in {path}")
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)

    for name in ("ranking-website-integration.md", "ranking-system-data-schema.md",
                 "examples/README.md"):
        if not (stage / name).is_file():
            raise ValueError(f"Missing {name}")

    # Follow publisher-supplied paths, including past seasons. Publication IDs
    # need not match directory names.
    def load(path, kind):
        doc = documents[path]
        version = doc["schema_version" if kind == "snapshot" else f"{kind}_version"]
        schema = PurePosixPath(f"schemas/ranking-{kind}-{version}.schema.json")
        if schema not in documents:
            raise ValueError(f"Missing {schema}")
        return doc

    index = PurePosixPath("examples/ranking/index.json")
    publications = load(index, "index")["publications"]
    if not isinstance(publications, list) or not publications:
        raise ValueError("Expected at least one preview publication")
    for publication in publications:
        path = index.parent / safe_path(publication["manifest_path"])
        manifest = load(path, "manifest")
        for season in [manifest, *manifest["past_seasons"]]:
            snapshot = load(path.parent / safe_path(season["snapshot_path"]), "snapshot")
            if snapshot["schema_version"] != season["snapshot_schema_version"]:
                raise ValueError(f"Snapshot version mismatch in {path}")


def files(root):
    if root.is_symlink() or (root.exists() and not root.is_dir()):
        raise ValueError(f"Expected a directory at {root}")
    result = {}
    for path in root.rglob("*"):
        if path.is_symlink():
            raise ValueError(f"Unexpected symlink at {path}")
        if path.is_file():
            result[path.relative_to(root)] = path.read_bytes()
    return result


def sync(dest, check):
    data = download()
    with TemporaryDirectory(dir=dest.parent) as temp:
        stage = Path(temp) / "new"
        unpack(data, stage)
        old, new = files(dest), files(stage)
        if old == new:
            print("Ranking kit is up to date.")
            return 0

        print(f"Ranking kit changes from [the publisher]({URL})\n")
        for label, paths in (
            ("Added", new.keys() - old.keys()),
            ("Changed", {p for p in old.keys() & new.keys() if old[p] != new[p]}),
            ("Removed", old.keys() - new.keys()),
        ):
            for path in sorted(paths):
                print(f"- {label} `{path}`")
        if check:
            return 1

        # Keep both renames on the same filesystem and roll back a failed swap.
        backup = Path(temp) / "previous"
        if dest.exists():
            dest.rename(backup)
        try:
            stage.rename(dest)
        except BaseException:
            if backup.exists():
                backup.rename(dest)
            raise
        return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Exit 1 on changes without installing")
    try:
        sys.exit(sync(DEST, parser.parse_args().check))
    except Exception as error:
        print(f"Ranking kit sync failed ({type(error).__name__}) {error}", file=sys.stderr)
        sys.exit(2)
