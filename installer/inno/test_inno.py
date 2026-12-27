"""Portable Inno packaging tests. No compiler, installer or desktop is executed."""
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import test_uat_package as fixtures
from verify import digest


class Inno(unittest.TestCase):
    def setUp(self):
        # Reuse UAT's synthetic SDK, DSH, release PE and probe with the real assembly/verification code.
        self.case = fixtures.Package()
        self.addCleanup(self.case.doCleanups)
        self.case.setUp()
        self.work = self.case.work
        self.root = self.work / "PaymentGo"

    def stage(self, arch="x64"):
        self.case.fixture(arch)
        build.uat_package.publish(self.case.args)
        self.files = fixtures.read_payload(self.case.output)
        for name, data in self.files.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        self.doc = json.loads(self.files["manifest.json"])
        self.args = SimpleNamespace(stage=self.root, arch=arch, manifest_sha256=digest(self.files["manifest.json"]),
                                    out=None, compiler=None, check_template=False, verify_only=True)

    def repin(self):
        raw = fixtures.encode(self.doc)
        (self.root / "manifest.json").write_bytes(raw)
        self.args.manifest_sha256 = digest(raw)

    def change(self, name, data):
        (self.root / name).write_bytes(data)
        self.doc["files"][name] = digest(data)
        self.repin()

    def test_same_verifier_for_arm64_and_architecture_mismatch(self):
        self.stage("arm64")
        result = build.run(self.args)
        self.assertEqual((result["mode"], result["arch"], result["files"]),
                         ("verified-stage", "arm64", len(self.files)))
        self.args.arch = "x64"
        with self.assertRaisesRegex(ValueError, "architecture"):
            build.run(self.args)

    def test_reject_legacy_stage_incomplete_manifest_and_bad_pin(self):
        self.stage()
        self.args.manifest_sha256 = "0" * 64
        with self.assertRaisesRegex(ValueError, "approved"):
            build.run(self.args)
        for key, value in (("format", True), ("version", "0.2.1"), ("flavor", "rehearsal"), ("files", {})):
            with self.subTest(field=key), patch.dict(self.doc, {key: value}):
                self.repin()
                with self.assertRaises(ValueError):
                    build.run(self.args)

    def test_changed_identity_in_rehashed_host_is_rejected(self):
        self.stage()
        exe = self.files["PaymentGo.exe"]
        self.change("PaymentGo.exe", exe[:-16] + b"test-a" + exe[-10:])
        desktop = {n: (self.root / n).read_bytes() for n in build.checks.DESKTOP - {"SHA256SUMS.txt"}}
        self.change("SHA256SUMS.txt", fixtures.sums(desktop))
        with self.assertRaisesRegex(ValueError, "test or private"):
            build.run(self.args)

    def test_entry_point_in_rehashed_metadata_is_checked(self):
        self.stage()
        self.change("metadata.json", fixtures.encode({**self.case.meta, "entryPoint": "PaymentGo.Test"}))
        desktop = {n: (self.root / n).read_bytes() for n in build.checks.DESKTOP - {"SHA256SUMS.txt"}}
        self.change("SHA256SUMS.txt", fixtures.sums(desktop))
        with self.assertRaisesRegex(ValueError, "metadata"):
            build.run(self.args)

    def test_modified_rehashed_runtime_still_fails_the_dsh_inventory(self):
        self.stage()
        name = "runtime/node_modules/@deepseek-ai/dsh/lib/bin.js"
        self.change(name, b"x" * len(self.files[name]))
        with self.assertRaisesRegex(ValueError, "DSH checksum"):
            build.run(self.args)

    def test_reject_unapproved_files_directories_hardlinks_and_missing_dll(self):
        self.stage()
        unexpected = self.root / "extra"
        unexpected.write_bytes(b"other")
        with self.assertRaisesRegex(ValueError, "unexpected file"):
            build.run(self.args)
        unexpected.unlink()
        unexpected.mkdir()
        with self.assertRaisesRegex(ValueError, "unexpected directory"):
            build.run(self.args)
        unexpected.rmdir()
        dll = self.root / "WebView2Loader.dll"
        os.link(dll, self.work / "linked")
        with self.assertRaisesRegex(ValueError, "links"):
            build.run(self.args)
        dll.unlink()
        with self.assertRaisesRegex(ValueError, "missing"):
            build.run(self.args)

    def test_reject_file_tampering_and_linked_directory(self):
        self.stage()
        path = self.root / "runtime/launch.mjs"
        path.write_bytes(b"modified")
        with self.assertRaisesRegex(ValueError, "differs"):
            build.run(self.args)
        path.write_bytes(self.files["runtime/launch.mjs"])
        try:
            (self.root / "other").symlink_to(self.work, target_is_directory=True)
        except OSError as error:
            self.skipTest("links unavailable: " + str(error))
        with self.assertRaisesRegex(ValueError, "links"):
            build.run(self.args)

    def test_forbidden_manifest_paths_never_reach_the_compiler(self):
        self.stage()
        for name in ("../bad", "runtime/CON.txt", "runtime/id.pfx", "runtime/{#bad}", 'runtime/a"b',
                     "runtime/bad\r\n", "runtime/host:stream"):
            with self.subTest(name=name), patch.dict(self.doc["files"], {name: "a" * 64}):
                self.repin()
                with self.assertRaisesRegex(ValueError, "unsafe"):
                    build.run(self.args)

    def test_only_frozen_files_are_listed_without_host_paths(self):
        self.stage()
        archive = self.work / "freeze.zip"
        expected, _ = build.freeze(self.root, "x64", self.args.manifest_sha256, archive)
        (self.root / "PaymentGo.exe").write_bytes(b"tampered after freeze")
        rows = build.file_entries(archive, expected, self.work)
        self.assertEqual(len(rows.splitlines()), len(self.files))
        self.assertNotIn(str(self.work), rows)
        self.assertNotIn("*", rows)
        for i, name in enumerate(sorted(self.files)):
            self.assertEqual((self.work / "payload" / f"{i:05d}.bin").read_bytes(), self.files[name])
        self.assertIn(r'DestDir: "{app}"; DestName: "PaymentGo.exe"', rows)
        self.assertIn(r'DestDir: "{app}\runtime"; DestName: "launch.mjs"', rows)

    def test_iscc7_preferred_across_roots_and_explicit_6_is_honored(self):
        roots = [self.work / "first", self.work / "second"]
        six, seven = [root / f"Inno Setup {v}" / "ISCC.exe" for root, v in zip(roots, (6, 7))]
        for path in (six, seven):
            path.parent.mkdir(parents=True)
            path.write_bytes(b"test")
        env = {"ProgramW6432": str(roots[0]), "ProgramFiles": str(roots[0]), "ProgramFiles(x86)": str(roots[1])}
        with patch.dict(os.environ, env), patch.object(build, "compiler_major", lambda f: int(f.parent.name[-1])):
            self.assertEqual(build.resolve_compiler(None), (seven, 7))
            self.assertEqual(build.resolve_compiler(six), (six, 6))
            seven.unlink()
            self.assertEqual(build.resolve_compiler(None), (six, 6))
            for path in (seven, Path("ISCC.exe"), self.work / "other.exe"):
                with self.assertRaises(ValueError):
                    build.resolve_compiler(path)
        with patch.object(build, "compiler_major", return_value=5), self.assertRaises(ValueError):
            build.resolve_compiler(six)

    def test_template_only_runs_both_architectures_without_outputs(self):
        checked = []

        def inspect(argv, cwd, check):
            self.assertTrue(check)
            self.assertIn("/O-", argv)
            self.assertEqual(argv[1], "/O" + str(cwd / "compiled"))
            self.assertEqual(digest((cwd / "BotGo.ico").read_bytes()), build.uat_package.ICON_SHA)
            checked.append((cwd / argv[-1]).read_text(encoding="utf-8-sig"))

        args = SimpleNamespace(verify_only=False, check_template=True, compiler=None)
        with patch.object(build, "resolve_compiler", return_value=("ISCC.exe", 7)), \
                patch.object(build.subprocess, "run", inspect):
            self.assertEqual(build.run(args)["mode"], "template-only")
        self.assertEqual(len(checked), 2)
        for arch, script in zip(build.checks.MACHINE, checked):
            self.assertIn(f'#define TargetArch "{arch}"', script)
            self.assertIn('PrivilegesRequired=lowest', script)
            self.assertIn('AppName=BotGo UAT', script)
            self.assertIn('AppVerName=BotGo UAT ', script)
            self.assertIn('SetupIconFile=BotGo.ico', script)
            self.assertIn('OutputBaseFilename=BotGo-UAT-Setup', script)
            self.assertIn(r'Name: "{userprograms}\BotGo UAT";', script)
            self.assertIn(r"Missing(ExpandConstant('{userprograms}\PaymentGo UAT.lnk'))", script)
            self.assertIn(r"Missing(ExpandConstant('{userprograms}\BotGo UAT.lnk'))", script)
            self.assertIn('if not ShortcutsAvailable then RaiseException(Previous)', script)
            self.assertIn('#define AppKey "PaymentGo.UAT.Inno.v1"', script)
            self.assertIn(r'#define InstallDir "{localappdata}\PaymentGo-UAT"', script)
            self.assertIn("Matches(Key, '', 'URL:BotGo UAT')", script)
            self.assertIn("RegWriteStringValue(HKCU, Pending, '', 'URL:BotGo UAT')", script)
            self.assertEqual(build.SETUP, 'BotGo-UAT-Setup.exe')
            self.assertIn('DiskSpanning=no', script)
            self.assertIn('AfterInstall: PublishProtocol', script)
            self.assertIn("Copy(ParamStr(I), 1, 2) = '--'", script)
            self.assertNotIn(build.MARKER, script)
            self.assertIn(r'"{#InstallDir}\PaymentGo.exe" --auth-callback "%1"', script)
            self.assertIn(r'Local\PaymentGo-UAT-Install-Interop', script)
            self.assertIn("if not Owns(Key) then Exit", script)
            self.assertIn("RenameKey(UserKey, Pending, 'paymentgo-uat')", script)
            self.assertNotIn("RegWriteStringValue(HKCU, Scheme", script)
            self.assertNotIn("RegDeleteKeyIncludingSubkeys", script)
            self.assertNotIn("[UninstallDelete]", script)

    def test_changed_icon_refuses_compiler_and_fresh_directory_remains_clean(self):
        (build.uat_package.ROOT / 'shell' / 'PaymentGo.ico').write_bytes(b'other')
        with patch.object(build.subprocess, 'run') as compiler:
            with self.assertRaisesRegex(ValueError, 'installer icon'):
                build.compile_iss(self.work, 'ISCC.exe', 'x64')
            compiler.assert_not_called()
        self.assertFalse((self.work / 'BotGo.ico').exists())

    def test_single_output_no_overwrite_no_split_files_and_no_output_in_stage(self):
        self.stage()
        out = self.work / "output"
        out.mkdir()
        self.args.verify_only = False
        self.args.out = self.root / "runtime"
        extra = True

        def simulate(argv, cwd, check):
            self.assertTrue(check)
            self.assertIn("/O+", argv)
            script = (cwd / argv[-1]).read_text(encoding="utf-8-sig")
            self.assertNotIn(build.MARKER, script)
            self.assertEqual(script.count("AfterInstall: PublishProtocol"), 1)
            self.assertEqual(script.count('Source: "payload'), len(self.files))
            self.assertNotIn("sample.bin", script)
            dest = cwd / "compiled"
            (dest / build.SETUP).write_bytes(fixtures.image(0x14C))
            if extra:
                (dest / "split.bin").write_bytes(b"extra")

        with patch.object(build, "resolve_compiler", return_value=("ISCC.exe", 6)), \
                patch.object(build.subprocess, "run", simulate):
            with self.assertRaisesRegex(ValueError, "outside"):
                build.run(self.args)
            self.args.out = out
            with self.assertRaisesRegex(ValueError, "one nonempty"):
                build.run(self.args)
            self.assertEqual(list(out.iterdir()), [])
            extra = False
            result = build.run(self.args)
            self.assertEqual(list(out.iterdir()), [out / build.SETUP])
            self.assertEqual(result["sha256"], digest(fixtures.image(0x14C)))
            with self.assertRaisesRegex(ValueError, "output exists"):
                build.run(self.args)


if __name__ == "__main__":
    unittest.main()
