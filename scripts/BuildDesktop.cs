// Build this tool with .NET Framework C# 5. Roslyn compiles the PaymentGo desktop shell.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

internal static class BuildDesktop
{
    private const string Version = "0.2.1";
    private static readonly string[] Sources = {
        "PaymentGo.cs", "WinHostJob.cs", "WinHostWindow.cs", "WinHostPage.cs", "WinHostPair.cs",
        "WinPortalPane.cs", "WinPortalOwner.cs"
    };
    // Release inputs are explicit. In particular, never walk a tree of tests or sample providers.
    private static readonly string[] AccountSources = {
        "account/DesktopAuth.cs", "account/HttpsDesktopApi.cs", "account/AuthWebView.cs",
        "account/UatInstance.cs", "account/UatProgram.cs", "account/UatWindow.cs", "account/SignInView.cs"
    };
    private const string WebViewVersion = "1.0.4402.50";
    private const string WebViewHash = "ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b";
    private const string CompilerVersion = "4.14.0";
    private const string CompilerHash = "941a9cf3ea618d88d01a3dd6b1a45a06bcf07716a9f81ce4031caa3edd24a845";
    private static readonly Encoding Utf8 = new UTF8Encoding(false, true);

    private static readonly string[] CompilerFiles = {
        "csc.exe", "csc.exe.config", "csc.rsp",
        "Microsoft.CodeAnalysis.dll", "Microsoft.CodeAnalysis.CSharp.dll",
        "System.Buffers.dll", "System.Collections.Immutable.dll", "System.Memory.dll",
        "System.Reflection.Metadata.dll", "System.Runtime.CompilerServices.Unsafe.dll",
        "System.Text.Encoding.CodePages.dll", "System.Threading.Tasks.Extensions.dll",
        "System.Numerics.Vectors.dll"
    };

    private static int Main(string[] args)
    {
        bool uat = args.Length == 6 && args[5] == "--uat";
        if (!uat && args.Length != 5)
        {
            Console.Error.WriteLine("Usage: BuildDesktop.exe <repoRoot> <webview.nupkg> <compiler.nupkg> <arch> <newOutputFolder> [--uat]");
            return 2;
        }
        try
        {
            string arch = args[3].ToLowerInvariant();
            if (arch != "arm64" && arch != "x64") throw new ArgumentException("Expected arm64 or x64.");
            string output = LocalPath(args[4]);
            if (Directory.Exists(output) || File.Exists(output))
                throw new IOException("Output must not exist: " + output);
            Build(LocalPath(args[0]), LocalPath(args[1]), LocalPath(args[2]), arch, output, uat);
            Console.WriteLine("Built PaymentGo ({0}): {1}", arch, output);
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine("Build failed: " + error.GetBaseException().Message);
            return 1;
        }
    }

    private static string LocalPath(string value)
    {
        if (String.IsNullOrWhiteSpace(value)) throw new ArgumentException("A path is empty.");
        string path = Path.GetFullPath(value);
        if (path.StartsWith(@"\\", StringComparison.Ordinal) ||
            new DriveInfo(Path.GetPathRoot(path)).DriveType == DriveType.Network)
            throw new ArgumentException("Expected a local path: " + value);
        return path == Path.GetPathRoot(path) ? path :
            path.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
    }

    private static void Build(string root, string webView, string compiler, string arch, string output, bool uat)
    {
        string shell = Path.Combine(root, "shell");
        var json = new JavaScriptSerializer();
        string work = Path.Combine(Path.GetDirectoryName(output), ".paymentgo-" + Guid.NewGuid().ToString("N"));
        string tools = Path.Combine(work, "compiler");
        string stage = Path.Combine(work, "portable");

        using (var sdkStream = File.OpenRead(webView))
        using (var compilerStream = File.OpenRead(compiler))
        {
            CheckPackage(sdkStream, WebViewHash, "Microsoft.Web.WebView2 " + WebViewVersion);
            CheckPackage(compilerStream, CompilerHash, "Microsoft.Net.Compilers.Toolset " + CompilerVersion);
            Directory.CreateDirectory(work);
            try
            {
                Directory.CreateDirectory(tools);
                Directory.CreateDirectory(stage);
                using (var sdk = new ZipArchive(sdkStream, ZipArchiveMode.Read))
                using (var roslyn = new ZipArchive(compilerStream, ZipArchiveMode.Read))
                {
                    foreach (string name in CompilerFiles) Extract(roslyn, "tasks/net472/" + name, tools);
                    Extract(sdk, "lib/net462/Microsoft.Web.WebView2.Core.dll", stage);
                    Extract(sdk, "lib/net462/Microsoft.Web.WebView2.WinForms.dll", stage);
                    Extract(sdk, "runtimes/win-" + arch + "/native/WebView2Loader.dll", stage);
                    Extract(sdk, "LICENSE.txt", stage);
                    Extract(sdk, "NOTICE.txt", stage);
                }

                CheckMachine(Path.Combine(stage, "WebView2Loader.dll"), arch);
                var code = new List<string>(Sources);
                if (uat) code.AddRange(AccountSources);
                var inputs = new List<string>(code) {
                    uat ? "account/PaymentGo.UAT.manifest" : "PaymentGo.manifest", "PaymentGo.ico"
                };
                if (!uat) inputs.Add("PaymentGo.Test.js");
                else Directory.CreateDirectory(Path.Combine(stage, "account"));
                foreach (string name in inputs)
                {
                    string source = Path.Combine(shell, name);
                    using (var input = File.OpenRead(source))
                    using (var copy = NewFile(Path.Combine(stage, name)))
                    {
                        if (input.Length == 0) throw new InvalidDataException("Empty input: " + name);
                        input.CopyTo(copy);
                    }
                }
                string testScriptHash = uat ? null : FileHash(Path.Combine(stage, "PaymentGo.Test.js"));
                var inputsByName = new SortedDictionary<string, string>(StringComparer.Ordinal);
                foreach (string name in inputs) inputsByName["shell/" + name] = FileHash(Path.Combine(stage, name));
                inputsByName["scripts/BuildDesktop.cs"] = FileHash(Path.Combine(root, "scripts", "BuildDesktop.cs"));
                string csc = Path.Combine(tools, "csc.exe");
                Compile(csc, stage, arch, code, uat);
                CheckMachine(Path.Combine(stage, "PaymentGo.exe"), arch);
                foreach (string name in inputs) File.Delete(Path.Combine(stage, name));

                var metadata = new {
                    version = Version, arch = arch, platform = arch, testScriptSha256 = testScriptHash,
                    sourceSha256 = inputsByName,
                    compiler = "Microsoft.Net.Compilers.Toolset", compilerVersion = CompilerVersion,
                    compilerFileVersion = FileVersionInfo.GetVersionInfo(csc).FileVersion,
                    compilerPackageSha256 = CompilerHash, webView2SdkVersion = WebViewVersion,
                    webView2PackageSha256 = WebViewHash, signed = false
                };
                string serialized = json.Serialize(metadata);
                if (uat)
                {
                    Directory.Delete(Path.Combine(stage, "account"), false);
                    var fields = json.Deserialize<Dictionary<string, object>>(serialized);
                    fields.Remove("testScriptSha256");
                    fields["version"] = "0.3.0";
                    fields["flavor"] = "account-uat";
                    fields["entryPoint"] = "PaymentGo.Program";
                    serialized = json.Serialize(fields);
                }
                File.WriteAllText(Path.Combine(stage, "metadata.json"), serialized + "\n", Utf8);
                WriteChecksums(stage);
                // A competing build cannot replace or merge with an existing destination.
                Directory.Move(stage, output);
            }
            finally
            {
                try { Directory.Delete(work, true); }
                catch (Exception error)
                {
                    Console.Error.WriteLine("Check temporary folder {0}: {1}", work, error.Message);
                }
            }
        }
    }

    private static string Hash(Stream input)
    {
        using (var algorithm = SHA256.Create())
            return BitConverter.ToString(algorithm.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
    }

    private static string FileHash(string path)
    {
        using (var input = File.OpenRead(path)) return Hash(input);
    }

    private static void CheckPackage(FileStream input, string expected, string name)
    {
        string actual = Hash(input);
        if (actual != expected) throw new InvalidDataException("Unexpected SHA-256 for " + name + ": " + actual);
        input.Position = 0;
    }

    private static FileStream NewFile(string path)
    {
        return File.Open(path, FileMode.CreateNew, FileAccess.Write, FileShare.None);
    }

    private static void Extract(ZipArchive archive, string name, string directory)
    {
        var entry = archive.GetEntry(name);
        if (entry == null || entry.Length == 0) throw new InvalidDataException("Missing or empty package entry: " + name);
        using (var input = entry.Open())
        using (var output = NewFile(Path.Combine(directory, Path.GetFileName(name)))) input.CopyTo(output);
    }

    private static void Compile(string csc, string stage, string arch, List<string> code, bool uat)
    {
        // All input names are fixed. No shell, response file, or shared compiler.
        string options = "/nologo /noconfig /langversion:7.3 /codepage:65001 /target:winexe /platform:" + arch +
            " /deterministic+ /optimize+ /win32icon:PaymentGo.ico /out:PaymentGo.exe" +
            (uat ? " /define:PAYMENTGO_UAT /main:PaymentGo.Program /win32manifest:account/PaymentGo.UAT.manifest" :
                " /win32manifest:PaymentGo.manifest /resource:PaymentGo.Test.js,PaymentGo.Test.js") +
            " /reference:System.dll,System.Core.dll,System.Windows.Forms.dll,System.Drawing.dll,System.Web.Extensions.dll,System.Net.Http.dll" +
            " /reference:Microsoft.Web.WebView2.Core.dll /reference:Microsoft.Web.WebView2.WinForms.dll " +
            String.Join(" ", code);
        var start = new ProcessStartInfo(csc, options) { UseShellExecute = false, WorkingDirectory = stage };
        using (var process = Process.Start(start))
        {
            process.WaitForExit();
            if (process.ExitCode != 0) throw new InvalidOperationException("Roslyn csc.exe exited with code " + process.ExitCode);
        }
    }

    private static void CheckMachine(string path, string arch)
    {
        using (var reader = new BinaryReader(File.OpenRead(path)))
        {
            if (reader.ReadUInt16() != 0x5a4d) throw new InvalidDataException("Invalid executable: " + path);
            reader.BaseStream.Position = 0x3c;
            reader.BaseStream.Position = reader.ReadUInt32();
            if (reader.ReadUInt32() != 0x4550 || reader.ReadUInt16() != (arch == "arm64" ? 0xaa64 : 0x8664))
                throw new InvalidDataException("Expected " + arch + " PE architecture: " + path);
        }
    }

    // Covers the shell files only. The runtime is assembled separately.
    private static void WriteChecksums(string directory)
    {
        string[] names = {
            "LICENSE.txt", "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
            "NOTICE.txt", "PaymentGo.exe", "WebView2Loader.dll", "metadata.json"
        };
        if (Directory.GetFileSystemEntries(directory).Length != names.Length)
            throw new InvalidDataException("Unexpected files in the portable directory.");
        var lines = new List<string>();
        foreach (string name in names)
        {
            string path = Path.Combine(directory, name);
            if (new FileInfo(path).Length == 0) throw new InvalidDataException("Empty output: " + name);
            lines.Add(FileHash(path) + "  " + name);
        }
        File.WriteAllLines(Path.Combine(directory, "SHA256SUMS.txt"), lines, Utf8);
    }
}
