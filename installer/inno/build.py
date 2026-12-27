"""Build a standalone, current-user BotGo UAT installer with a local ISCC 7 or 6."""
import argparse
import ctypes
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parents[1] / "scripts"))
import assemble
import uat_package
import verify as checks
from verify import require

VERSION = uat_package.VERSION
FLAVOR = uat_package.FLAVOR
SETUP = "BotGo-UAT-Setup.exe"
TEMPLATE = HERE / "PaymentGo-UAT.iss"
MARKER = "#error Missing verified files. Use build.py."


def local(path):
    """Disallow remote volumes, streams, links and junctions before reading input."""
    path = Path(os.path.abspath(path))
    if os.name == "nt":
        require(re.fullmatch(r"[a-zA-Z]:", path.drive) and ":" not in str(path)[2:] and
                ctypes.windll.kernel32.GetDriveTypeW(path.anchor) == 3, "use a local fixed drive")
    for item in reversed((path, *path.parents)):
        regular(item)
    return path


def regular(path):
    info = path.lstat()
    require(not getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT and
            (stat.S_ISDIR(info.st_mode) or (stat.S_ISREG(info.st_mode) and info.st_nlink == 1)),
            "links, reparse points and special files are forbidden")
    return info


def compiler_major(file):
    """Read VS_FIXEDFILEINFO without running the compiler."""
    version = ctypes.windll.version
    size = version.GetFileVersionInfoSizeW(str(file), None)
    require(0 < size <= checks.CHUNK, "missing ISCC version information")
    data = ctypes.create_string_buffer(size)
    ptr, length = ctypes.c_void_p(), ctypes.c_uint()
    require(version.GetFileVersionInfoW(str(file), 0, size, data) and
            version.VerQueryValueW(data, "\\", ctypes.byref(ptr), ctypes.byref(length)) and
            ptr.value and length.value >= 52, "cannot read ISCC version information")
    fields = ctypes.cast(ptr, ctypes.POINTER(ctypes.c_uint32))
    require(fields[0] == 0xFEEF04BD, "invalid ISCC version information")
    return fields[2] >> 16


def resolve_compiler(explicit):
    if explicit is not None:
        require(explicit.is_absolute() and explicit.name.lower() == "iscc.exe",
                "--compiler must be an absolute path to ISCC.exe")
        candidates = [(explicit, None)]
    else:
        roots = dict.fromkeys(os.environ[key] for key in
                              ("ProgramW6432", "ProgramFiles", "ProgramFiles(x86)") if os.environ.get(key))
        candidates = [(Path(root) / ("Inno Setup " + str(v)) / "ISCC.exe", v)
                      for v in (7, 6) for root in roots if Path(root).is_absolute()]
    for path, expected in candidates:
        try:
            file = local(path)
        except FileNotFoundError:
            continue
        require(file.is_file(), "expected a regular ISCC.exe file")
        major = compiler_major(file)
        require(major in (6, 7) and expected in (None, major), "unexpected ISCC version")
        return file, major
    raise ValueError("No ISCC 7 or 6 found. Specify the installed compiler with --compiler.")


def manifest_files(stage, arch, pin):
    require(stage.name == "PaymentGo" and stage.is_dir(), "expected an assembled PaymentGo directory")
    require(checks.HASH.fullmatch(pin), "expected independently approved SHA-256 of manifest.json")
    path = stage / "manifest.json"
    info = regular(path)
    require(stat.S_ISREG(info.st_mode) and 0 < info.st_size <= 16 * checks.CHUNK, "invalid manifest")
    raw = path.read_bytes()
    require(checks.digest(raw) == pin, "manifest does not match the approved SHA-256")
    doc = checks.json_object(raw)
    require(type(doc.get("format")) is int and doc["format"] == 1 and doc.get("product") == "PaymentGo"
            and doc.get("version") == VERSION and doc.get("flavor") == FLAVOR and doc.get("arch") == arch,
            "expected PaymentGo 0.3.0 account-uat for the requested architecture")
    files = doc.get("files")
    require(isinstance(files, dict) and 0 < len(files) < 50000 and "manifest.json" not in files and
            checks.DESKTOP <= set(files) and {"runtime/launch.mjs", "runtime/node.exe"} <= set(files),
            "incomplete desktop or runtime manifest")
    for name, sha in files.items():
        checks.safe_name(checks.ROOT + name)
        require(isinstance(sha, str) and checks.HASH.fullmatch(sha), "invalid manifest checksum")
        require("{#" not in name and not name.lower().endswith((".pfx", ".p12", ".pem", ".key", ".pvk", ".snk")),
                "unsafe installation filename")
    return {**files, "manifest.json": pin}


def freeze(stage, arch, pin, archive):
    """Freeze exactly the approved tree. Never compile from the mutable original."""
    expected = manifest_files(stage, arch, pin)
    folders = {parent.as_posix() for name in expected for parent in Path(name).parents}
    pending, seen, size = [stage], set(), 0
    with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as out:
        while pending:
            folder = pending.pop()
            for path in folder.iterdir():
                name = path.relative_to(stage).as_posix()
                info = regular(path)
                if stat.S_ISDIR(info.st_mode):
                    require(name in folders, "unexpected directory in stage")
                    pending.append(path)
                    continue
                require(name in expected and name not in seen, "unexpected file in stage")
                size += info.st_size
                require(info.st_size <= 256 * checks.CHUNK and size <= 1200 * checks.CHUNK, "stage too large")
                with path.open("rb") as src, out.open(assemble.entry(name), "w") as dest:
                    sha, _ = checks.transfer(src, dest)
                require(sha == expected[name], "file differs from approved manifest: " + name)
                seen.add(name)
    require(seen == set(expected), "missing files from approved manifest")
    result = uat_package.verify(archive, arch)
    require(result["flavor"] == FLAVOR and result["version"] == VERSION and result["arch"] == arch,
            "unexpected UAT verification result")
    with zipfile.ZipFile(archive) as pack:
        metadata = checks.json_object(pack.read(checks.ROOT + "metadata.json"))
        require(metadata.get("entryPoint") == "PaymentGo.Program" and metadata.get("flavor") == FLAVOR and
                metadata.get("version") == VERSION and metadata.get("arch") == arch, "wrong login host")
    return expected, result.get("warnings", [])


def file_entries(archive, expected, work):
    """Only numbered sources enter ISCC. Destinations retain exact manifest spelling."""
    payload = work / "payload"
    payload.mkdir()
    rows = []
    with zipfile.ZipFile(archive) as pack:
        for i, name in enumerate(sorted(expected)):
            source = f"{i:05d}.bin"
            with pack.open(checks.ROOT + name) as src, (payload / source).open("xb") as dest:
                sha, _ = checks.transfer(src, dest)
            require(sha == expected[name], "frozen payload changed")
            parent, _, basename = name.replace("{", "{{").replace("/", "\\").rpartition("\\")
            target = "{app}" + ("\\" + parent if parent else "")
            rows.append(f'Source: "payload\\{source}"; DestDir: "{target}"; DestName: "{basename}"; Flags: ignoreversion')
    return "\n".join(rows)


def compile_iss(work, tool, arch, entries=None):
    template = TEMPLATE.read_text(encoding="utf-8-sig")
    require(template.count(MARKER) == 1, "missing or ambiguous template marker")
    icon = local(uat_package.ROOT / "shell" / "PaymentGo.ico").read_bytes()
    require(checks.digest(icon) == uat_package.ICON_SHA, "unexpected BotGo installer icon")
    (work / "BotGo.ico").write_bytes(icon)
    flags = f'#define ReleaseVersion "{VERSION}"\n#define TargetArch "{arch}"\n'
    # The final file triggers the registration even when the user suppresses shortcuts.
    rows = entries
    if entries is None:
        (work / "sample.bin").write_bytes(b"syntax check")
        rows = 'Source: "sample.bin"; DestDir: "{app}"; DestName: "sample.txt"; Flags: ignoreversion'
    require(rows, "empty installer payload")
    script = work / "compile.iss"
    script.write_text(flags + template.replace(MARKER, rows + "; AfterInstall: PublishProtocol"),
                      encoding="utf-8-sig")
    dest = work / "compiled"
    dest.mkdir()
    # ISCC may clean the configured output directory even in check mode.
    subprocess.run([str(tool), "/O" + str(dest), "/O-" if entries is None else "/O+", script.name],
                   cwd=work, check=True)
    if entries is None:
        require(not list(dest.iterdir()), "template check unexpectedly generated output")
        return None
    exe = dest / SETUP
    require(list(dest.iterdir()) == [exe] and regular(exe).st_size >= 64 and exe.is_file(),
            "expected one nonempty BotGo-UAT-Setup.exe")
    with exe.open("rb") as stream:
        header = stream.read(65536)
    offset = int.from_bytes(header[60:64], "little")
    require(header.startswith(b"MZ") and 64 <= offset <= len(header) - 24 and
            header[offset:offset + 4] == b"PE\0\0", "invalid setup executable")
    return exe


def temp_root():
    # macOS exposes its private temporary directory through the system /var symlink.
    temporary = Path(tempfile.gettempdir())
    return local(temporary if os.name == "nt" else temporary.resolve(strict=True))


def run(args):
    tool, major = (None, None) if args.verify_only else resolve_compiler(args.compiler)
    if args.check_template:
        for arch in checks.MACHINE:
            with tempfile.TemporaryDirectory(prefix="pg-check-", dir=temp_root()) as scratch:
                compile_iss(Path(scratch), tool, arch)
        return {"mode": "template-only", "iscc": major, "architectures": list(checks.MACHINE)}
    stage = local(args.stage)
    parent = local(args.out) if args.out else temp_root()
    require(parent.is_dir() and stage != parent and stage not in parent.parents,
            "use an existing output or temporary directory outside the stage")
    target = parent / SETUP
    if not args.verify_only:
        require(not os.path.lexists(target), "output exists, use a new output directory")
    with tempfile.TemporaryDirectory(prefix="pg-inno-", dir=parent) as scratch:
        work = Path(scratch)
        archive = work / "frozen.zip"
        expected, warnings = freeze(stage, args.arch, args.manifest_sha256.lower(), archive)
        report = {"mode": "verified-stage", "arch": args.arch, "version": VERSION, "flavor": FLAVOR,
                  "files": len(expected), "manifestSha256": expected["manifest.json"], "warnings": warnings}
        if args.verify_only:
            return report
        exe = compile_iss(work, tool, args.arch, file_entries(archive, expected, work))
        report.update(mode="installer", iscc=major, setup=str(target), sha256=checks.file_digest(exe),
                      bytes=exe.stat().st_size)
        # Windows rename refuses to replace even a concurrently published setup.
        if os.name == "nt":
            os.rename(exe, target)
        else:
            os.link(exe, target)
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check-template", action="store_true", help="ISCC syntax check, no payload or output")
    mode.add_argument("--verify-only", action="store_true", help="verify the approved stage without ISCC")
    parser.add_argument("--stage", type=Path, help="extracted PaymentGo directory")
    parser.add_argument("--manifest-sha256", help="approved SHA-256 of PaymentGo/manifest.json")
    parser.add_argument("--arch", choices=checks.MACHINE)
    parser.add_argument("--out", type=Path, help="existing output directory, no previous setup")
    parser.add_argument("--compiler", type=Path, help="absolute path to installed ISCC.exe")
    args = parser.parse_args()
    if args.check_template:
        if any((args.stage, args.manifest_sha256, args.arch, args.out)):
            parser.error("--check-template accepts only --compiler")
    elif not (args.stage and args.arch and args.manifest_sha256):
        parser.error("specify --stage, --manifest-sha256 and --arch")
    elif args.verify_only:
        if args.out or args.compiler:
            parser.error("--verify-only does not use --out or --compiler")
    elif not args.out:
        parser.error("specify --out")
    if os.name != "nt" and not args.verify_only:
        parser.error("ISCC requires Windows. Use --verify-only for portable stage checks.")
    try:
        print(json.dumps(run(args), ensure_ascii=True))
    except (OSError, ValueError, KeyError, TypeError, RuntimeError, zipfile.BadZipFile,
            subprocess.CalledProcessError) as error:
        sys.exit("Inno build refused: " + str(error))


if __name__ == "__main__":
    main()
