import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch
from zipfile import BadZipFile, ZipFile

from scripts import sync_ranking_kit as kit


def archive(files):
    buffer = io.BytesIO()
    with ZipFile(buffer, "w") as z:
        for path, content in files.items():
            z.writestr(str(path), content)
    return buffer.getvalue()


class RankingKitTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.dest = Path(temp.name) / "kit"
        self.baseline = kit.files(kit.DEST)
        self.output = io.StringIO()
        self.assertEqual(self.run_sync(self.baseline), 0)
        self.output.truncate(0)
        self.output.seek(0)

    def run_sync(self, files, check=False):
        with patch.object(kit, "download", return_value=archive(files)), redirect_stdout(self.output):
            return kit.sync(self.dest, check)

    def test_repacked_kit_is_unchanged(self):
        before = self.dest.stat().st_ino
        self.assertEqual(self.run_sync(dict(reversed(self.baseline.items()))), 0)
        self.assertEqual(self.dest.stat().st_ino, before)
        self.assertIn("up to date", self.output.getvalue())

    def test_check_then_replace(self):
        (self.dest / "schemas/old.json").write_text("{}")
        updated = self.baseline | {Path("schemas/new.json"): b"{}",
                                   Path("examples/README.md"): b"New guide"}
        before = kit.files(self.dest)
        self.assertEqual(self.run_sync(updated, check=True), 1)
        self.assertEqual(kit.files(self.dest), before)
        report = self.output.getvalue()
        self.assertIn("Added `schemas/new.json`", report)
        self.assertIn("Changed `examples/README.md`", report)
        self.assertIn("Removed `schemas/old.json`", report)
        self.assertEqual(self.run_sync(updated), 0)
        self.assertEqual(kit.files(self.dest), updated)

    def test_invalid_updates_leave_previous_copy_intact(self):
        incomplete = self.baseline.copy()
        del incomplete[next(p for p in incomplete if "snapshots" in p.parts)]
        for files in (incomplete, self.baseline | {"../escape.md": "bad"},
                      self.baseline | {"schemas/broken.json": "{"}):
            with self.assertRaises((KeyError, ValueError)):
                self.run_sync(files)
            self.assertEqual(kit.files(self.dest), self.baseline)
        self.assertFalse((self.dest.parent / "escape.md").exists())

    def test_failed_install_restores_previous_copy(self):
        rename = Path.rename

        def fail_install(path, target):
            if path.name == "new":
                raise OSError("install failed")
            return rename(path, target)

        with patch.object(Path, "rename", fail_install), self.assertRaises(OSError):
            self.run_sync(self.baseline | {"schemas/new.json": "{}"})
        self.assertEqual(kit.files(self.dest), self.baseline)

    def test_download_failures_leave_previous_copy_intact(self):
        for response, error in ((TimeoutError(), TimeoutError), (b"broken zip", BadZipFile)):
            with patch.object(kit, "download", side_effect=[response]), self.assertRaises(error):
                kit.sync(self.dest, False)
            self.assertEqual(kit.files(self.dest), self.baseline)
