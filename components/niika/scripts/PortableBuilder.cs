// Bootstrap with the Windows .NET Framework C# 5 compiler. See docs/windows.md.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

internal static class PortableBuilder
{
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
        if (args.Length != 5)
        {
            Console.Error.WriteLine("Usage: PortableBuilder.exe <repoRoot> <webview.nupkg> <compiler.nupkg> <arch> <newOutputFolder>");
            return 2;
        }
        try
        {
            string arch = args[3].ToLowerInvariant();
            if (arch != "arm64" && arch != "x64") throw new ArgumentException("Expected arm64 or x64.");
            string output = LocalPath(args[4]);
            if (Directory.Exists(output) || File.Exists(output))
                throw new IOException("Output must not exist: " + output);
            Build(LocalPath(args[0]), LocalPath(args[1]), LocalPath(args[2]), arch, output);
            Console.WriteLine("Built Niika ({0}): {1}", arch, output);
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
        return path.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
    }

    private static void Build(string root, string webView, string compiler, string arch, string output)
    {
        string dist = Path.Combine(root, "dist");
        var json = new JavaScriptSerializer();
        var info = json.Deserialize<Dictionary<string, object>>(File.ReadAllText(Path.Combine(dist, "build.json"), Utf8));
        string version = RequiredString(info, "version");
        string expectedHtml = RequiredString(info, "htmlSha256");
        string work = Path.Combine(Path.GetDirectoryName(output), ".niika-" + Guid.NewGuid().ToString("N"));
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
                string desktop = Path.Combine(root, "apps", "desktop");
                string[] inputs = { "Niika.cs", "Niika.manifest", "Niika.ico", "Niika.html" };
                foreach (string name in inputs)
                {
                    string source = Path.Combine(name == "Niika.html" ? dist : desktop, name);
                    using (var input = File.OpenRead(source))
                    using (var copy = NewFile(Path.Combine(stage, name)))
                    {
                        if (input.Length == 0) throw new InvalidDataException("Empty input: " + name);
                        input.CopyTo(copy);
                    }
                }
                string htmlHash = FileHash(Path.Combine(stage, "Niika.html"));
                if (!String.Equals(htmlHash, expectedHtml, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Niika.html differs from dist/build.json.");

                string csc = Path.Combine(tools, "csc.exe");
                Compile(csc, stage, arch);
                CheckMachine(Path.Combine(stage, "Niika.exe"), arch);
                foreach (string name in inputs) File.Delete(Path.Combine(stage, name));

                var metadata = new {
                    version = version, arch = arch, platform = arch, htmlSha256 = htmlHash,
                    compiler = "Microsoft.Net.Compilers.Toolset", compilerVersion = CompilerVersion,
                    compilerFileVersion = FileVersionInfo.GetVersionInfo(csc).FileVersion,
                    compilerPackageSha256 = CompilerHash, webView2SdkVersion = WebViewVersion,
                    webView2PackageSha256 = WebViewHash, signed = false
                };
                File.WriteAllText(Path.Combine(stage, "metadata.json"), json.Serialize(metadata) + "\n", Utf8);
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

    private static string RequiredString(Dictionary<string, object> info, string key)
    {
        object value;
        if (info == null || !info.TryGetValue(key, out value) || String.IsNullOrWhiteSpace(value as string))
            throw new InvalidDataException("Expected a nonempty string in dist/build.json: " + key);
        return (string)value;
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

    private static void Compile(string csc, string stage, string arch)
    {
        // All input names are fixed. No shell, response file, or shared compiler.
        string options = "/nologo /noconfig /langversion:5 /codepage:65001 /target:winexe /platform:" + arch +
            " /deterministic+ /optimize+ /win32manifest:Niika.manifest /win32icon:Niika.ico" +
            " /resource:Niika.html,Niika.html /out:Niika.exe" +
            " /reference:System.dll,System.Core.dll,System.Windows.Forms.dll,System.Drawing.dll,System.Web.Extensions.dll,System.Net.Http.dll" +
            " /reference:Microsoft.Web.WebView2.Core.dll /reference:Microsoft.Web.WebView2.WinForms.dll Niika.cs";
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

    private static void WriteChecksums(string directory)
    {
        string[] names = {
            "LICENSE.txt", "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
            "NOTICE.txt", "Niika.exe", "WebView2Loader.dll", "metadata.json"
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
