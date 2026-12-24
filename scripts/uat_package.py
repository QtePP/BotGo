"""Export, assemble and verify the account UAT build against this source checkout."""
import argparse
from contextlib import ExitStack
import io
import json
import os
from pathlib import Path
import re
import struct
import sys
import tempfile
import unicodedata
import zipfile

sys.dont_write_bytecode = True
import assemble
import verify as checks
from verify import digest, require


ROOT = Path(__file__).resolve().parents[1]
VERSION = "0.3.0"
FLAVOR = "account-uat"
ENTRY = "PaymentGo.Program"
SOURCE_FILES = (checks.SOURCE_FILES - {"shell/PaymentGo.Test.js", "shell/PaymentGo.manifest"}) | {
    "shell/account/" + name for name in (
        "DesktopAuth.cs", "HttpsDesktopApi.cs", "AuthWebView.cs", "UatInstance.cs",
        "UatProgram.cs", "UatWindow.cs", "SignInView.cs", "PaymentGo.UAT.manifest",
    )
}
RUNTIME_FILES = {"runtime/" + name for name in checks.REQUIRED}
ICON_SHA = "5c18727692282905c5a33a66fb8f3fadfac07115522ec496c60cc2f1fa83ee19"
# docs/windows-source.md identifies the approved archives. Pin both internal
# inventories so an extracted payload can also be checked without the original ZIP.
RUNTIME = {
    "x64": {
        "archive": "8f96d57f4022edee2085f024bc61647fe128073cd06f9fa23ec8421398437cf6",
        "dsh-files.sha256": "a4388630231710e964027646f90030ba1077429b4d00629baf8f14a21818c6da",
        "dsh-runtime.json": "4fc8f101d555d1bfe6af8b12dc193896e84b93852cf9dbd2f72c2f75d06cce16",
    },
    "arm64": {
        "archive": "59c9b6501b2335f6b0ac8b984226198b38dcb13248bb05366851a9334e3a10d3",
        "dsh-files.sha256": "8b549403492aae5bf8148427bd736069c355d8e648185735772c0a308973cba1",
        "dsh-runtime.json": "80ef8f08366e6ee8b25acc0f59d871d06b1db0fee02f62cca28a84a6d2a7e1bb",
    },
}
TEST_IDENTITY = re.compile(
    rb"\b(?:AuthCheck|InstanceCheck|synthetic-app-secret|(?<!--pair-)test-[ab]|Demo[ -][AB]|"
    rb"FixtureApi|FixtureStart|fixture-[ab]|Fixture (?:Alpha|Beta)|"
    rb"(?:Fake|Mock)(?:Auth|Identity|Account|DesktopApi))\b", re.I)
TEST_ENTRY = re.compile(rb"PaymentGo\.Test\.js|--(?:self-test|pair-test|recovery-test)", re.I)


def checkout():
    files = {}
    for name in sorted(SOURCE_FILES | RUNTIME_FILES):
        path = ROOT / name
        require(path.is_file() and path.resolve() == path and path.stat().st_nlink == 1
                and 0 < path.stat().st_size <= 16 * checks.CHUNK, "invalid build input: " + name)
        data = path.read_bytes()
        if name.endswith(".ico"):
            require(digest(data) == ICON_SHA, "unexpected desktop icon")
        else:
            checks.inspect_text(name, data)
            require(not TEST_IDENTITY.search(data), "test identity in " + name)
            # The shared compiler and legacy desktop retain conditional 0.2.1 code.
            if name.startswith(("runtime/", "shell/account/")):
                require(not TEST_ENTRY.search(data), "test entry in " + name)
        files[name] = data
    desk = files["runtime/plugins/desk/client.js"]
    require(b"paymentgo.auth.snapshot" in desk and b"__paymentGoAccountRequired" in desk,
            "missing account UI in desk client, rebuild with node scripts/build.mjs")
    return files


def overlay_bytes(files):
    """Stored entries give the Windows input ZIP the same digest across zlib versions."""
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as archive:
        for name in sorted(files):
            info = zipfile.ZipInfo(name, (2000, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, files[name])
    return stream.getvalue()


def managed_entry(metadata, token):
    """Resolve Roslyn's optimized CLR MethodDef token to the declaring TypeDef and method."""
    def number(data, pos, size=4):
        require(0 <= pos <= len(data) - size, "truncated CLR metadata")
        return int.from_bytes(data[pos:pos + size], "little")

    cursor = 16 + number(metadata, 12)
    count = number(metadata, cursor + 2, 2)
    require(0 < count <= 16, "unexpected CLR stream count")
    cursor += 4
    streams = {}
    for _ in range(count):
        start, size = number(metadata, cursor), number(metadata, cursor + 4)
        end = metadata.find(b"\0", cursor + 8, cursor + 40)
        key = metadata[cursor + 8:end]
        require(end >= 0 and key not in streams and start + size <= len(metadata), "invalid CLR stream")
        streams[key] = metadata[start:start + size]
        cursor = (end + 4) & ~3
    require(b"#Strings" in streams and b"#~" in streams, "missing CLR tables")
    tables, strings = streams[b"#~"], streams[b"#Strings"]
    heaps, present = number(tables, 6, 1), number(tables, 8, 8)
    cursor, rows = 24, [0] * 64
    for table in range(64):
        if present >> table & 1:
            rows[table] = number(tables, cursor)
            cursor += 4
    rid = token & 0xffffff
    require(token >> 24 == 6 and 0 < rid <= rows[6] and not (rows[3] or rows[5] or rows[40]),
            "unexpected entry token, pointer table or managed resource")

    def width(*ids, bits=0):
        return 2 if max(rows[i] for i in ids) < (1 << (16 - bits)) else 4

    string, guid, blob = (4 if heaps & flag else 2 for flag in (1, 2, 4))
    # ECMA-335 II.22. Only Module, TypeRef, TypeDef and Field precede MethodDef in #~.
    cursor += rows[0] * (2 + string + 3 * guid)
    cursor += rows[1] * (width(0, 26, 35, 1, bits=2) + 2 * string)
    type_size = 4 + 2 * string + width(2, 1, 27, bits=2) + width(4) + width(6)
    methods = cursor + rows[2] * type_size + rows[4] * (2 + string + blob)
    method = methods + (rid - 1) * (8 + string + blob + width(8))

    def name(position):
        start = number(tables, position, string)
        end = strings.find(b"\0", start)
        require(end > start, "invalid CLR name")
        return strings[start:end].decode("utf-8")

    require(methods <= len(tables) and number(tables, method + 6, 2) & 0x10
            and name(method + 8) == "Main", "unexpected CLR entry method")
    owner = None
    for start in range(cursor, cursor + rows[2] * type_size, type_size):
        if number(tables, start + type_size - width(6), width(6)) > rid:
            break
        owner = start
    require(owner is not None and name(owner + 4 + string) + "." + name(owner + 4) == ENTRY,
            "unexpected CLR entry type")


def release_exe(exe, arch):
    """Check the .NET Windows executable without loading or invoking it."""
    checks.check_pe(exe, checks.MACHINE[arch], "PaymentGo.exe")

    def number(pos, width=4):
        require(0 <= pos <= len(exe) - width, "truncated PE image")
        return int.from_bytes(exe[pos:pos + width], "little")

    pe = number(60)
    opt = pe + 24
    sections = opt + number(pe + 20, 2)
    count = number(pe + 6, 2)
    require(0 < count <= 96 and number(opt, 2) == 0x20b and number(opt + 68, 2) == 2
            and not number(pe + 22, 2) & 0x2000, "expected a Windows GUI executable")

    def offset(rva, length):
        for section in range(sections, sections + count * 40, 40):
            delta = rva - number(section + 12)
            if delta >= 0 and delta + length <= number(section + 16):
                position = number(section + 20) + delta
                require(position + length <= len(exe), "truncated PE section")
                return position
        raise ValueError("invalid .NET section")

    cli = offset(number(opt + 112 + 14 * 8), 72)
    length = number(cli + 12)
    metadata = offset(number(cli + 8), length)
    require(number(cli) == 72 and exe[metadata:metadata+4] == b"BSJB" and not number(cli + 16) & 0x10,
            "expected a managed entry point")
    require(number(cli + 24, 8) == 0, "managed resources are forbidden")
    managed_entry(exe[metadata:metadata + length], number(cli + 20))
    major, minor, patch = map(int, VERSION.split("."))
    version = struct.pack("<IIII", 0xFEEF04BD, 0x10000, major << 16 | minor, patch << 16)
    require(version in exe, "wrong PaymentGo executable version")
    # Both the CLR string heap (UTF-8) and literal strings (UTF-16LE) matter.
    wide = re.sub(rb"(?:[\x20-\x7e]\0){3,}", lambda m: b"\0" + m[0][::2] + b"\0", exe)
    for data in (exe, wide):
        require(not TEST_ENTRY.search(data) and not TEST_IDENTITY.search(data)
                and not checks.PRIVATE_TEXT.search(data), "test or private data in PaymentGo.exe")


def desktop(files, arch, inputs):
    require(set(files) == checks.DESKTOP, "unexpected desktop file set")
    sums = checks.sums(files["SHA256SUMS.txt"])
    require(sums == {n: digest(b) for n, b in files.items() if n != "SHA256SUMS.txt"},
            "desktop checksums do not match")
    for name, value in checks.SDK_SHA.items():
        require(sums[name] == value, "unexpected SDK file: " + name)
        if name.endswith(".dll"):
            checks.check_pe(files[name], 0x14c, name)
    require(sums["WebView2Loader.dll"] == checks.LOADER_SHA[arch], "unexpected WebView2 loader")
    checks.check_pe(files["WebView2Loader.dll"], checks.MACHINE[arch], "WebView2Loader.dll")
    meta = checks.json_object(files["metadata.json"])
    expected = dict(checks.TOOLCHAIN, version=VERSION, arch=arch, platform=arch, flavor=FLAVOR,
                    entryPoint=ENTRY, signed=False, sourceSha256={n: digest(inputs[n]) for n in SOURCE_FILES})
    compiler = meta.pop("compilerFileVersion", None)
    require(isinstance(compiler, str) and re.fullmatch(r"4\.1400\.\d+\.\d+", compiler)
            and meta.get("signed") is False and meta == expected, "unexpected UAT build inputs or metadata")
    release_exe(files["PaymentGo.exe"], arch)


def result_files(archive, arch, inputs, sources):
    items = checks.entries(archive, windows=True)
    prefix = arch + "/"
    qa = "qa-" + arch + "/"
    report = qa + "uat-probe.json"
    require(set(items) == {prefix + n for n in checks.DESKTOP} | {report}
            and not archive.comment and all(info.orig_filename.replace("\\", "/") in {prefix, qa}
                for info in archive.infolist() if info.orig_filename.endswith(("/", "\\"))),
            "expected only the Windows desktop and its UAT probe")
    shell = {name: checks.read(archive, items[prefix + name]) for name in checks.DESKTOP}
    desktop(shell, arch, inputs)
    probe = checks.json_object(checks.read(archive, items[report], checks.CHUNK))
    require(probe.get("ok") is True and probe.get("entryPoint") == ENTRY
            and probe.get("testResource") is False and probe.get("locked") is True
            and probe.get("testArgsRejected") is True, "missing or failed Windows UAT probe")
    for key, sha in (("exeSha256", digest(shell["PaymentGo.exe"])),
                     ("overlaySha256", sources["overlaySha256"]), ("runtimeSha256", sources["runtimeSha256"])):
        value = probe.get(key)
        require(isinstance(value, str) and value.lower() == sha, "Windows UAT probe mismatch: " + key)
    return shell


def runtime_index(archive, items, arch):
    index = checks.runtime_index(archive, items, arch)
    for name in ("dsh-files.sha256", "dsh-runtime.json"):
        require(index[name] == RUNTIME[arch][name], "unexpected DSH inventory: " + name)
    return index


def check_sources(sources, arch, inputs):
    require(isinstance(sources, dict) and set(sources) == {"runtimeSha256", "overlaySha256", "resultSha256"}
            and sources["runtimeSha256"] == RUNTIME[arch]["archive"]
            and sources["overlaySha256"] == digest(overlay_bytes(inputs))
            and isinstance(sources["resultSha256"], str) and checks.HASH.fullmatch(sources["resultSha256"]),
            "source digests do not match this checkout and the approved DSH runtime")


def manifest(arch, sources, hashes):
    return {"format": 1, "product": "PaymentGo", "version": VERSION, "flavor": FLAVOR,
            "arch": arch, "sources": sources, "files": hashes}


def create(args, path):
    inputs = checkout()
    with ExitStack() as stack:
        streams = {k: stack.enter_context(getattr(args, k).open("rb")) for k in ("runtime", "overlay", "result")}
        sources = {k + "Sha256": checks.transfer(stream)[0] for k, stream in streams.items()}
        # Byte-identical export excludes extra ZIP members, aliases and stale or edited inputs.
        check_sources(sources, args.arch, inputs)
        result = stack.enter_context(zipfile.ZipFile(streams["result"]))
        shell = result_files(result, args.arch, inputs, sources)
        base = stack.enter_context(zipfile.ZipFile(streams["runtime"]))
        items = checks.entries(base)
        index = runtime_index(base, items, args.arch)
        require(set(items) == set(index) and not checks.REQUIRED.intersection(index), "unexpected DSH layout")
        out = stack.enter_context(zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=4))
        hashes = {}
        for name in sorted(checks.DESKTOP | RUNTIME_FILES):
            data = shell[name] if name in shell else inputs[name]
            out.writestr(assemble.entry(name), data, compresslevel=4)
            hashes[name] = digest(data)
        for name in sorted(index):
            target = "runtime/" + name
            with base.open(items[name]) as source, out.open(assemble.entry(target), "w") as dest:
                actual, head = checks.transfer(source, dest)
            require(index[name] == actual, "DSH checksum mismatch: " + name)
            checks.runtime_file(name, head, args.arch)
            hashes[target] = actual
        data = json.dumps(manifest(args.arch, sources, hashes), sort_keys=True, ensure_ascii=False, indent=2)
        out.writestr(assemble.entry("manifest.json"), (data + "\n").encode("utf-8"), compresslevel=4)


def payload_entries(archive):
    """Apply the native installer's single-root, contiguous regular file layout."""
    items = checks.entries(archive)
    require(len(items) == len(archive.infolist()) and not archive.comment, "unexpected directories or comment")
    position, central = 0, 0
    for name, info in items.items():
        require(name.startswith(checks.ROOT) and unicodedata.normalize("NFC", name) == name and "\ufffd" not in name
                and info.external_attr == 0o100644 << 16 and not info.extra and not info.comment
                and info.compress_type == zipfile.ZIP_DEFLATED and info.flag_bits & ~0x800 == 0
                and info.header_offset == position, "unexpected installer entry")
        header = info.FileHeader()
        archive.fp.seek(position)
        require(archive.fp.read(len(header)) == header, "mismatched local ZIP header")
        position += len(header) + info.compress_size
        central += 46 + len(name.encode("utf-8"))
    size = archive.fp.seek(0, os.SEEK_END)
    require(position == archive.start_dir and size == position + central + 22 and size <= 640 * checks.CHUNK,
            "unexpected ZIP size or trailing data")
    return {name[len(checks.ROOT):]: info for name, info in items.items()}


def verify(path, arch):
    """Check a payload against the approved runtime and current export, without executing any file."""
    inputs = checkout()
    warnings = []
    with zipfile.ZipFile(path) as archive:
        files = payload_entries(archive)
        doc = checks.json_object(checks.read(archive, files.pop("manifest.json")))
        hashes, sources = doc.get("files"), doc.get("sources")
        require(type(doc.get("format")) is int and doc == manifest(arch, sources, hashes)
                and isinstance(hashes, dict) and set(hashes) == set(files), "wrong UAT manifest or coverage")
        check_sources(sources, arch, inputs)
        shell = {n: checks.read(archive, files[n]) for n in checks.DESKTOP}
        desktop(shell, arch, inputs)
        rt = {n[8:]: info for n, info in files.items() if n.startswith("runtime/")}
        index = runtime_index(archive, rt, arch)
        require(set(files) == checks.DESKTOP | RUNTIME_FILES | {"runtime/" + n for n in index},
                "unexpected UAT payload file set")
        for name, info in files.items():
            if name in shell:
                actual = digest(shell[name])
            elif name in RUNTIME_FILES:
                actual = digest(checks.read(archive, info))
                require(actual == digest(inputs[name]), "runtime overlay changed: " + name)
            else:
                rel = name[8:]
                with archive.open(info) as stream:
                    actual, head = checks.transfer(stream)
                require(index[rel] == actual, "DSH checksum mismatch: " + rel)
                checks.runtime_file(rel, head, arch)
                if rel.endswith("/koffi.exp") and checks.PRIVATE_TEXT.search(head):
                    warnings.append("Upstream linker file contains a build path: " + rel)
            require(hashes[name] == actual, "manifest checksum mismatch: " + name)
    return {"arch": arch, "version": VERSION, "flavor": FLAVOR, "dsh": checks.DSH, "node": checks.NODE,
            "files": len(files) + 1, "sha256": checks.file_digest(path), "sources": sources, "warnings": warnings}


def publish(args):
    output = args.out
    require(not output.exists() and not output.is_symlink(), "output already exists")
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(dir=output.parent, prefix=".paymentgo-uat-", suffix=".partial")
    os.close(fd)
    temp = Path(name)
    try:
        if args.command == "inputs":
            data = checkout()
            temp.write_bytes(overlay_bytes(data))
            result = {"files": len(data), "sha256": checks.file_digest(temp)}
        else:
            create(args, temp)
            result = verify(temp, args.arch)
        # Refuse a destination concurrently published by another process.
        if os.name == "nt":
            os.rename(temp, output)
        else:
            os.link(temp, output)
        return result
    finally:
        temp.unlink(missing_ok=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    actions = cli.add_subparsers(dest="command", required=True)
    actions.add_parser("inputs").add_argument("out", type=Path)
    pack = actions.add_parser("pack")
    for key in ("runtime", "overlay", "result", "out"):
        pack.add_argument("--" + key, type=Path, required=True)
    check = actions.add_parser("verify")
    check.add_argument("zip", type=Path)
    for parser in (pack, check):
        parser.add_argument("--arch", choices=checks.MACHINE, required=True)
    args = cli.parse_args()
    try:
        result = verify(args.zip, args.arch) if args.command == "verify" else publish(args)
        print(json.dumps(result, ensure_ascii=True))
    except (OSError, ValueError, TypeError, KeyError, RuntimeError, zipfile.BadZipFile) as error:
        sys.exit("UAT " + args.command + " failed: " + str(error))


if __name__ == "__main__":
    main()
