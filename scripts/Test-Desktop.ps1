#requires -Version 5.1
# Windows PowerShell 5.1 / .NET Framework 4.8. Run in an approved, disposable desktop.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$ZipPath,
    [Parameter(Mandatory=$true)][string]$Sha256,
    [ValidateSet('Standard','Self','Pair','Recovery','All')][string]$Mode='Standard',
    [string]$WorkRoot=[IO.Path]::GetTempPath(),
    [string]$PeerZipPath='',
    [string]$PeerSha256=''
)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$stage='BOOT'
$runFolder=$null
$summary=[ordered]@{
    schema=1; product='PaymentGo'; mode=$Mode; ok=$false; stage=$stage
    utc=[DateTime]::UtcNow.ToString('o'); synthetic=$true; nativeArch='unknown'
    packages=@(); runs=@()
}
# The helper targets the ZIP format produced by scripts/assemble.py. The Central
# Directory retains link flags even on Framework builds lacking ExternalAttributes.
$helper=@'
using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Runtime.InteropServices;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

public static class PgReviewZip {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true, ExactSpelling=true)]
    static extern bool CreateDirectoryW(string name, IntPtr attributes);
    [DllImport("kernel32.dll", ExactSpelling=true)]
    static extern bool IsWow64Process2(IntPtr process, out ushort processType, out ushort nativeType);

    static void Check(bool ok, string label) {
        if (!ok) throw new InvalidDataException("PG_" + label);
    }
    public static string NativeArch() {
        ushort processType, native;
        Check(IsWow64Process2(new IntPtr(-1), out processType, out native), "OS_MACHINE");
        Check(native == 0x8664 || native == 0xaa64, "UNSUPPORTED_OS");
        return native == 0xaa64 ? "arm64" : "x64";
    }
    static void SafeFolder(string path) {
        for (DirectoryInfo d = new DirectoryInfo(path); d != null; d=d.Parent)
            Check(d.Exists && (d.Attributes & FileAttributes.ReparsePoint)==0, "DIRECTORY_OR_LINK");
    }
    static string Local(string path) {
        Check(Regex.IsMatch(path, @"\A[a-zA-Z]:[\\/]") && !path.Substring(2).Contains(":"), "LOCAL_PATH");
        string full=Path.GetFullPath(path);
        Check(new DriveInfo(Path.GetPathRoot(full)).DriveType == DriveType.Fixed, "LOCAL_DRIVE");
        return full;
    }
    public static string NewFolder(string parent, string name) {
        string full=Local(parent);
        SafeFolder(full);
        Check(Regex.IsMatch(name, @"\A[a-zA-Z0-9_-]{1,48}\z"), "FOLDER_NAME");
        string dst=Path.Combine(full,name);
        Check(CreateDirectoryW(dst,IntPtr.Zero), "NEW_FOLDER");
        SafeFolder(dst);
        return dst;
    }
    public static void CheckFile(string file) {
        SafeFolder(Path.GetDirectoryName(file));
        Check((File.GetAttributes(file)&(FileAttributes.ReparsePoint|FileAttributes.Directory))==0,"FILE_OR_LINK");
    }
    static string Digest(Stream s) {
        using(var sha=SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(s)).Replace("-","").ToLowerInvariant();
    }
    [DataContract] sealed class Manifest {
        [DataMember(IsRequired=true)] public int format;
        [DataMember(IsRequired=true)] public string product;
        [DataMember(IsRequired=true)] public string version;
        [DataMember(IsRequired=true)] public string arch;
        [DataMember(IsRequired=true)] public Dictionary<string,string> files;
    }
    static readonly Regex Invalid = new Regex(@"[\x00-\x1f<>:""\\|?*\x7f\u202a-\u202e\u2066-\u2069\ufffd]");
    static readonly Regex Device = new Regex(@"\A(?:aux|con|prn|nul|conin\$|conout\$|(?:com|lpt)[0-9\u00b9\u00b2\u00b3])(?:\s*\.|$)",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant);
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false,true);
    static string[] ReadNames(Stream stream, string dst) {
        long end=stream.Length-22;
        Check(end>0 && stream.Length<=640L*1024*1024,"ARCHIVE_SIZE");
        stream.Position=end;
        using (var r=new BinaryReader(stream,Utf8,true)) {
            Check(r.ReadUInt32()==0x06054b50 && r.ReadUInt32()==0,"ZIP_END");
            int count=r.ReadUInt16();
            Check(count>0 && count<=50000 && r.ReadUInt16()==count,"ENTRY_COUNT");
            long size=r.ReadUInt32(), offset=r.ReadUInt32();
            Check(size+offset==end && r.ReadUInt16()==0,"CENTRAL_DIR");
            stream.Position=offset;
            var names=new string[count];
            var files=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var folders=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
            long total=0;
            for(int i=0;i<count;++i) {
                Check(r.ReadUInt32()==0x02014b50,"ZIP_ENTRY");
                stream.Position+=4;
                ushort flags=r.ReadUInt16();
                Check((flags & ~0x800)==0 && r.ReadUInt16()==8,"ZIP_METHOD");
                stream.Position+=12;
                long length=r.ReadUInt32(); total+=length;
                Check(length<=256L*1024*1024 && total<=1200L*1024*1024,"PAYLOAD_SIZE");
                int n=r.ReadUInt16();
                Check(n>0 && n<=2048 && r.ReadUInt16()==0 && r.ReadUInt16()==0 && r.ReadUInt16()==0,"ZIP_FORMAT");
                stream.Position+=2;
                // Exact regular-file mode 0100644. Reject symlinks, reparse points and special files.
                Check(r.ReadUInt32()==0x81a40000 && r.ReadUInt32()<offset,"ZIP_LINK");
                string name=Utf8.GetString(r.ReadBytes(n));
                Check(name.StartsWith("PaymentGo/",StringComparison.Ordinal) && !Invalid.IsMatch(name) &&
                      name.IsNormalized() && name.Length<=512,"ZIP_NAME");
                Check(dst.Length+name.Length+1<260,"USE_SHORT_WORKROOT");
                string[] parts=name.Split('/');
                string prefix="";
                for (int j=0;j<parts.Length;++j) {
                    string part=parts[j];
                    Check(part.Length>0 && part.Length<=255 && !part.EndsWith(".") && !part.EndsWith(" ") && !Device.IsMatch(part),"ZIP_COMPONENT");
                    prefix+=(j==0 ? "" : "/")+part;
                    if(j==parts.Length-1) {
                        Check(!folders.ContainsKey(prefix) && files.Add(prefix),"FILE_ALIAS");
                    } else {
                        string prior;
                        Check(!files.Contains(prefix) && (!folders.TryGetValue(prefix,out prior)||prior==prefix),"FOLDER_ALIAS");
                        folders[prefix]=prefix;
                    }
                }
                names[i]=name;
            }
            Check(stream.Position==end,"CENTRAL_LENGTH");
            return names;
        }
    }
    static void CopyBounded(ZipArchiveEntry e, Stream destination, byte[] buffer) {
        long size=0;
        using(Stream src=e.Open()) {
            int n;
            while((n=src.Read(buffer,0,buffer.Length))>0) {
                size+=n;
                Check(size<=e.Length,"EXPANDED_LENGTH");
                destination.Write(buffer,0,n);
            }
        }
        Check(size==e.Length,"PAYLOAD_TRUNCATED");
        destination.Position=0;
    }
    public static string Unpack(string path, string expected, string dst) {
        string source=Local(path);
        CheckFile(source); SafeFolder(dst);
        Check(Regex.IsMatch(expected,@"\A[0-9A-Fa-f]{64}\z"),"DIGEST_FORMAT");
        using(var file=new FileStream(source,FileMode.Open,FileAccess.Read,FileShare.Read)) {
            Check(file.Length<=640L*1024*1024,"ARCHIVE_SIZE");
            Check(String.Equals(Digest(file),expected,StringComparison.OrdinalIgnoreCase),"SHA256_MISMATCH");
            string[] names=ReadNames(file,dst);
            file.Position=0;
            using(var zip=new ZipArchive(file,ZipArchiveMode.Read,true,Utf8)) {
                Check(zip.Entries.Count==names.Length,"ZIP_ENTRY_COUNT");
                var entry=zip.GetEntry("PaymentGo/manifest.json");
                Check(entry!=null && entry.Length>0 && entry.Length<=16*1024*1024,"MANIFEST");
                byte[] buffer=new byte[65536];
                Manifest manifest;
                using(var content=new MemoryStream()) {
                    CopyBounded(entry,content,buffer);
                    var config=new DataContractJsonSerializerSettings{UseSimpleDictionaryFormat=true,MaxItemsInObjectGraph=500000};
                    manifest=(Manifest)new DataContractJsonSerializer(typeof(Manifest),config).ReadObject(content);
                }
                Check(manifest.format==1 && manifest.product=="PaymentGo" && manifest.version=="0.2.1" &&
                      (manifest.arch=="arm64"||manifest.arch=="x64") && manifest.files.Count+1==names.Length,"MANIFEST_FIELDS");
                foreach (string key in new[]{"PaymentGo.exe","WebView2Loader.dll","runtime/node.exe","runtime/launch.mjs",
                    "runtime/portal-bridge.mjs","runtime/rehearsal/native.mjs","runtime/rehearsal/pipeline.mjs",
                    "runtime/plugins/desk/client.js","runtime/plugins/hilog/client.js","runtime/plugins/connectors/index.js",
                    "runtime/node_modules/@deepseek-ai/dsh/lib/bin.js"})
                    Check(manifest.files.ContainsKey(key),"REQUIRED_FILE");
                HashSet<string> made=new HashSet<string>(StringComparer.Ordinal);
                made.Add(dst);
                for(int i=0;i<names.Length;++i) {
                    var e=zip.Entries[i];
                    string name=names[i];
                    Check(e.FullName==name,"ZIP_DECODE");
                    string target=Path.GetFullPath(Path.Combine(dst,name.Replace('/','\\')));
                    Check(target.StartsWith(dst+"\\",StringComparison.Ordinal),"PATH_ESCAPE");
                    string dir=Path.GetDirectoryName(target);
                    if (!made.Contains(dir)) {
                        var stack=new Stack<string>();
                        for (string d=dir;!made.Contains(d);d=Path.GetDirectoryName(d))stack.Push(d);
                        while(stack.Count>0) {
                            string d=stack.Pop();
                            Check(CreateDirectoryW(d,IntPtr.Zero),"NEW_DIRECTORY");
                            made.Add(d);
                        }
                    }
                    SafeFolder(dir);
                    using(var output=new FileStream(target,FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None)) {
                        CopyBounded(e,output,buffer);
                        if(name!="PaymentGo/manifest.json") {
                            string sha;
                            Check(manifest.files.TryGetValue(name.Substring(10),out sha) && Digest(output)==sha,"FILE_DIGEST");
                        }
                    }
                }
                return manifest.arch;
            }
        }
    }
}
'@

function Assert-PgCheck([bool]$Condition, [string]$Code) {
    if (-not $Condition) { throw ('PG_' + $Code) }
}

function Assert-PgTrue($Record, [string[]]$Keys) {
    foreach ($key in $Keys) {
        $field=$Record.PSObject.Properties[$key]
        Assert-PgCheck ($null -ne $field -and $field.Value -is [bool] -and $field.Value) ('FLAG_' + $key.ToUpperInvariant())
    }
}

function Get-PgAbsolute([string]$Value) {
    if ([IO.Path]::IsPathRooted($Value)) { return $Value }
    return [IO.Path]::Combine($PWD.Path,$Value)
}

function Expand-PgPackage([string]$Name, [string]$Path, [string]$Digest) {
    $script:stage='VERIFY_' + $Name
    $base=[PgReviewZip]::NewFolder($runFolder,$Name)
    $arch=[PgReviewZip]::Unpack((Get-PgAbsolute $Path),$Digest,$base)
    $execution=if ($arch -eq $summary.nativeArch) { 'native' } else { 'emulated' }
    Assert-PgCheck ($execution -eq 'native' -or ($summary.nativeArch -eq 'arm64' -and $arch -eq 'x64')) 'OS_ARCH'
    $summary.packages+=@([ordered]@{slot=$Name; sha256=$Digest.ToLowerInvariant(); arch=$arch; execution=$execution})
    return [pscustomobject]@{Exe=[IO.Path]::Combine($base,'PaymentGo','PaymentGo.exe'); Arch=$arch; Execution=$execution}
}

function Start-PgDesktop([string]$Role, $Package, [string]$Parent) {
    $script:stage='START_' + $Role
    $argsByRole=@{Self='--self-test'; A='--pair-test-a'; B='--pair-test-b'; Recovery='--recovery-test'}
    Assert-PgCheck ($argsByRole.ContainsKey($Role)) 'ROLE'
    $dir=[PgReviewZip]::NewFolder($Parent,$Role)
    [PgReviewZip]::CheckFile($Package.Exe)
    $start=[Diagnostics.ProcessStartInfo]::new()
    $start.FileName=$Package.Exe
    $start.WorkingDirectory=$dir
    $start.Arguments=$argsByRole[$Role]
    $start.UseShellExecute=$true
    $clock=[Diagnostics.Stopwatch]::StartNew()
    $proc=[Diagnostics.Process]::Start($start)
    Assert-PgCheck ($null -ne $proc) 'PROCESS_START'
    $row=[ordered]@{role=$Role; arch=$Package.Arch; execution=$Package.Execution; shellPid=$proc.Id; ok=$false}
    $summary.runs+=@($row)
    return [pscustomobject]@{Role=$Role; Process=$proc; Clock=$clock; Directory=$dir; Row=$row}
}

function Assert-PgCleanup($Cleanup,[bool]$Interrupted,[bool]$Last) {
    Assert-PgTrue $Cleanup @('nodeExited','jobEmpty','browserExited')
    foreach ($name in @('interrupted','forced','stopSent','stopObserved','rootRemoved')) {
        $expected=if ($name -in @('stopSent','stopObserved')) {-not $Interrupted} elseif ($name -eq 'rootRemoved') {$Last} else {$Interrupted}
        Assert-PgCheck ($Cleanup.$name -is [bool] -and $Cleanup.$name -eq $expected) ('CLEAN_' + $name.ToUpperInvariant())
    }
    $code=if ($Interrupted) {125} else {0}
    Assert-PgCheck ($Cleanup.nodeExitCode -eq $code) 'NODE_EXIT'
}

function Assert-PgSession([string]$Digest) {
    Assert-PgCheck ($Digest -cmatch '\A[0-9a-f]{12}\z') 'SESSION_DIGEST'
}

function Read-PgReport($Run) {
    $script:stage='REPORT_' + $Run.Role
    $row=$Run.Row
    $reportFile=[IO.FileInfo]::new([IO.Path]::Combine($Run.Directory,'desktop-report.json'))
    [PgReviewZip]::CheckFile($reportFile.FullName)
    Assert-PgCheck ($reportFile.Length -gt 0 -and $reportFile.Length -le 1MB) 'REPORT_SIZE'
    $r=ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($reportFile.FullName,[Text.Encoding]::UTF8))
    Assert-PgCheck ($row.exitCode -eq 0) 'APPLICATION_EXIT'
    Assert-PgTrue $r @('ok','inPrivate','isolated','loaded')
    Assert-PgTrue $r.check @('ok','done')
    Assert-PgCheck ($r.shellPid -eq $row.shellPid -and $r.nodePid -gt 0 -and $r.browserPid -gt 0) 'PROCESS_BINDING'
    Assert-PgCheck ($r.architecture -ceq $row.arch -and $r.process -ceq $row.arch -and $r.nodeArchitecture -ceq $row.arch) 'PROCESS_ARCH'
    Assert-PgCheck ($r.nodeVersion -ceq '24.24.0' -and $r.runtime -cmatch '\A[0-9]+(\.[0-9]+){3}\z') 'RUNTIME'
    Assert-PgCheck ($r.elapsedMs -gt 0 -and $r.elapsedMs -le 195000) 'TIME_BUDGET'
    Assert-PgCleanup $r.cleanup $false $true
    $row.nodePid=[int]$r.nodePid
    $row.browserPid=[int]$r.browserPid
    $row.nodeVersion=$r.nodeVersion
    $row.webView2=$r.runtime
    $row.ms=[int]$r.elapsedMs
    $row.checks=@($r.check.checks).Count
    $row.clean=$true
    Assert-PgCheck ($row.checks -gt 0) 'CHECKS_EMPTY'
    if ($Run.Role -in @('A','B')) {
        Assert-PgTrue $r @('pairComplete','peerDone','offerDone','receiptDone')
        Assert-PgCheck ($r.pairRole -ceq $Run.Role -and $r.check.role -ceq $Run.Role -and -not $r.restarted) 'PAIR_ROLE'
        Assert-PgCheck ($r.check.checks -ccontains 'reject repeated envelope') 'PAIR_DUPLICATE'
        if ($Run.Role -eq 'A') {
            Assert-PgCheck ($r.check.checks -ccontains 'receipt matches offer' -and $r.check.checks -ccontains 'A no hidden rerun') 'PAIR_MATCH'
            $sid=$r.check.originSession
        } else {
            Assert-PgCheck ($r.check.checks -ccontains 'B actual DSH receipt' -and $r.check.checks -ccontains 'B no implicit prompt') 'PAIR_EVIDENCE'
            $sid=$r.check.receiverSession
        }
        Assert-PgSession $sid
        $row.session=$sid
        $row.pairComplete=$true
    } else {
        Assert-PgTrue $r @('restartRequested','restarted','restartPassed','newNodePid','newBrowserPid')
        Assert-PgTrue $r.firstCheck @('done','ok','restart')
        Assert-PgTrue $r.check @('reopened')
        Assert-PgCheck ($r.firstNodePid -gt 0 -and $r.firstBrowserPid -gt 0 -and $r.nodePid -ne $r.firstNodePid -and $r.browserPid -ne $r.firstBrowserPid) 'NEW_PROCESSES'
        $recovery=$Run.Role -eq 'Recovery'
        Assert-PgCleanup $r.firstCleanup $recovery $false
        $row.firstChecks=@($r.firstCheck.checks).Count
        $row.firstNodePid=[int]$r.firstNodePid
        $row.firstBrowserPid=[int]$r.firstBrowserPid
        $row.firstExitCode=[int]$r.firstCleanup.nodeExitCode
        $row.sessionDigests=[ordered]@{}
        $keys=if ($recovery) { @('owner','inFlight') } else { @('owner','receiver','other') }
        foreach ($k in $keys) {
            Assert-PgSession $r.firstCheck.$k
            Assert-PgCheck ($r.firstCheck.$k -ceq $r.check.$k -and $row.sessionDigests.Values -cnotcontains $r.check.$k) 'SESSION_CONTINUITY'
            $row.sessionDigests[$k]=$r.check.$k
        }
        if ($recovery) {
            Assert-PgTrue $r @('recoveryTest','recoveryJobReaped','recoveryPassed')
            Assert-PgCheck ($r.firstCheck.checks -ccontains 'interrupt only own live stream' -and $r.check.checks -ccontains 'no repeated execution after recovery') 'NO_RECOVERY_REPLAY'
            $row.recoveryPassed=$true
        } else {
            Assert-PgTrue $r @('guardTest','guardRejected','guardClean','guardJobEmpty')
            Assert-PgCheck ($r.guardExitCode -eq 1 -and $r.guardPid -gt 0 -and $r.guardPid -ne $r.firstNodePid) 'SAME_ROOT_GUARD'
            Assert-PgCheck ($r.firstCheck.partialFrames -gt 1 -and $r.firstCheck.hilogChecks -ge 15 -and $r.firstCheck.hilogRecords -eq 455) 'PLUGIN_AND_STREAM'
            Assert-PgCheck ($r.firstCheck.checks -ccontains 'reply to original session' -and $r.check.checks -ccontains 'exact one new turn') 'ORIGINAL_SESSION'
            foreach ($required in @('native portal lifetime','native retained DSH receipt','native close race',
                    'native no-tab pipeline','native isolation','ambiguous reply refused',
                    'pinned draft cannot read replacement','explicit reopen is a new instance',
                    'late send preserves portal','late result does not change view')) {
                $code='MISSING_' + ($required.ToUpperInvariant() -replace '[- ]','_')
                Assert-PgCheck ($r.firstCheck.checks -ccontains $required) $code
            }
            $tag=$r.firstCheck.PSObject.Properties['runReceiptTag']
            $reopenedTag=$r.check.PSObject.Properties['runReceiptTag']
            Assert-PgCheck ($null -ne $tag -and $null -ne $reopenedTag -and $tag.Value -is [string] -and $tag.Value -cmatch '\A[0-9a-f]{12}\z' -and $reopenedTag.Value -is [string] -and $tag.Value -ceq $reopenedTag.Value) 'RUN_RECEIPT_CONTINUITY'
            $row.runReceiptTag=$tag.Value
            $row.guardRejected=$true
            $row.hilogChecks=[int]$r.firstCheck.hilogChecks
        }
    }
    $row.ok=$true
}

function Invoke-PgSuite([string]$Kind,$Primary,$Secondary) {
    $started=@()
    try {
        if ($Kind -eq 'Pair') {
            $pairRoot=[PgReviewZip]::NewFolder($runFolder,'Pair')
            $started+=@(Start-PgDesktop 'A' $Primary $pairRoot)
            $started+=@(Start-PgDesktop 'B' $Secondary $pairRoot)
        } else {
            $started+=@(Start-PgDesktop $Kind $Primary $runFolder)
        }
    } finally {
        # Do not terminate arbitrary PIDs. Each shell has its own 180 s deadline.
        foreach ($run in $started) {
            $remaining=[Math]::Max(0,195000-[int]$run.Clock.ElapsedMilliseconds)
            $run.Row.timedOut=-not $run.Process.WaitForExit($remaining)
            if (-not $run.Row.timedOut) { $run.Row.exitCode=$run.Process.ExitCode }
            $run.Process.Dispose()
        }
    }
    foreach ($run in $started) {
        $script:stage='WAIT_' + $run.Role
        Assert-PgCheck (-not $run.Row.timedOut) 'DESKTOP_TIMEOUT'
        Read-PgReport $run
    }
    if ($Kind -eq 'Pair') {
        $script:stage='COMPARE_PAIR'
        $a=$started[0].Row
        $b=$started[1].Row
        $ids=@($a.shellPid,$a.nodePid,$a.browserPid,$b.shellPid,$b.nodePid,$b.browserPid)
        Assert-PgCheck (@($ids | Sort-Object -Unique).Count -eq 6 -and $a.session -cne $b.session) 'PAIR_ISOLATION'
        $summary.pairIsolated=$true
    }
    [Console]::WriteLine('PASS ' + $Kind)
}

try {
    Assert-PgCheck ($PSVersionTable.PSEdition -eq 'Desktop' -and $PSVersionTable.PSVersion.Major -eq 5) 'WINDOWS_POWERSHELL'
    Assert-PgCheck (([bool]$PeerZipPath -eq [bool]$PeerSha256) -and (-not $PeerZipPath -or $Mode -in @('Pair','Standard','All'))) 'PEER_ARGUMENTS'
    $stage='LOAD_FRAMEWORK'
    Add-Type -TypeDefinition $helper -Language CSharp -ReferencedAssemblies @('System.dll','System.Core.dll','System.IO.Compression.dll','System.Runtime.Serialization.dll','System.Xml.dll') -WarningAction SilentlyContinue
    $stage='WORKROOT'
    $name='pg-' + [Guid]::NewGuid().ToString('N').Substring(0,12)
    $runFolder=[PgReviewZip]::NewFolder((Get-PgAbsolute $WorkRoot),$name)
    $summary.run=$name
    [Console]::WriteLine('Run: ' + $name)
    $summary.nativeArch=[PgReviewZip]::NativeArch()
    $main=Expand-PgPackage 'Main' $ZipPath $Sha256
    $peer=if ($PeerZipPath) {Expand-PgPackage 'Peer' $PeerZipPath $PeerSha256} else {$main}
    if ($Mode -in @('Standard','Self','All')) {Invoke-PgSuite 'Self' $main $null}
    if ($Mode -in @('Standard','Pair','All')) {Invoke-PgSuite 'Pair' $main $peer}
    if ($Mode -in @('Recovery','All')) {Invoke-PgSuite 'Recovery' $main $null}
    $stage='COMPLETE'
    $summary.ok=$true
} catch {
    $message=$_.Exception.GetBaseException().Message
    $summary.failure=if ($message -cmatch '\APG_[A-Z0-9_]+\z') {$message} else {'PG_STAGE_FAILED'}
    [Console]::WriteLine('FAIL ' + $stage + ' ' + $summary.failure)
} finally {
    $summary.stage=$stage
    if ($null -ne $runFolder) {
        try {
            $result=[IO.Path]::Combine($runFolder,'summary.json')
            $out=[IO.File]::Open($result,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
            try {
                $bytes=[Text.Encoding]::UTF8.GetBytes((ConvertTo-Json -InputObject $summary -Depth 8))
                $out.Write($bytes,0,$bytes.Length)
            } finally { $out.Dispose() }
            [Console]::WriteLine('Summary: ' + $summary.run + '\summary.json')
        } catch {
            $summary.ok=$false
            [Console]::WriteLine('FAIL SUMMARY_WRITE')
        }
    }
}
if (-not $summary.ok) {exit 1}
exit 0
