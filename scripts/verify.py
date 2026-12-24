"""Validate an offline PaymentGo ZIP without extracting or executing its contents."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import stat
import struct
import sys
import unicodedata
import zipfile

ROOT = "PaymentGo/"
VERSION = "0.2.1"
DSH = "0.4.0-alpha.1"
NODE = "24.24.0"
MACHINE = {"x64": 0x8664, "arm64": 0xAA64}
DSH_LOCKS = {
    "pnpmLockSha256": "202ec7f4364693ea0ca072a6cef8b6a9183c3573094a6724ddd4e5d45212afaf",
    "graphSha256": "92a62ddf48d544bf65d9be43d4ee0267775d5562431db74da050857829c1bd97",
}
EXTERNAL_LOCK = {
    "x64": "37ec7ce93543da8034d168255baceb604fe93168fbe6a8bb35b019063b588ed3",
    "arm64": "f55ce5d1e7aef607b95236eb6ecb41597e32794161eb0acf3f2518659055fa9d",
}
NODE_SHA = {
    "x64": "48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e",
    "arm64": "d195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096",
}
LOADER_SHA = {
    "x64": "aab9cedc175f7c4173a864e4d8b5708ccde7a2bd5fd07ea7365e85944e6aaff3",
    "arm64": "d5f5467191f52532241655de80558723eb6301c4bc6277cb3b4c5589eda9e8f6",
}
SDK_SHA = {
    "LICENSE.txt": "0af8f1b807512aae39c2ac1aa4d0cae65cabecb6fd554b8439a5162a0d6eca55",
    "NOTICE.txt": "106423785c5b7eba0a8e61d1837f2132e9c828e20ad530f565d981c1df60dd90",
    "Microsoft.Web.WebView2.Core.dll": "e0d7ce1a7cd11f5ba3ca15986eef8fee405b40b72aa69d0fa98030baa910b9e7",
    "Microsoft.Web.WebView2.WinForms.dll": "8427511721a4cb7ada8d0e4466a46ef34106a20f9dfdf51f3ff0b12d969ec494",
}
TOOLCHAIN = {
    "version": VERSION, "compiler": "Microsoft.Net.Compilers.Toolset", "compilerVersion": "4.14.0",
    "compilerPackageSha256": "941a9cf3ea618d88d01a3dd6b1a45a06bcf07716a9f81ce4031caa3edd24a845",
    "webView2SdkVersion": "1.0.4402.50",
    "webView2PackageSha256": "ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b",
}
DESKTOP = set(SDK_SHA) | {"PaymentGo.exe", "metadata.json", "WebView2Loader.dll", "SHA256SUMS.txt"}
SOURCE_FILES = {
    "shell/PaymentGo.cs", "shell/WinHostWindow.cs", "shell/WinHostJob.cs", "shell/WinHostPage.cs",
    "shell/WinHostPair.cs", "shell/WinPortalPane.cs", "shell/WinPortalOwner.cs",
    "shell/PaymentGo.Test.js", "shell/PaymentGo.ico", "shell/PaymentGo.manifest", "scripts/BuildDesktop.cs",
}
REQUIRED = {
    "launch.mjs", "review.patch.yml", "browse.overlay.yml", "rehearsal/cordis.patch.yml",
    "portal-bridge.mjs", "rehearsal/native.mjs", "rehearsal/pipeline.mjs",
    "rehearsal/counter.mjs", "rehearsal/engine.mjs", "rehearsal/handoff.mjs", "rehearsal/briefing.mjs",
    "rehearsal/index.mjs", "rehearsal/report.mjs", "rehearsal/portal.mjs", "plugins/connectors/index.js",
    "plugins/connectors/package.json", "plugins/hilog/overlay.yml", "plugins/desk/reply.mjs",
} | {"plugins/" + plugin + "/" + name for plugin in ("desk", "hilog")
     for name in ("client.js", "index.js", "package.json")}
EXTRA_CODE = re.compile(r"(?:rehearsal|plugins/(?:desk|hilog))/[A-Za-z0-9_-][\w.-]*\.(?:m?js|css)")
# The initial smoke test only checks the first page. Its assembly cannot be released.
SMOKE_TEST = "c989943b4326452196175c34b30d0512e0f97719c837702c174552a61763e7c6"
HASH = re.compile(r"[a-f0-9]{64}")
DENIED_NAME = re.compile(r'[\x00-\x1f<>:"\\|?*\x7f\u202a-\u202e\u2066-\u2069]')
DEVICE = re.compile(r"(?:aux|con|prn|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³])(?:\s*\.|$)", re.I)
PRIVATE_TEXT = re.compile(
    rb"(?:[A-Z]:[\\/]+Users[\\/]+[^\\/\s]+[\\/]|/(?:Users|home)/[^/\s]+/|/private/(?:var|tmp)/"
    rb"|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-|ghp_)[A-Za-z0-9_-]{20,}"
    rb"|(?:api[_-]?key|access[_-]?token|password|secret)[\"']?\s*[:=]\s*[\"'][a-z0-9+/_=-]{10,}[\"'])",
    re.I,
)
CHUNK = 1024 * 1024


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_digest(path):
    with path.open("rb") as stream:
        return transfer(stream)[0]


def transfer(source, target=None):
    h = hashlib.sha256()
    first = b""
    for block in iter(lambda: source.read(CHUNK), b""):
        if not first:
            first = block[:65536]
        h.update(block)
        if target is not None:
            target.write(block)
    return h.hexdigest(), first


def safe_name(name):
    require(name and len(name) <= 512 and not DENIED_NAME.search(name), "unsafe ZIP path")
    for part in name.split("/"):
        require(part and len(part) <= 255 and part[-1] not in " ." and not DEVICE.match(part),
                "unsafe Windows path component")
    return name


def entries(pack, windows=False):
    """Validate names before mapping Windows result paths to portable ZIP paths."""
    result, aliases, folders, explicit = {}, {}, set(), set()
    size = 0
    require(len(pack.infolist()) <= 50000, "too many ZIP entries")
    for info in pack.infolist():
        name = info.orig_filename
        if windows:
            name = name.replace("\\", "/")
        require("\0" not in name and info.flag_bits & 1 == 0, "invalid or encrypted ZIP entry")
        require(info.compress_type in (zipfile.ZIP_DEFLATED, zipfile.ZIP_STORED), "unsupported compression")
        directory = name.endswith("/")
        if directory:
            name = name[:-1]
        safe_name(name)
        mode = stat.S_IFMT(info.external_attr >> 16)
        require(mode in (0, stat.S_IFDIR if directory else stat.S_IFREG) and not info.external_attr & 0x400,
                "links and special entries are forbidden")
        require(name not in explicit, "duplicate ZIP path: " + name)
        explicit.add(name)
        parts = name.split("/")
        for i in range(1, len(parts) + 1):
            path = "/".join(parts[:i])
            key = unicodedata.normalize("NFC", path).casefold()
            require(aliases.setdefault(key, path) == path, "Windows path alias: " + path)
            if i != len(parts) or directory:
                require(path not in result, "file is also a directory: " + path)
                folders.add(path)
        if directory:
            require(info.file_size == 0, "nonempty directory entry")
            continue
        require(name not in folders, "directory is also a file: " + name)
        size += info.file_size
        require(info.file_size <= 256 * CHUNK and size <= 1200 * CHUNK, "ZIP exceeds distribution limits")
        result[name] = info
    return result


def read(pack, info, limit=16 * CHUNK):
    require(0 < info.file_size <= limit, "missing or oversized input: " + info.filename)
    return pack.read(info)


def json_object(data):
    def unique(pairs):
        obj = dict(pairs)
        require(len(pairs) == len(obj), "duplicate JSON field")
        return obj
    obj = json.loads(data.decode("utf-8-sig"), object_pairs_hook=unique)
    require(isinstance(obj, dict), "expected JSON object")
    return obj


def sums(data):
    result = {}
    for line in data.decode("utf-8-sig").splitlines():
        name = safe_name(line[66:])
        require(HASH.fullmatch(line[:64]) and line[64:66] == "  " and name not in result,
                "invalid checksum list")
        result[name] = line[:64]
    return result


def check_pe(data, machine, name):
    require(data[:2] == b"MZ" and len(data) >= 64, "invalid PE: " + name)
    offset = struct.unpack_from("<I", data, 60)[0]
    require(offset + 24 <= len(data) and data[offset:offset+4] == b"PE\0\0" and
            struct.unpack_from("<H", data, offset+4)[0] == machine, "wrong PE target: " + name)


def test_resource(exe):
    """Read the one embedded resource emitted by BuildDesktop, without loading the assembly."""
    def number(pos, length=4):
        require(0 <= pos <= len(exe) - length, "truncated PE image")
        return int.from_bytes(exe[pos:pos + length], "little")

    pe = number(60)
    optional = pe + 24
    sections = optional + number(pe + 20, 2)
    require(number(optional, 2) == 0x20B and 0 < number(pe + 6, 2) <= 96, "unexpected PE header")

    def offset(rva):
        for i in range(number(pe + 6, 2)):
            section = sections + 40 * i
            delta = rva - number(section + 12)
            if 0 <= delta < number(section + 16):
                return number(section + 20) + delta
        raise ValueError("invalid .NET resource address")

    cli = offset(number(optional + 112 + 14 * 8))
    pos = offset(number(cli + 24))
    size = number(pos)
    require(0 < size <= number(cli + 28) - 4 and pos + 4 + size <= len(exe) and
            b"PaymentGo.Test.js\0" in exe, "missing .NET test resource")
    return exe[pos + 4:pos + 4 + size]


def desktop(files, arch):
    require(set(files) == DESKTOP, "unexpected desktop file set")
    checks = sums(files["SHA256SUMS.txt"])
    require(checks == {n: digest(b) for n, b in files.items() if n != "SHA256SUMS.txt"},
            "desktop checksums do not match")
    for n, sha in SDK_SHA.items():
        require(checks[n] == sha, "unexpected SDK file: " + n)
        if n.endswith(".dll"):
            # The two pinned .NET assemblies are AnyCPU, with an I386 PE header.
            check_pe(files[n], 0x14C, n)
    require(checks["WebView2Loader.dll"] == LOADER_SHA[arch], "unexpected WebView2 loader")
    for n in ("PaymentGo.exe", "WebView2Loader.dll"):
        check_pe(files[n], MACHINE[arch], n)
    metadata = json_object(files["metadata.json"])
    expected = dict(TOOLCHAIN, arch=arch, platform=arch)
    require(set(metadata) == set(expected) | {"signed", "compilerFileVersion", "testScriptSha256", "sourceSha256"} and
            all(metadata[k] == value for k, value in expected.items()) and metadata["signed"] is False and
            re.fullmatch(r"4\.1400\.\d+\.\d+", metadata["compilerFileVersion"]), "invalid desktop metadata")
    test_hash = metadata["testScriptSha256"]
    inputs = metadata["sourceSha256"]
    require(isinstance(inputs, dict) and set(inputs) == SOURCE_FILES and inputs["shell/PaymentGo.Test.js"] == test_hash
            and all(isinstance(value, str) and HASH.fullmatch(value) for value in inputs.values()),
            "invalid compiler input digests")
    require(HASH.fullmatch(test_hash) and test_hash != SMOKE_TEST, "missing or smoke-only embedded test")
    exe = files["PaymentGo.exe"]
    major, minor, patch = map(int, VERSION.split("."))
    # VS_FIXEDFILEINFO stores the version as two DWORDs: major.minor and patch.revision.
    version = struct.pack("<IIII", 0xFEEF04BD, 0x10000, major << 16 | minor, patch << 16)
    require(version in exe, "unexpected executable file version")
    require(digest(test_resource(exe)) == test_hash, "embedded test checksum mismatch")
    return test_hash


def inspect_text(name, data):
    require(not PRIVATE_TEXT.search(data) and b"\0" not in data, "possible private content: " + name)
    data.decode("utf-8-sig")


def note_name(name):
    safe_name(name)
    require(name.lower().endswith((".md", ".txt")) and all(
        not p.startswith(".") and not re.match(r"(?:qa|log|screenshot|secret|credentials?|cookie|session)(?:[-_.]|$)", p, re.I)
        for p in name.split("/")), "unexpected documentation path: " + name)


def overlay_names(names):
    missing = REQUIRED - set(names)
    require(not missing, "incomplete release overlay: " + ", ".join(sorted(missing)))
    for name in names:
        require(name in REQUIRED or EXTRA_CODE.fullmatch(name), "unexpected overlay path: " + name)


def runtime_index(pack, items, arch):
    """Return checksums relative to runtime/. The application overlay is separate."""
    raw = read(pack, items["dsh-files.sha256"])
    meta = json_object(read(pack, items["dsh-runtime.json"], CHUNK))
    require(meta["platform"] == "win32" and meta["cpu"] == arch and meta["dsh"] == DSH and
            meta["fileListSha256"] == digest(raw), "DSH version, architecture or file list mismatch")
    require(all(meta[k] == value for k, value in DSH_LOCKS.items()) and
            meta["externalLockSha256"] == EXTERNAL_LOCK[arch], "unexpected DSH source locks")
    index = sums(raw)
    require({"LICENSE", "THIRD_PARTY_NOTICES.md", "node_modules/@deepseek-ai/dsh/lib/bin.js"} <= set(index)
            and all(n in ("LICENSE", "THIRD_PARTY_NOTICES.md") or n.startswith("node_modules/") for n in index),
            "unexpected DSH package layout")
    require(len(index) == meta["files"] and sum(items[n].file_size for n in index) == meta["bytes"],
            "DSH file or byte count mismatch")
    native = {n for n in index if n.lower().endswith((".node", ".exe", ".dll"))}
    require(native == set(meta["nativeFiles"]) and len(native) == len(meta["nativeFiles"]), "DSH native file mismatch")
    pkg = json_object(read(pack, items["node_modules/@deepseek-ai/dsh/package.json"]))
    require(pkg["name"] == "@deepseek-ai/dsh" and pkg["version"] == DSH, "DSH entrypoint package mismatch")
    index.update({
        "node.exe": NODE_SHA[arch],
        "NODE-LICENSE.txt": "64baf6633cdbe45fcb8c0cabcb9c278b325b1ff1f828b51481d4e4e2b4c8c7c6",
        "dsh-files.sha256": digest(raw),
        "dsh-runtime.json": digest(read(pack, items["dsh-runtime.json"])),
    })
    return index


def runtime_file(name, first, arch):
    if name.lower().endswith((".exe", ".dll", ".node")):
        check_pe(first, MACHINE[arch], name)
    if first.startswith(b"PK\x03\x04"):
        prefix = "node_modules/@deepseek-ai/libreoffice-kit-win32-" + arch + "/program/"
        require(name in {prefix + rel for rel in (
            "presets/autotext/mytexts.bau", "presets/database/biblio.odb", "presets/database/evolocal.odb",
            "share/palette/standard.sop")}, "unexpected nested ZIP: " + name)
    require(not re.search(r"(?:^|/)(?:qa(?:-[^/]*)?/|\.env(?:\.|$)|\.npmrc$|(?:credentials?|auth)\.json$)"
                          r"|\.(?:zip|tar|gz|tgz|nupkg|sqlite|db|jsonl|pem|key|pfx|har|log)$", name, re.I),
            "unexpected runtime file: " + name)


def verify(path, arch):
    with zipfile.ZipFile(path) as pack:
        all_files = entries(pack)
        require(not pack.comment and len(all_files) == len(pack.infolist()) and
                all(n.startswith(ROOT) for n in all_files), "expected a single PaymentGo/ folder")
        files = {n[len(ROOT):]: info for n, info in all_files.items()}
        manifest = json_object(read(pack, files.pop("manifest.json")))
        require(set(manifest) == {"format", "product", "version", "arch", "sources", "files"} and
                manifest["format"] == 1 and manifest["arch"] == arch and manifest["version"] == VERSION and
                manifest["product"] == "PaymentGo", "wrong release metadata")
        sources = manifest["sources"]
        require(set(sources) == {"runtimeSha256", "overlaySha256", "resultSha256"} and
                all(HASH.fullmatch(v) for v in sources.values()), "invalid source checksums")
        expected = manifest["files"]
        require(isinstance(expected, dict) and set(expected) == set(files), "manifest does not cover every payload file")
        require({n for n in files if not n.startswith(("runtime/", "docs/"))} == DESKTOP,
                "unexpected desktop layout")
        shell = {n: read(pack, files[n]) for n in DESKTOP}
        desktop(shell, arch)
        rt = {n[8:]: info for n, info in files.items() if n.startswith("runtime/")}
        index = runtime_index(pack, rt, arch)
        overlay_names(set(rt) - set(index))
        warnings = []
        for name, info in files.items():
            rel = name[8:] if name.startswith("runtime/") else None
            if rel in index:
                with pack.open(info) as stream:
                    actual, first = transfer(stream)
                require(index[rel] == actual, "runtime checksum mismatch: " + rel)
                runtime_file(rel, first, arch)
                if rel.endswith("/koffi.exp") and PRIVATE_TEXT.search(first):
                    warnings.append("Upstream linker file contains a build path: " + rel)
            elif name in shell:
                actual = digest(shell[name])
            else:
                if rel is None:
                    note_name(name[5:])
                content = read(pack, info)
                inspect_text(name, content)
                actual = digest(content)
            require(expected[name] == actual, "manifest checksum mismatch: " + name)
    return {"arch": arch, "version": VERSION, "dsh": DSH, "node": NODE,
            "files": len(all_files), "sha256": file_digest(path),
            "sources": sources, "warnings": warnings}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    parser.add_argument("--arch", required=True, choices=MACHINE)
    args = parser.parse_args()
    try:
        print(json.dumps(verify(args.zip, args.arch), ensure_ascii=True))
    except (OSError, ValueError, TypeError, KeyError, zipfile.BadZipFile, RuntimeError) as error:
        sys.exit("Verification failed: " + str(error))


if __name__ == "__main__":
    main()
