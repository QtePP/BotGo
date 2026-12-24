"""One-command, offline Windows packaging for a clean UAT test account. No installation."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
from types import SimpleNamespace
import zipfile

sys.dont_write_bytecode = True
import uat_package as pkg
import verify as checks

ROOT = pkg.ROOT


def build(deps, output, arch):
    """Require the pinned inputs before building or running any app from the checkout."""
    checks.require(os.name == 'nt', 'use Windows for the host probe and native installer')
    checks.require(arch in pkg.RUNTIME, 'unsupported architecture')
    deps = deps.resolve(strict=True)
    output = output.absolute()
    checks.require(not str(output).startswith('\\\\') and len(str(output)) <= 110,
                   'choose a short local output path')
    csc = Path(os.environ['SystemRoot']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    sdk, compiler, runtime = deps/'webview.nupkg', deps/'compiler.nupkg', deps/('dsh-'+arch+'.zip')
    for file, expected in [(sdk, checks.TOOLCHAIN['webView2PackageSha256']),
                           (compiler, checks.TOOLCHAIN['compilerPackageSha256']),
                           (runtime, pkg.RUNTIME[arch]['archive'])]:
        checks.require(file.is_file() and not file.is_symlink() and checks.file_digest(file) == expected,
                       'unverified input ' + file.name)
    checks.require(csc.is_file(), 'Framework 4.8 x64 C# compiler required')
    output.mkdir(parents=True, exist_ok=False)
    work = output/'work'
    work.mkdir()
    overlay = work/'inputs.zip'
    pkg.publish(SimpleNamespace(command='inputs', out=overlay))
    src = work/'src'
    # The input archive was just generated from the source allowlist, never from an arbitrary path.
    with zipfile.ZipFile(overlay) as inputs:
        checks.require(set(inputs.namelist()) == pkg.SOURCE_FILES | pkg.RUNTIME_FILES, 'changed inputs')
        for name, source in pkg.checkout().items():
            checks.require(inputs.read(name) == source, 'input changed')
            path = src/name
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open('xb') as f:
                f.write(source)

    def run(*args):
        subprocess.run([str(x) for x in args], cwd=work, check=True, shell=False)

    def compile_helper(exe, source, references):
        path = work/(exe+'.exe')
        run(csc, '/nologo', '/noconfig', '/langversion:5', '/codepage:65001', '/target:exe',
            '/optimize+', '/platform:'+arch, '/out:'+str(path), '/reference:'+references, source)
        return path

    builder = compile_helper('BuildDesktop', src/'scripts/BuildDesktop.cs',
                             'System.dll,System.Core.dll,System.IO.Compression.dll,System.Web.Extensions.dll')
    folder = work/arch
    run(builder, src, sdk, compiler, arch, folder, '--uat')
    probe = compile_helper('HostProbe', ROOT/'tests/account/HostProbe.cs',
                           'System.dll,System.Core.dll,System.Web.Extensions.dll')
    report = work/('qa-'+arch)/'uat-probe.json'
    report.parent.mkdir()
    run(probe, folder/'PaymentGo.exe', overlay, runtime, report)
    result = work/'host-result.zip'
    with zipfile.ZipFile(result, 'x', compression=zipfile.ZIP_DEFLATED) as archive:
        for f in sorted(folder.iterdir())+[report]:
            checks.require(f.is_file() and not f.is_symlink(), 'invalid build output')
            archive.write(f, f.relative_to(work).as_posix())
    payload = work/'payload.zip'
    data = pkg.publish(SimpleNamespace(command='pack', arch=arch, runtime=runtime,
                                       overlay=overlay, result=result, out=payload))
    setup_builder = compile_helper('BuildSetup', ROOT/'installer/BuildSetup.cs','System.dll,System.Core.dll')
    deliver = output/'distribution'
    deliver.mkdir()
    setup = deliver/'PaymentGo-UAT-Setup.exe'
    run(setup_builder, ROOT, payload, setup, arch, pkg.VERSION)
    checks.require(list(deliver.iterdir()) == [setup], 'expected one setup file')
    data.update(setupSha256=checks.file_digest(setup), setupBytes=setup.stat().st_size)
    (output/'build.json').write_text(json.dumps(data, indent=2)+'\n', encoding='utf8')
    print(json.dumps(data))


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--deps', required=True, type=Path)
    cli.add_argument('--output', required=True, type=Path)
    cli.add_argument('--arch', choices=('x64',), default='x64')
    args = cli.parse_args()
    try:
        build(args.deps, args.output, args.arch)
    except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile,
            RuntimeError, subprocess.CalledProcessError) as error:
        sys.exit('No approved setup produced: '+str(error))
