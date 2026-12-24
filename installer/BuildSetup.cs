// Bootstrap with the Windows .NET Framework compiler. No compiler or ZIP is needed at install time.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

internal static class BuildSetup
{
    private static readonly Encoding Utf8 = new UTF8Encoding(false, true);

    private static int Main(string[] args)
    {
        AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
        AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
        if (args.Length != 5)
        {
            Console.Error.WriteLine("Usage: build-setup.exe <repoRoot> <payload.zip> <targetSetup.exe> <x64|arm64> <version>");
            return 2;
        }
        try
        {
            string root = Local(args[0]), source = Local(args[1]), output = Local(args[2]);
            string arch = args[3], version = args[4];
            Version release;
            if ((arch != "x64" && arch != "arm64") || !Version.TryParse(version, out release) ||
                release.Build < 0 || release.Revision >= 0 || release.ToString(3) != version ||
                release.Major > 65534 || release.Minor > 65534 || release.Build > 65534 ||
                release.CompareTo(new Version(0, 3, 0)) < 0)
                throw new ArgumentException("Expected x64 or arm64 and an account UAT release >= 0.3.0 (major.minor.patch).");
            string numeric = version + ".0";
            if (!output.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) || File.Exists(output) || Directory.Exists(output))
                throw new IOException("Expected a new .exe output path.");
            string parent = Path.GetDirectoryName(output);
            CheckFolder(parent);
            string work = Path.Combine(parent, ".pg-build-" + Guid.NewGuid().ToString("N"));
            if (!CreateDirectoryW(work, IntPtr.Zero)) throw new IOException("Cannot create staging folder.");
            try
            {
                CheckFolder(work);
                Copy(Path.Combine(root, "installer", "NativeSetup.cs"), Path.Combine(work, "NativeSetup.cs"));
                Copy(Path.Combine(root, "shell", "PaymentGo.ico"), Path.Combine(work, "PaymentGo.ico"));
                string payload = Path.Combine(work, "payload.zip");
                Copy(source, payload);
                string hash = Digest(payload);
                File.WriteAllText(Path.Combine(work, "Setup.manifest"), Manifest(numeric), Utf8);
                Compile(work, arch, version, numeric, hash, null);
                Compile(work, arch, version, numeric, hash, Digest(Path.Combine(work, "Uninstall.exe")));
                string built = Path.Combine(work, "Setup.exe");
                Run(work, built, "--verify-only");
                string checksum = Digest(built);
                File.Move(built, output);
                Console.WriteLine("Verified {0} {1}\npayload SHA256 {2}\nsetup SHA256   {3}", arch, version, hash, checksum);
            }
            finally
            {
                try
                {
                    CheckFolder(work);
                    foreach (string name in new[] { "NativeSetup.cs", "PaymentGo.ico", "payload.zip", "Setup.manifest",
                        "Bundle.cs", "Uninstall.exe", "Setup.exe" }) File.Delete(Path.Combine(work, name));
                    Directory.Delete(work);
                }
                catch (Exception error) { Console.Error.WriteLine("Check build staging folder {0}: {1}", work, error.Message); }
            }
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine("Setup build failed: " + error.GetBaseException().Message);
            return 1;
        }
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern bool CreateDirectoryW(string path, IntPtr security);

    private static string Local(string value)
    {
        if (String.IsNullOrWhiteSpace(value)) throw new ArgumentException("Missing local path.");
        string path = Path.GetFullPath(value);
        if (!Regex.IsMatch(path, @"\A[A-Za-z]:\\") || path.IndexOf(':', 2) >= 0 ||
            new DriveInfo(Path.GetPathRoot(path)).DriveType != DriveType.Fixed)
            throw new ArgumentException("Use a local fixed drive.");
        return path;
    }

    private static void CheckFolder(string path)
    {
        for (var dir = new DirectoryInfo(path); dir != null; dir = dir.Parent)
            if (!dir.Exists || (dir.Attributes & FileAttributes.ReparsePoint) != 0)
                throw new IOException("Missing folder or reparse point: " + dir.FullName);
    }

    private static void Copy(string source, string target)
    {
        CheckFolder(Path.GetDirectoryName(source));
        if ((File.GetAttributes(source) & (FileAttributes.ReparsePoint | FileAttributes.Directory)) != 0)
            throw new IOException("Expected a regular file: " + source);
        using (var input = File.OpenRead(source))
        using (var copy = File.Open(target, FileMode.CreateNew, FileAccess.Write, FileShare.None))
        {
            if (input.Length == 0 || input.Length > 640L * 1024 * 1024) throw new IOException("Invalid input size.");
            input.CopyTo(copy);
        }
    }

    private static string Digest(string path)
    {
        using (var input = File.OpenRead(path))
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
    }

    private static string Manifest(string numeric)
    {
        return "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n" +
            "<assembly xmlns=\"urn:schemas-microsoft-com:asm.v1\" manifestVersion=\"1.0\">" +
            "<assemblyIdentity name=\"PaymentGo.UAT.Setup\" version=\"" + numeric + "\" processorArchitecture=\"*\" type=\"win32\"/>" +
            "<trustInfo xmlns=\"urn:schemas-microsoft-com:asm.v3\"><security><requestedPrivileges>" +
            "<requestedExecutionLevel level=\"asInvoker\" uiAccess=\"false\"/>" +
            "</requestedPrivileges></security></trustInfo>" +
            "<compatibility xmlns=\"urn:schemas-microsoft-com:compatibility.v1\"><application>" +
            "<supportedOS Id=\"{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}\"/></application></compatibility>" +
            "<application xmlns=\"urn:schemas-microsoft-com:asm.v3\"><windowsSettings>" +
            "<longPathAware xmlns=\"http://schemas.microsoft.com/SMI/2016/WindowsSettings\">true</longPathAware>" +
            "</windowsSettings></application></assembly>";
    }

    private static void Compile(string work, string arch, string version, string numeric, string payload, string uninstaller)
    {
        string metadata = "using System.Reflection;\n" +
            "[assembly: AssemblyTitle(\"PaymentGo UAT\")]\n[assembly: AssemblyProduct(\"PaymentGo UAT\")]\n" +
            "[assembly: AssemblyVersion(\"" + numeric + "\")]\n[assembly: AssemblyFileVersion(\"" + numeric + "\")]\n" +
            "[assembly: AssemblyInformationalVersion(\"" + version + "\")]\n" +
            "internal static class Bundle { internal const string Arch = \"" + arch + "\", Version = \"" + version +
            "\", PayloadHash = \"" + payload + "\", UninstallerHash = \"" + uninstaller + "\"; }\n";
        File.WriteAllText(Path.Combine(work, "Bundle.cs"), metadata, Utf8);
        string options = "/nologo /noconfig /langversion:5 /codepage:65001 /target:winexe /platform:anycpu /optimize+ " +
            "/win32manifest:Setup.manifest /win32icon:PaymentGo.ico " +
            "/reference:System.dll,System.Core.dll,System.IO.Compression.dll,System.Runtime.Serialization.dll,System.Xml.dll,System.Drawing.dll,System.Windows.Forms.dll " +
            (uninstaller == null ? "/define:UNINSTALLER /out:Uninstall.exe " :
                "/resource:payload.zip,PaymentGo.Payload /resource:Uninstall.exe,PaymentGo.Uninstall /out:Setup.exe ") +
            "NativeSetup.cs Bundle.cs";
        Run(work, Path.Combine(RuntimeEnvironment.GetRuntimeDirectory(), "csc.exe"), options);
    }

    private static void Run(string work, string executable, string arguments)
    {
        var info = new ProcessStartInfo(executable, arguments) { WorkingDirectory = work, UseShellExecute = false, RedirectStandardError = true };
        using (var process = Process.Start(info))
        {
            string detail = process.StandardError.ReadToEnd();
            process.WaitForExit();
            if (process.ExitCode != 0)
                throw new InvalidOperationException(Path.GetFileName(executable) + " exited with code " + process.ExitCode + "\n" + detail);
        }
    }
}
