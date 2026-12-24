"""Exercise the Windows command sequence offline, with synthetic PE inputs and no EXE execution."""
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
import subprocess
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import build_uat as build
import test_uat_package as fixtures
from uat_package import checks, digest


class WindowsBuild(unittest.TestCase):
    def setUp(self):
        sample = fixtures.Package()
        self.addCleanup(sample.doCleanups)
        sample.setUp()
        self.deps = sample.work / "offline deps"
        self.deps.mkdir()
        (self.deps / "webview.nupkg").write_bytes(b"sdk")
        (self.deps / "compiler.nupkg").write_bytes(b"compiler")
        use = sample.stack.enter_context
        use(patch.dict(checks.TOOLCHAIN, webView2PackageSha256=digest(b"sdk"),
                       compilerPackageSha256=digest(b"compiler")))
        sample.fixture()
        self.sample = sample
        sample.args.runtime.rename(self.deps / "dsh-x64.zip")
        self.output = sample.work / "build" / "测试 UAT"
        self.work = self.output / "work"
        self.setup = self.output / "distribution" / "PaymentGo-UAT-Setup.exe"
        use(patch.object(build, "ROOT", build.pkg.ROOT))
        for name in ("tests/account/HostProbe.cs", "installer/BuildSetup.cs"):
            path = build.ROOT / name
            path.parent.mkdir(parents=True)
            path.write_bytes(b"helper")
        windows = sample.work / "Windows"
        self.csc = windows / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
        self.csc.parent.mkdir(parents=True)
        self.csc.write_bytes(b"compiler stand-in")
        use(patch.object(build, "os", SimpleNamespace(name="nt", environ={"SystemRoot": str(windows)})))
        self.calls = []
        self.fail_setup = False
        use(patch.object(build.subprocess, "run", self.process))

    def process(self, args, *, cwd, check, shell):
        self.assertEqual(cwd, self.work)
        self.assertTrue(check)
        self.assertFalse(shell)
        exe = Path(args[0])
        self.assertTrue(exe.is_file())
        self.calls.append(exe.name)
        if exe == self.csc:
            source = Path(args[-1])
            self.assertTrue(source.is_file())
            self.assertIn("/langversion:5", args)
            self.assertIn("/platform:x64", args)
            binary = self.work / (source.stem + ".exe")
            self.assertIn("/out:" + str(binary), args)
            binary.write_bytes(b"compiled helper")
        elif exe.name == "BuildDesktop.exe":
            self.assertEqual(args[1:], [str(cwd / "src"), str(self.deps / "webview.nupkg"),
                                        str(self.deps / "compiler.nupkg"), "x64", str(cwd / "x64"), "--uat"])
            folder = cwd / "x64"
            folder.mkdir()
            for name, data in self.sample.shell.items():
                (folder / name).write_bytes(data)
            (folder / "SHA256SUMS.txt").write_bytes(fixtures.sums(self.sample.shell))
        elif exe.name == "HostProbe.exe":
            report = cwd / "qa-x64/uat-probe.json"
            self.assertEqual(list(map(Path, args[1:])), [cwd / "x64/PaymentGo.exe", cwd / "inputs.zip",
                                                        self.deps / "dsh-x64.zip", report])
            report.write_bytes(fixtures.encode(self.sample.probe))
        elif exe.name == "BuildSetup.exe":
            self.assertEqual(args[1:], [str(build.ROOT), str(cwd / "payload.zip"), str(self.setup), "x64", "0.3.0"])
            if self.fail_setup:
                raise subprocess.CalledProcessError(1, args)
            self.setup.write_bytes(b"synthetic setup")
        else:
            self.fail("Unexpected command: " + exe.name)

    def test_new_nested_destination_and_verified_payload(self):
        with redirect_stdout(StringIO()) as stream:
            build.build(self.deps, self.output, "x64")
        self.assertEqual(self.calls, ["csc.exe", "BuildDesktop.exe", "csc.exe", "HostProbe.exe",
                                      "csc.exe", "BuildSetup.exe"])
        self.assertEqual(list(self.setup.parent.iterdir()), [self.setup])
        result = json.loads((self.output / "build.json").read_bytes())
        self.assertEqual(result, json.loads(stream.getvalue()))
        payload = build.pkg.verify(self.work / "payload.zip", "x64")
        self.assertEqual(result, dict(payload, setupSha256=digest(b"synthetic setup"), setupBytes=15))
        with self.assertRaises(FileExistsError):
            build.build(self.deps, self.output, "x64")
        self.assertEqual(self.setup.read_bytes(), b"synthetic setup")

    def test_wrong_dependency_stops_before_creating_the_output_tree(self):
        (self.deps / "compiler.nupkg").write_bytes(b"other")
        with self.assertRaisesRegex(ValueError, "unverified input"):
            build.build(self.deps, self.output, "x64")
        self.assertFalse(self.output.parent.exists())
        self.assertFalse(self.calls)

    def test_failed_probe_blocks_the_installer(self):
        self.sample.probe["locked"] = False
        with self.assertRaisesRegex(ValueError, "probe"):
            build.build(self.deps, self.output, "x64")
        self.assertNotIn("BuildSetup.exe", self.calls)
        self.assertFalse(self.setup.parent.exists())

    def test_failed_installer_has_no_success_report(self):
        self.fail_setup = True
        with self.assertRaises(subprocess.CalledProcessError):
            build.build(self.deps, self.output, "x64")
        self.assertFalse((self.output / "build.json").exists())


if __name__ == "__main__":
    unittest.main()
