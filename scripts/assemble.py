"""Combine the offline DSH runtime, PaymentGo source overlay and Windows build result."""
import argparse
from contextlib import ExitStack
import json
import os
from pathlib import Path
import sys
import tempfile
import zipfile

sys.dont_write_bytecode = True
import verify as checks


SOURCE_FILES = {
    "shell/PaymentGo.cs", "shell/WinHostWindow.cs", "shell/WinHostJob.cs", "shell/WinHostPage.cs",
    "shell/WinHostPair.cs", "shell/PaymentGo.Test.js", "shell/PaymentGo.ico", "shell/PaymentGo.manifest", "scripts/BuildDesktop.cs",
}


def result_files(pack, arch):
    items = checks.entries(pack, windows=True)
    prefix = arch + "/"
    selected = {n[len(prefix):]: info for n, info in items.items() if n.startswith(prefix)}
    checks.require(set(selected) == checks.DESKTOP, "expected the eight desktop files in " + prefix)
    document = "qa-" + arch + "/desktop-report.json"
    checks.require(document in items, "missing Windows test report")
    report = checks.json_object(checks.read(pack, items[document]).lstrip(b"\xef\xbb\xbf"))
    for key in ("ok", "loaded", "inPrivate", "isolated", "guardRejected", "guardClean", "restartPassed", "newNodePid", "newBrowserPid"):
        checks.require(report.get(key) is True, "Windows test failed: " + key)
    checks.require(report["process"] == report["nodeArchitecture"] == arch and
                   report["nodeVersion"] == checks.NODE and report["cleanup"].get("rootRemoved") is True,
                   "wrong architecture, runtime or incomplete cleanup")
    for key in ("firstCleanup","cleanup"):
        c = report[key]
        checks.require(c["nodeExitCode"] == 0 and not c["forced"] and c["jobEmpty"] and
                       c["stopSent"] and c["browserExited"], "unexpected teardown")
    first, last = report["firstCheck"], report["check"]
    for k in ("owner", "receiver", "other", "runReceiptTag"):
        checks.require(first.get(k) and first.get(k) == last.get(k), "inconsistent restart: " + k)
    checks.require(len({first[k] for k in ("owner","receiver","other")}) == 3 and
                   "receipt recomputed" in first["checks"] and "receipt recomputed" in last["checks"],
                   "missing session evidence")
    # QA reports, screenshots and all other top-level folders stay in the VM result archive.
    return {n: checks.read(pack, info) for n, info in selected.items()}


def overlay_files(pack, test_hash, pinned):
    items = checks.entries(pack)
    runtime = {n[8:]: info for n, info in items.items() if n.startswith("runtime/")}
    checks.require(set(items) - {"runtime/" + n for n in runtime} == SOURCE_FILES,
                   "unexpected source overlay layout")
    checks.overlay_names(runtime)
    checks.require(pinned == {n:checks.digest(checks.read(pack,items[n])) for n in SOURCE_FILES},
                   "source overlay differs from the Windows build inputs")
    checks.require(checks.digest(checks.read(pack, items["shell/PaymentGo.Test.js"])) == test_hash,
                   "the Windows build and overlay have different test resources")
    return runtime


def docs(folder):
    if folder is None:
        return
    checks.require(folder.is_dir() and not folder.is_symlink(), "notes must be a regular folder")
    for path in sorted(folder.rglob("*")):
        checks.require(not path.is_symlink(), "links are not allowed in notes")
        if path.is_dir():
            continue
        name = path.relative_to(folder).as_posix()
        checks.note_name(name)
        checks.require(path.is_file() and 0 < path.stat().st_size <= checks.CHUNK * 16,
                       "invalid document: " + name)
        yield "docs/" + name, path.read_bytes()


def entry(name):
    info = zipfile.ZipInfo(checks.ROOT + checks.safe_name(name), (2000, 1, 1, 0, 0, 0))
    info.create_system = 3
    info.external_attr = 0o100644 << 16
    info.compress_type = zipfile.ZIP_DEFLATED
    return info


def create(args, temp):
    with ExitStack() as stack:
        sources = {}

        def source(key):
            stream = stack.enter_context(getattr(args, key).open("rb"))
            sources[key + "Sha256"] = checks.transfer(stream)[0]
            stream.seek(0)
            return stack.enter_context(zipfile.ZipFile(stream))

        result = source("result")
        shell = result_files(result, args.arch)
        test_hash = checks.desktop(shell, args.arch)
        overlay = source("overlay")
        extra = overlay_files(overlay, test_hash, checks.json_object(shell["metadata.json"])["sourceSha256"])
        base = source("runtime")
        runtime = checks.entries(base)
        index = checks.runtime_index(base, runtime, args.arch)
        checks.require(set(runtime) == set(index), "runtime differs from its file list")
        checks.require(not set(extra).intersection(runtime), "overlay would overwrite a runtime file")
        hashes = {}
        out = stack.enter_context(zipfile.ZipFile(temp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4))

        def add(name, data):
            checks.require(name not in hashes, "duplicate output: " + name)
            out.writestr(entry(name), data, compresslevel=4)
            hashes[name] = checks.digest(data)

        for name in sorted(shell):
            add(name, shell[name])
        for name, data in docs(args.notes):
            checks.inspect_text(name, data)
            add(name, data)
        for name in sorted(extra):
            data = checks.read(overlay, extra[name])
            checks.inspect_text(name, data)
            add("runtime/" + name, data)
        for name in sorted(runtime):
            target = "runtime/" + name
            with base.open(runtime[name]) as src, out.open(entry(target), "w") as dest:
                actual, first = checks.transfer(src, dest)
            checks.require(index[name] == actual, "runtime checksum mismatch: " + name)
            checks.runtime_file(name, first, args.arch)
            hashes[target] = actual
        manifest = {"format": 1, "product": "PaymentGo", "version": checks.VERSION, "arch": args.arch,
                    "sources": sources, "files": hashes}
        data = json.dumps(manifest, sort_keys=True, ensure_ascii=False, indent=2) + "\n"
        out.writestr(entry("manifest.json"), data.encode("utf-8"), compresslevel=4)


def assemble(args):
    output = args.out
    checks.require(not output.exists() and not output.is_symlink(), "output already exists")
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, filename = tempfile.mkstemp(prefix=".paymentgo-", suffix=".partial", dir=str(output.parent))
    os.close(fd)
    temp = Path(filename)
    try:
        create(args, temp)
        result = checks.verify(temp, args.arch)
        # Both operations refuse a concurrent publisher's destination.
        if os.name == "nt":
            os.rename(temp, output)
        else:
            os.link(temp, output)
        return result
    finally:
        if temp.exists():
            temp.unlink()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("runtime", "overlay", "result", "out"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--notes", type=Path, help="optional folder of UTF-8 .md or .txt documents")
    parser.add_argument("--arch", required=True, choices=checks.MACHINE)
    args = parser.parse_args()
    try:
        print(json.dumps(assemble(args), ensure_ascii=True))
    except (OSError, ValueError, TypeError, KeyError, zipfile.BadZipFile, RuntimeError) as error:
        sys.exit("Assembly failed: " + str(error))


if __name__ == "__main__":
    main()
