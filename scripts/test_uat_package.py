"""Offline UAT archive controls. The small PE fixtures are never executed."""
from contextlib import ExitStack
import json
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zipfile

import uat_package as uat
from uat_package import checks, digest


def encode(value):
    return (json.dumps(value, sort_keys=True) + "\n").encode()


def sums(files):
    return "".join(digest(data) + "  " + name + "\n" for name, data in sorted(files.items())).encode()


def image(machine):
    data = bytearray(1024)
    data[:2] = b"MZ"
    struct.pack_into("<I", data, 60, 128)
    struct.pack_into("<4sHH", data, 128, b"PE\0\0", machine, 1)
    struct.pack_into("<HHH", data, 148, 240, 2, 0x20b)
    struct.pack_into("<H", data, 152 + 68, 2)
    struct.pack_into("<II", data, 152 + 112 + 14 * 8, 8192, 72)
    struct.pack_into("<III", data, 392 + 12, 8192, 512, 512)
    struct.pack_into("<IIIIII", data, 512, 72, 0, 8320, 160, 1, 0x06000001)
    struct.pack_into("<4sHHII12sHH", data, 640, b"BSJB", 1, 1, 0, 12, b"v4.0.30319", 0, 2)
    struct.pack_into("<II4sII12s", data, 672, 64, 60, b"#~", 124, 36, b"#Strings")
    struct.pack_into("<IBBBBQQII", data, 704, 0, 2, 0, 0, 1, (1 << 2) | (1 << 6), 0, 1, 1)
    struct.pack_into("<IHHHHH", data, 736, 0, 11, 1, 0, 1, 1)  # TypeDef owns the first method.
    struct.pack_into("<IHHHHH", data, 750, 8450, 0, 0x10, 19, 0, 1)
    struct.pack_into("<36s", data, 764, b"\0PaymentGo\0Program\0Main\0")
    struct.pack_into("<IIII", data, 896, 0xFEEF04BD, 0x10000, 3, 0)
    return bytes(data)


def write(path, files, payload=False):
    with zipfile.ZipFile(path, "w") as archive:
        for name, data in files.items():
            archive.writestr(uat.assemble.entry(name) if payload else name, data)


def read_payload(path):
    with zipfile.ZipFile(path) as archive:
        return {n[len(checks.ROOT):]: archive.read(n) for n in archive.namelist()}


class Package(unittest.TestCase):
    def setUp(self):
        stack = ExitStack()
        self.addCleanup(stack.close)
        self.work = Path(stack.enter_context(TemporaryDirectory())).resolve()
        root = self.work / "source"
        stack.enter_context(patch.object(uat, "ROOT", root))
        stack.enter_context(patch.object(uat, "ICON_SHA", digest(b"icon")))
        for name in uat.SOURCE_FILES | uat.RUNTIME_FILES:
            source = root / name
            source.parent.mkdir(parents=True, exist_ok=True)
            source.write_bytes(b"icon" if name.endswith(".ico") else name.encode())
        (root / "runtime/plugins/desk/client.js").write_bytes(b"paymentgo.auth.snapshot __paymentGoAccountRequired")
        self.files = uat.checkout()
        self.overlay = self.work / "inputs.zip"
        self.output = self.work / "payload.zip"
        self.source = uat.publish(SimpleNamespace(command="inputs", out=self.overlay))
        self.stack = stack

    def fixture(self, arch="x64"):
        self.arch = arch
        executable = image(checks.MACHINE[arch])
        runtime = {
            "LICENSE": b"license", "THIRD_PARTY_NOTICES.md": b"notice",
            "node_modules/@deepseek-ai/dsh/lib/bin.js": b"module",
            "node_modules/@deepseek-ai/dsh/package.json": encode({"name": "@deepseek-ai/dsh", "version": checks.DSH}),
        }
        listing = sums(runtime)
        metadata = encode(dict(checks.DSH_LOCKS, platform="win32", cpu=arch, dsh=checks.DSH,
                               fileListSha256=digest(listing), externalLockSha256=checks.EXTERNAL_LOCK[arch],
                               files=len(runtime), bytes=sum(map(len, runtime.values())), nativeFiles=[]))
        runtime.update({"dsh-files.sha256": listing, "dsh-runtime.json": metadata,
                        "node.exe": executable, "NODE-LICENSE.txt": b"node license"})
        self.args = SimpleNamespace(command="pack", arch=arch, overlay=self.overlay, out=self.output,
                                    runtime=self.work / "runtime.zip", result=self.work / "result.zip")
        write(self.args.runtime, runtime)
        runtime_sha = checks.file_digest(self.args.runtime)
        self.stack.enter_context(patch.dict(uat.RUNTIME, {arch: {"archive": runtime_sha,
            "dsh-files.sha256": digest(listing), "dsh-runtime.json": digest(metadata)}}))
        self.stack.enter_context(patch.dict(checks.NODE_SHA, {arch: digest(executable)}))
        # Keep verify.py's inventory validation. Substitute only the pinned Node license digest.
        original = checks.runtime_index

        def fixture_index(archive, items, target):
            index = original(archive, items, target)
            index["NODE-LICENSE.txt"] = digest(runtime["NODE-LICENSE.txt"])
            return index

        self.stack.enter_context(patch.object(checks, "runtime_index", fixture_index))
        sdk = {n: image(0x14c) if n.endswith(".dll") else n.encode() for n in checks.SDK_SHA}
        self.stack.enter_context(patch.dict(checks.SDK_SHA, {n: digest(b) for n, b in sdk.items()}))
        self.stack.enter_context(patch.dict(checks.LOADER_SHA, {arch: digest(executable)}))
        self.meta = dict(checks.TOOLCHAIN, version="0.3.0", arch=arch, platform=arch, flavor="account-uat",
                         entryPoint="PaymentGo.Program", signed=False, compilerFileVersion="4.1400.1.2",
                         sourceSha256={n: digest(self.files[n]) for n in uat.SOURCE_FILES})
        self.shell = dict(sdk, **{"PaymentGo.exe": executable, "WebView2Loader.dll": executable,
                                 "metadata.json": encode(self.meta)})
        self.probe = {"ok": True, "exeSha256": digest(executable).upper(), "overlaySha256": self.source["sha256"],
                      "runtimeSha256": runtime_sha, "entryPoint": "PaymentGo.Program", "testResource": False,
                      "locked": True, "testArgsRejected": True}
        self.result()

    def result(self, probe=None, **extra):
        files = {self.arch + "\\" + n: data for n, data in self.shell.items()}
        files[self.arch + "\\SHA256SUMS.txt"] = sums(self.shell)
        files["qa-" + self.arch + "\\uat-probe.json"] = b"\xef\xbb\xbf" + encode(self.probe if probe is None else probe)
        write(self.args.result, dict(files, **extra))

    def reject(self, pattern):
        with self.assertRaisesRegex(ValueError, pattern):
            uat.publish(self.args)
        self.assertFalse(self.output.exists())
        self.assertEqual(list(self.work.glob("*.partial")), [])

    def test_deterministic_explicit_inputs_only(self):
        (uat.ROOT / "shell/account/IdentityTest.cs").write_bytes(b"test-a")
        (uat.ROOT / "runtime/.env").write_bytes(b"private")
        other = self.work / "again.zip"
        self.assertEqual(self.source, uat.publish(SimpleNamespace(command="inputs", out=other)))
        self.assertEqual(self.overlay.read_bytes(), other.read_bytes())
        self.assertEqual(self.source["files"], 41)
        with zipfile.ZipFile(self.overlay) as archive:
            self.assertEqual(set(archive.namelist()), uat.SOURCE_FILES | {"runtime/" + n for n in checks.REQUIRED})
            self.assertNotIn("shell/PaymentGo.Test.js", archive.namelist())
            self.assertNotIn("shell/PaymentGo.manifest", archive.namelist())
        with self.assertRaisesRegex(ValueError, "already exists"):
            uat.publish(SimpleNamespace(command="inputs", out=other))
        self.assertEqual(other.read_bytes(), self.overlay.read_bytes())

    def test_private_data_alias_or_test_identity_in_approved_file(self):
        path = uat.ROOT / "shell/account/DesktopAuth.cs"
        for value in (b"/Users/employee/Desktop", b'token = "sk-' + b"y" * 30 + b'"',
                      b"AuthCheck", b"test-b", b"PaymentGo.Test.js", b"synthetic-app-secret", b"FixtureApi",
                      b"FixtureStart", b"fixture-a", b"fixture-b", b"Fixture Alpha", b"Fixture Beta", b""):
            path.write_bytes(value)
            with self.subTest(value=value), self.assertRaises(ValueError):
                uat.checkout()
        path.write_bytes(b"fixture-api")
        uat.checkout()
        path.unlink()
        path.symlink_to(uat.ROOT / "shell/account/UatWindow.cs")
        with self.assertRaisesRegex(ValueError, "invalid build input"):
            uat.checkout()

    def test_legacy_ui_or_incomplete_account_bundle(self):
        for data in (b"legacy", b"paymentgo.auth.snapshot", b"__paymentGoAccountRequired"):
            (uat.ROOT / "runtime/plugins/desk/client.js").write_bytes(data)
            with self.subTest(data=data), self.assertRaisesRegex(ValueError, "missing account UI"):
                uat.checkout()

    def test_x64_round_trip_reproducibility_and_no_probe_or_sources(self):
        self.fixture()
        result = uat.publish(self.args)
        self.assertEqual(result, uat.verify(self.output, "x64"))
        self.assertEqual(result["flavor"], "account-uat")
        files = read_payload(self.output)
        self.assertEqual({n for n in files if not n.startswith("runtime/")}, checks.DESKTOP | {"manifest.json"})
        doc = json.loads(files.pop("manifest.json"))
        self.assertEqual(doc["files"], {n: digest(data) for n, data in files.items()})
        self.assertEqual(doc["sources"], {k + "Sha256": checks.file_digest(getattr(self.args, k))
                                          for k in ("overlay", "runtime", "result")})
        self.args.out = self.work / "again.zip"
        self.assertEqual(uat.publish(self.args), result)
        with self.assertRaises(ValueError):
            uat.verify(self.output, "arm64")

    def test_arm64_round_trip(self):
        self.fixture("arm64")
        self.assertEqual(uat.publish(self.args)["arch"], "arm64")

    def test_windows_evidence_must_match_the_three_inputs_and_the_release(self):
        self.fixture()
        for key in self.probe:
            probe = self.probe.copy()
            del probe[key]
            with self.subTest(missing=key):
                self.result(probe)
                self.reject("probe")
        for key, value in (("exeSha256", "0" * 64), ("locked", 1), ("testArgsRejected", False),
                           ("testResource", 0), ("entryPoint", "PaymentGo.Test"), ("ok", False)):
            with self.subTest(key=key):
                self.result({**self.probe, key: value})
                self.reject("probe")

    def test_result_rejects_unrelated_files_and_path_aliases(self):
        self.fixture()
        for name in ("qa-x64/account.json", "arm64/PaymentGo.exe", "x64/subdir/", "x64/../identity",
                     "x64/PaymentGo.Test.js", "x64/paymentgo.exe", "x64/PaymentGo.exe"):
            with self.subTest(name=name):
                self.result(**{name: b"" if name.endswith("/") else b"other"})
                self.reject("expected only|unsafe|alias|duplicate")

    def test_toolchain_sources_and_version_bound_even_with_recomputed_sums(self):
        self.fixture()
        for key, bad in (("sourceSha256", {}), ("arch", "arm64"), ("version", "0.2.1"), ("signed", 0),
                         ("testScriptSha256", "a" * 64), ("compilerPackageSha256", "b" * 64),
                         ("entryPoint", "PaymentGo.Test"), ("flavor", "test")):
            self.shell["metadata.json"] = encode({**self.meta, key: bad})
            self.result()
            with self.subTest(key=key):
                self.reject("metadata")

    def test_wrong_machine_version_test_switch_or_embedded_resource(self):
        original = image(checks.MACHINE["x64"])
        uat.release_exe(original, "x64")
        for position, value in ((132, b"\0\0"), (896, b"\0"), (536, b"\1"), (532, b"\0" * 4),
                                (775, b"TestRun"), (783, b"Test"), (756, b"\0"), (533, b"\x01"),
                                (928, "--self-test".encode("utf-16le")), (928, b"PaymentGo.Test.js"),
                                (928, b"--pair-test-a"), (928, b"--recovery-test"), (928, b"test-a"),
                                (928, "Demo B".encode("utf-16le")), (928, b"/Users/employee/shared"),
                                (928, b"FixtureStart"), (928, "Fixture Alpha".encode("utf-16le"))):
            with self.subTest(position=position, value=value), self.assertRaises(ValueError):
                uat.release_exe(original[:position] + value + original[position + len(value):], "x64")

    def test_overlay_and_runtime_must_match_trusted_input_digests(self):
        self.fixture()
        with self.overlay.open("ab") as stream:
            stream.write(b"hidden")
        self.reject("source digests")
        self.overlay.write_bytes(uat.overlay_bytes(self.files))
        with zipfile.ZipFile(self.args.runtime, "a") as archive:
            archive.writestr("node_modules/extra", b"other")
        self.reject("source digests")

    def test_independent_verify_rejects_rehashed_or_extra_payload_members(self):
        self.fixture()
        uat.publish(self.args)
        files = read_payload(self.output)
        doc = json.loads(files.pop("manifest.json"))
        bad = self.work / "modified.zip"
        for name in ("runtime/launch.mjs", "runtime/node_modules/@deepseek-ai/dsh/lib/bin.js",
                     "runtime/plugins/desk/extra.js", "qa-x64/uat-probe.json", "docs/notes.txt"):
            changed = {**files, name: b"other"}
            hashes = {n: digest(data) for n, data in changed.items()}
            write(bad, dict(changed, **{"manifest.json": encode(dict(doc, files=hashes))}), payload=True)
            with self.subTest(name=name), self.assertRaises(ValueError):
                uat.verify(bad, self.arch)
        with self.output.open("ab") as stream:
            stream.write(b"private")
        with self.assertRaisesRegex(ValueError, "trailing data"):
            uat.verify(self.output, self.arch)


if __name__ == "__main__":
    unittest.main()
