// Windows .NET Framework 4.8, C# 5. BuildSetup.cs supplies Bundle and the embedded resources.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Win32.SafeHandles;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

internal static class NativeSetup
{
    private const string Title = "BotGo UAT";
    private const string PreviousTitle = "PaymentGo UAT";
    // The existing installation scope, callback, mutexes and resource names are wire identifiers.
    private const string App = "PaymentGo.exe";
    private const string RemoveTool = "Uninstall.exe";
    private const string Product = "PaymentGo-UAT";
    private const string Scheme = "paymentgo-uat";
    private const string Flavor = "account-uat";
    private const string Classes = @"Software\Classes";
    private const string Programs = @"Software\Microsoft\Windows\CurrentVersion\Uninstall";
    private const string Owner = "PaymentGo.UAT.Setup.v1";
    private const string Prefix = "PaymentGo/";
    private const int MiB = 1024 * 1024;
    private const int MaxManifest = 16 * MiB;
    private static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
    private static readonly Regex BadName = new Regex(@"[\x00-\x1f<>:""\\|?*\x7f\u202a-\u202e\u2066-\u2069\ufffd]");
    private static readonly Regex Device = new Regex(@"\A(?:aux|con|prn|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³])(?:\s*\.|$)",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex Sha = new Regex(@"\A[a-f0-9]{64}\z");
    private static readonly HashSet<string> Desktop = new HashSet<string>(StringComparer.Ordinal) {
        App, "WebView2Loader.dll", "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll",
        "LICENSE.txt", "NOTICE.txt", "metadata.json", "SHA256SUMS.txt"
    };
    private static string parent, root, exe, uninstaller, shortcut, previousShortcut;
    private static bool silent;
    private static Form progress;
    private static Label status;
    private static ProgressBar bar;

    [DllImport("kernel32.dll", ExactSpelling = true, CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateDirectoryW(string path, IntPtr security);
    [DllImport("kernel32.dll", ExactSpelling = true)]
    private static extern bool IsWow64Process2(IntPtr process, out ushort guest, out ushort native);
    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    private static extern int RegRenameKey(SafeRegistryHandle parentKey, string name, string newName);
    [DllImport("shell32.dll", ExactSpelling = true)]
    private static extern void SHChangeNotify(int eventId, uint flags, IntPtr a, IntPtr b);

    [STAThread]
    private static int Main(string[] args)
    {
        AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
        AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
        var flags = new HashSet<string>(args, StringComparer.Ordinal);
        silent = flags.Contains("--silent") || flags.Contains("--verify-only");
        bool remove = flags.Contains("--uninstall");
        bool verify = flags.Contains("--verify-only");
#if UNINSTALLER
        if (args.Length == 0) remove = true;
        if (!remove || verify || flags.Contains("--install")) return 2;
#endif
        if (flags.Count != args.Length ||
            !flags.IsSubsetOf(new[] { "--verify-only", "--install", "--uninstall", "--no-launch", "--silent" }) ||
            (verify && (remove || flags.Contains("--install") || flags.Contains("--no-launch"))) ||
            (remove && (flags.Contains("--install") || flags.Contains("--no-launch"))) ||
            (!remove && !verify && silent && !flags.Contains("--install"))) return 2;
        try
        {
            if (verify)
            {
                Payload(null);
                return 0;
            }
            Paths();
            if (!silent)
            {
                Application.EnableVisualStyles();
                string text = remove
                    ? "确认卸载 " + Title + "？\n\n将移除程序、开始菜单快捷方式及链接关联。保留账号和本地数据。"
                    : "为当前用户安装或更新 " + Title + " " + Bundle.Version + "（" + Bundle.Arch + "）？\n\n" +
                        root + "\n\n开始菜单将提供 " + Title + " 快捷方式。BotGo 将处理 paymentgo-uat:/auth/callback 登录回调，现有账号数据会保留。";
                if (MessageBox.Show(text, Title, MessageBoxButtons.YesNo, MessageBoxIcon.Question,
                    MessageBoxDefaultButton.Button2) != DialogResult.Yes) return 3;
                ShowProgress(remove);
            }
            string mutexName;
            using (var user = WindowsIdentity.GetCurrent()) mutexName = @"Global\PaymentGo-UAT-Setup-" + user.User.Value;
            using (var mutex = new Mutex(false, mutexName))
            using (var interop = new Mutex(false, @"Local\PaymentGo-UAT-Install-Interop"))
            {
                Acquire(mutex);
                try
                {
                    Acquire(interop);
                    try
                    {
                        if (remove) Uninstall();
                        else Install();
                    }
                    finally { interop.ReleaseMutex(); }
                }
                finally { mutex.ReleaseMutex(); }
            }
            HideProgress();
            if (remove)
            {
                if (!silent) MessageBox.Show("已卸载 " + Title + "。账号和本地数据已保留。", Title);
                return 0;
            }
            bool launch = !flags.Contains("--no-launch");
            if (!silent)
            {
                if (launch) launch = MessageBox.Show("安装完成。现在打开 " + Title + "？", Title,
                    MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes;
                else MessageBox.Show("安装完成。可从开始菜单打开 " + Title + "。", Title);
            }
            if (launch)
            {
                try
                {
                    using (var process = Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = root, UseShellExecute = false }))
                        Require(process != null, "START");
                }
                catch (Exception)
                {
                    if (!silent) MessageBox.Show("已安装，但无法启动。请检查 WebView2 运行时，再从开始菜单打开。", Title);
                    return 4;
                }
            }
            return 0;
        }
        catch (Exception error)
        {
            HideProgress();
            string message = error is InvalidDataException ? error.Message :
                "请关闭正在运行的 BotGo，检查安装文件、目录权限和磁盘空间后重试。";
            string detail = (remove ? "卸载" : verify ? "校验" : "安装") + "未完成。\n\n" + message;
            if (!silent) MessageBox.Show(detail, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            else Console.Error.WriteLine(detail + " (" + error.GetType().Name + ")");
            return 1;
        }
        finally { HideProgress(); RetireTool(); }
    }

    private static void Acquire(Mutex mutex)
    {
        bool acquired;
        try { acquired = mutex.WaitOne(0); }
        catch (AbandonedMutexException) { acquired = true; }
        Require(acquired, "BotGo 正在运行，或已有安装任务。请先退出应用，稍后重试。");
    }

    private static void ShowProgress(bool remove)
    {
        progress = new Form { Text = Title, Width = 430, Height = 135, ControlBox = false, ShowInTaskbar = true,
            StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog };
        status = new Label { Left = 22, Top = 18, Width = 380, Height = 24 };
        bar = new ProgressBar { Left = 22, Top = 52, Width = 370, Height = 18, Style = ProgressBarStyle.Marquee };
        progress.Controls.Add(status);
        progress.Controls.Add(bar);
        progress.Show();
        Report(remove ? "正在检查已安装文件…" : "正在校验安装包…", 0, 0);
    }

    private static void Report(string text, int done, int count)
    {
        if (progress == null) return;
        status.Text = text;
        if (count != 0)
        {
            bar.Style = ProgressBarStyle.Continuous;
            bar.Value = done * 100 / count;
        }
        Application.DoEvents();
    }

    private static void HideProgress()
    {
        if (progress != null) { progress.Dispose(); progress = null; }
    }

    private static void Require(bool condition, string reason)
    {
        if (!condition) throw new InvalidDataException(reason);
    }

    private static bool Same(string a, string b)
    {
        return String.Equals(a, b, StringComparison.OrdinalIgnoreCase);
    }

    private static string Hex(byte[] value)
    {
        return BitConverter.ToString(value).Replace("-", "").ToLowerInvariant();
    }

    private static string Hash(Stream stream)
    {
        using (var sha = SHA256.Create()) return Hex(sha.ComputeHash(stream));
    }

    private static string HashFile(string path)
    {
        RegularFile(path);
        using (var stream = File.OpenRead(path)) return Hash(stream);
    }

    private static void Paths()
    {
        parent = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string menu = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
        foreach (string folder in new[] { parent, menu })
        {
            Require(Regex.IsMatch(folder, @"\A[A-Za-z]:\\") && folder.IndexOf(':', 2) < 0 &&
                new DriveInfo(Path.GetPathRoot(folder)).DriveType == DriveType.Fixed, "请选择本机用户环境。");
            SafeFolder(folder);
        }
        root = Path.Combine(parent, Product);
        exe = Path.Combine(root, App);
        uninstaller = Path.Combine(root, RemoveTool);
        shortcut = Path.Combine(menu, Title + ".lnk");
        previousShortcut = Path.Combine(menu, PreviousTitle + ".lnk");
        Require(!exe.Contains("%") && !exe.Contains("\""), "用户目录包含链接命令不支持的字符。");
    }

    private static void SafeFolder(string path)
    {
        for (var info = new DirectoryInfo(path); info != null; info = info.Parent)
            Require(info.Exists && (info.Attributes & FileAttributes.ReparsePoint) == 0, "目录不存在或包含链接。");
    }

    private static void RegularFile(string path)
    {
        Require((File.GetAttributes(path) & (FileAttributes.Directory | FileAttributes.ReparsePoint)) == 0, "文件类型或链接异常。");
    }

    private static bool Exists(string path)
    {
        try { File.GetAttributes(path); return true; }
        catch (FileNotFoundException) { return false; }
        catch (DirectoryNotFoundException) { return false; }
    }

    private static void NewFolder(string path)
    {
        Require(CreateDirectoryW(@"\\?\" + path, IntPtr.Zero), "无法新建安装目录，请检查剩余空间、目录权限及文件名冲突。");
        SafeFolder(path);
    }

    private static string CheckedPath(string folder, string relative)
    {
        string path = Path.GetFullPath(Path.Combine(folder, relative.Replace('/', '\\')));
        Require(path.StartsWith(folder + "\\", StringComparison.Ordinal), "PATH_ESCAPE");
        return path;
    }

    private sealed class Names
    {
        private readonly HashSet<string> files = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        internal readonly Dictionary<string, string> Folders = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

        internal bool Known(string name, bool directory)
        {
            string actual;
            return directory ? Folders.TryGetValue(name, out actual) && actual == name : files.Contains(name);
        }

        internal void Add(string name)
        {
            Require(name.Length > 0 && name.Length + Prefix.Length <= 512 && name.IsNormalized() && !BadName.IsMatch(name), "ZIP_NAME");
            string[] parts = name.Split('/');
            string path = "";
            for (int i = 0; i < parts.Length; ++i)
            {
                string part = parts[i];
                Require(part.Length > 0 && part.Length <= 255 && !part.EndsWith(".", StringComparison.Ordinal) &&
                    !part.EndsWith(" ", StringComparison.Ordinal) && !Device.IsMatch(part), "ZIP_COMPONENT");
                path += (i == 0 ? "" : "/") + part;
                if (i + 1 == parts.Length) Require(!Folders.ContainsKey(path) && files.Add(path), "ZIP_FILE_ALIAS");
                else
                {
                    string prior;
                    Require(!files.Contains(path) && (!Folders.TryGetValue(path, out prior) || prior == path), "ZIP_FOLDER_ALIAS");
                    Folders[path] = path;
                }
            }
        }
    }

    [DataContract]
    private sealed class Manifest
    {
        [DataMember(IsRequired = true)] public int format { get; set; }
        [DataMember(IsRequired = true)] public string product { get; set; }
        [DataMember(IsRequired = true)] public string flavor { get; set; }
        [DataMember(IsRequired = true)] public string version { get; set; }
        [DataMember(IsRequired = true)] public string arch { get; set; }
        [DataMember(IsRequired = true)] public Dictionary<string, string> sources { get; set; }
        [DataMember(IsRequired = true)] public Dictionary<string, string> files { get; set; }
    }

    [DataContract]
    private sealed class Metadata
    {
        [DataMember(IsRequired = true)] public string version { get; set; }
        [DataMember(IsRequired = true)] public string platform { get; set; }
        [DataMember(IsRequired = true)] public string arch { get; set; }
        [DataMember(IsRequired = true)] public string flavor { get; set; }
        [DataMember(IsRequired = true)] public string entryPoint { get; set; }
        [DataMember(IsRequired = true)] public Dictionary<string, string> sourceSha256 { get; set; }
    }

    private static void CheckMetadata(ZipArchive zip, Manifest manifest, byte[] buffer)
    {
        var entry = zip.GetEntry(Prefix + "metadata.json");
        Require(entry != null && entry.Length > 0 && entry.Length <= MiB, "UAT_METADATA");
        using (var data = new MemoryStream())
        {
            using (var input = entry.Open())
                Require(CopyChecked(input, entry.Length, data, buffer, false) == manifest.files["metadata.json"], "UAT_METADATA_DIGEST");
            data.Position = 0;
            CheckMetadata(data, manifest.version);
        }
    }

    private static void CheckMetadata(Stream data, string version)
    {
        Require(data.Length > 0 && data.Length <= MiB, "UAT_METADATA");
        var options = new DataContractJsonSerializerSettings { UseSimpleDictionaryFormat = true };
        var meta = (Metadata)new DataContractJsonSerializer(typeof(Metadata), options).ReadObject(data);
        Require(meta != null && meta.arch == Bundle.Arch && meta.platform == Bundle.Arch &&
            meta.version == version && meta.flavor == Flavor && meta.entryPoint == "PaymentGo.Program" &&
            meta.sourceSha256 != null && !meta.sourceSha256.ContainsKey("shell/PaymentGo.Test.js"), "UAT_ENTRY_POINT");
        foreach (string name in new[] { "UatProgram.cs", "UatWindow.cs", "DesktopAuth.cs", "HttpsDesktopApi.cs",
            "AuthWebView.cs", "UatInstance.cs", "SignInView.cs", "PaymentGo.UAT.manifest" })
        {
            string hash;
            Require(meta.sourceSha256.TryGetValue("shell/account/" + name, out hash) &&
                hash != null && Sha.IsMatch(hash), "UAT_SOURCES");
        }
    }

    private static Manifest ParseManifest(Stream content, Names names, string version)
    {
        var options = new DataContractJsonSerializerSettings { UseSimpleDictionaryFormat = true, MaxItemsInObjectGraph = 500000 };
        var manifest = (Manifest)new DataContractJsonSerializer(typeof(Manifest), options).ReadObject(content);
        Require(manifest != null && manifest.format == 1 && manifest.product == "PaymentGo" &&
            manifest.arch == Bundle.Arch && manifest.version == version && manifest.flavor == Flavor &&
            manifest.files != null && manifest.files.Count < 50000 &&
            manifest.sources != null && manifest.sources.Count == 3, "MANIFEST_FIELDS");
        foreach (string key in new[] { "runtimeSha256", "overlaySha256", "resultSha256" })
        {
            string value;
            Require(manifest.sources.TryGetValue(key, out value) && value != null && Sha.IsMatch(value), "MANIFEST_SOURCES");
        }
        foreach (string name in Desktop) Require(manifest.files.ContainsKey(name), "MANIFEST_DESKTOP");
        foreach (string name in new[] { "runtime/dsh-files.sha256", "runtime/dsh-runtime.json", "runtime/node.exe", "runtime/launch.mjs", "runtime/portal-bridge.mjs",
            "runtime/rehearsal/native.mjs", "runtime/rehearsal/pipeline.mjs", "runtime/plugins/desk/client.js",
            "runtime/plugins/hilog/client.js", "runtime/plugins/connectors/index.js", "runtime/node_modules/@deepseek-ai/dsh/lib/bin.js" })
            Require(manifest.files.ContainsKey(name), "MANIFEST_RUNTIME");
        names.Add("manifest.json");
        names.Add(RemoveTool);
        foreach (var item in manifest.files)
        {
            names.Add(item.Key);
            Require((Desktop.Contains(item.Key) || item.Key.StartsWith("runtime/", StringComparison.Ordinal))
                && item.Value != null && Sha.IsMatch(item.Value), "MANIFEST_ENTRY");
        }
        return manifest;
    }

    // Framework ZipArchiveEntry does not expose all Unix mode bits. Accept only assemble.py's
    // regular files, with matching local and central headers and no gaps, extras or trailing data.
    private static string[] ReadDirectory(Stream stream)
    {
        long end = stream.Length - 22;
        Require(end > 0 && stream.Length <= 640L * MiB, "ZIP_SIZE");
        stream.Position = end;
        using (var r = new BinaryReader(stream, Utf8, true))
        {
            Require(r.ReadUInt32() == 0x06054b50 && r.ReadUInt32() == 0, "ZIP_END");
            int count = r.ReadUInt16();
            Require(count > 0 && count <= 50000 && r.ReadUInt16() == count, "ZIP_COUNT");
            long size = r.ReadUInt32(), start = r.ReadUInt32();
            Require(start + size == end && r.ReadUInt16() == 0, "ZIP_CENTRAL");
            stream.Position = start;
            string[] list = new string[count];
            var names = new Names();
            long total = 0, next = 0;
            for (int i = 0; i < count; i++)
            {
                Require(r.ReadUInt32() == 0x02014b50, "ZIP_RECORD");
                stream.Position += 4;
                ushort flags = r.ReadUInt16(), method = r.ReadUInt16();
                Require((flags & ~0x800) == 0 && method == 8, "ZIP_METHOD");
                stream.Position += 4;
                uint crc = r.ReadUInt32(), compressed = r.ReadUInt32(), length = r.ReadUInt32();
                total += length;
                Require(length <= 256L * MiB && total <= 1200L * MiB, "ZIP_EXPANSION");
                int n = r.ReadUInt16();
                Require(n > 0 && n <= 2048 && r.ReadUInt16() == 0 && r.ReadUInt16() == 0 && r.ReadUInt16() == 0, "ZIP_FORMAT");
                stream.Position += 2;
                Require(r.ReadUInt32() == 0x81a40000 && r.ReadUInt32() == next, "ZIP_LINK_OR_OFFSET");
                string name = Utf8.GetString(r.ReadBytes(n));
                Require(name.StartsWith(Prefix, StringComparison.Ordinal), "ZIP_ROOT");
                names.Add(name.Substring(Prefix.Length));
                list[i] = name;
                long resume = stream.Position;
                stream.Position = next;
                Require(r.ReadUInt32() == 0x04034b50, "ZIP_LOCAL");
                stream.Position += 2;
                Require(r.ReadUInt16() == flags && r.ReadUInt16() == method, "ZIP_FLAGS");
                stream.Position += 4;
                Require(r.ReadUInt32() == crc && r.ReadUInt32() == compressed && r.ReadUInt32() == length &&
                    r.ReadUInt16() == n && r.ReadUInt16() == 0 && Utf8.GetString(r.ReadBytes(n)) == name, "ZIP_MISMATCH");
                next = stream.Position + compressed;
                Require(next <= start, "ZIP_BOUNDS");
                stream.Position = resume;
            }
            Require(stream.Position == end && next == start, "ZIP_LENGTH");
            stream.Position = 0;
            return list;
        }
    }

    private static Stream Resource(string name, string expected)
    {
        var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (stream == null || !stream.CanSeek || stream.Length == 0 || stream.Length > 640L * MiB || Hash(stream) != expected)
        {
            if (stream != null) stream.Dispose();
            throw new InvalidDataException("安装包校验失败，请重新获取完整的安装程序。");
        }
        stream.Position = 0;
        return stream;
    }

    private static string CopyChecked(Stream source, long length, Stream target, byte[] buffer, bool native)
    {
        int read, headerSize = 0;
        byte[] header = native ? new byte[65536] : null;
        long total = 0;
        using (var hash = SHA256.Create())
        {
            while ((read = source.Read(buffer, 0, buffer.Length)) > 0)
            {
                total += read;
                Require(total <= length, "ZIP_EXPANDED_LENGTH");
                if (native && headerSize < header.Length)
                {
                    int copied = Math.Min(read, header.Length - headerSize);
                    Buffer.BlockCopy(buffer, 0, header, headerSize, copied);
                    headerSize += copied;
                }
                hash.TransformBlock(buffer, 0, read, buffer, 0);
                target.Write(buffer, 0, read);
            }
            Require(total == length, "ZIP_TRUNCATED");
            if (native)
            {
                int pe = BitConverter.ToInt32(header, 60);
                Require(headerSize >= 64 && BitConverter.ToUInt16(header, 0) == 0x5a4d &&
                    pe >= 0 && pe <= headerSize - 24 && BitConverter.ToUInt32(header, pe) == 0x4550 &&
                    BitConverter.ToUInt16(header, pe + 4) == (Bundle.Arch == "arm64" ? 0xaa64 : 0x8664), "PE_ARCH");
            }
            hash.TransformFinalBlock(buffer, 0, 0);
            return Hex(hash.Hash);
        }
    }

    private static FileStream NewFile(string folder, string relative, HashSet<string> made)
    {
        string path = CheckedPath(folder, relative);
        string dir = Path.GetDirectoryName(path);
        var pending = new Stack<string>();
        for (string d = dir; !made.Contains(d); d = Path.GetDirectoryName(d)) pending.Push(d);
        while (pending.Count != 0)
        {
            string d = pending.Pop();
            NewFolder(d);
            made.Add(d);
        }
        SafeFolder(dir);
        return new FileStream(path, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None);
    }

    // With a null destination the same ZIP traversal and SHA-256 checks use only memory.
    private static string Payload(string folder)
    {
        var made = new HashSet<string>(StringComparer.Ordinal);
        if (folder != null) made.Add(folder);
        byte[] buffer = new byte[65536];
        using (var tool = Resource("PaymentGo.Uninstall", Bundle.UninstallerHash))
        {
            if (folder != null)
                using (var output = NewFile(folder, RemoveTool, made))
                {
                    tool.CopyTo(output);
                    output.Position = 0;
                    Require(Hash(output) == Bundle.UninstallerHash, "UNINSTALLER_HASH");
                }
        }
        using (var stream = Resource("PaymentGo.Payload", Bundle.PayloadHash))
        {
            string[] entries = ReadDirectory(stream);
            using (var zip = new ZipArchive(stream, ZipArchiveMode.Read, true, Utf8))
            {
                Require(zip.Entries.Count == entries.Length, "ZIP_ENTRY_COUNT");
                var manifestEntry = zip.GetEntry(Prefix + "manifest.json");
                Require(manifestEntry != null && manifestEntry.Length > 0 && manifestEntry.Length <= MaxManifest, "MANIFEST");
                string manifestHash;
                Manifest manifest;
                using (var data = new MemoryStream())
                {
                    using (var input = manifestEntry.Open())
                        manifestHash = CopyChecked(input, manifestEntry.Length, data, buffer, false);
                    data.Position = 0;
                    manifest = ParseManifest(data, new Names(), Bundle.Version);
                    Require(manifest.files.Count + 1 == entries.Length, "MANIFEST_COVERAGE");
                }
                CheckMetadata(zip, manifest, buffer);
                for (int i = 0; i < entries.Length; ++i)
                {
                    if (i % 100 == 0) Report("正在校验并安装程序文件…", i, entries.Length);
                    var item = zip.Entries[i];
                    Require(item.FullName == entries[i], "ZIP_DECODE");
                    string relative = item.FullName.Substring(Prefix.Length);
                    string expected = manifestHash;
                    if (relative != "manifest.json") Require(manifest.files.TryGetValue(relative, out expected), "MANIFEST_MISSING");
                    bool native = relative == App || relative == "WebView2Loader.dll" || relative == "runtime/node.exe";
                    using (var input = item.Open())
                    using (var output = folder == null ? null : NewFile(folder, relative, made))
                    {
                        Stream target = output == null ? Stream.Null : output;
                        Require(CopyChecked(input, item.Length, target, buffer, native) == expected, "FILE_DIGEST");
                        if (output != null)
                        {
                            output.Position = 0;
                            Require(Hash(output) == expected, "DISK_DIGEST");
                        }
                    }
                }
                return manifestHash;
            }
        }
    }

    // Each registration is created under a private sibling name, then renamed without replacement.
    // Uninstall uses the reverse operation so that failures before commit can restore the exact key.
    private sealed class Registration
    {
        private readonly string location, name, backup;
        private readonly Dictionary<string, Dictionary<string, object>> tree =
            new Dictionary<string, Dictionary<string, object>>(StringComparer.Ordinal);
        private bool staged, published;

        internal Registration(string location, string name)
        {
            this.location = location;
            this.name = name;
            backup = "PG-UAT-" + Guid.NewGuid().ToString("N");
        }

        internal void Add(string path, string field, object value)
        {
            Dictionary<string, object> values;
            if (!tree.TryGetValue(path, out values))
            {
                values = new Dictionary<string, object>(StringComparer.Ordinal);
                tree.Add(path, values);
            }
            if (field != null) values.Add(field, value);
        }

        private string Key(string leaf) { return location + "\\" + leaf; }

        private void Check(string leaf)
        {
            foreach (var node in tree)
            {
                using (var key = Registry.CurrentUser.OpenSubKey(Key(leaf) + node.Key))
                {
                    Require(key != null && key.ValueCount == node.Value.Count, "已有其他程序占用注册信息，已停止操作。");
                    foreach (string child in key.GetSubKeyNames())
                        Require(tree.ContainsKey(node.Key + "\\" + child), "检测到其他注册项，已停止操作。");
                    foreach (var value in node.Value)
                    {
                        RegistryValueKind kind = value.Value is int ? RegistryValueKind.DWord : RegistryValueKind.String;
                        Require(key.GetValueKind(value.Key) == kind && Object.Equals(key.GetValue(value.Key), value.Value),
                            "注册信息已变更，已停止操作。");
                    }
                }
            }
        }

        private void Rename(string before, string after)
        {
            using (var key = Registry.CurrentUser.OpenSubKey(Key(before), RegistryKeyPermissionCheck.ReadWriteSubTree,
                System.Security.AccessControl.RegistryRights.FullControl))
                Require(key != null && RegRenameKey(key.Handle, null, after) == 0, "无法安全更新注册信息，目标可能已被占用。");
        }

        internal void CheckPublished() { Check(name); }

        internal void Publish()
        {
            Require(!HasKey(Registry.CurrentUser, Key(backup)), "REGISTRY_STAGING");
            using (var key = Registry.CurrentUser.CreateSubKey(Key(backup)))
            {
                Require(key != null && key.ValueCount == 0 && key.SubKeyCount == 0, "REGISTRY_CREATE");
                staged = true;
                foreach (var node in tree)
                {
                    if (node.Key == "")
                    {
                        foreach (var value in node.Value) key.SetValue(value.Key, value.Value);
                    }
                    else using (var sub = key.CreateSubKey(node.Key.Substring(1)))
                        foreach (var value in node.Value) sub.SetValue(value.Key, value.Value);
                }
            }
            Check(backup);
            Rename(backup, name);
            staged = false;
            published = true;
            Check(name);
        }

        internal void Withdraw()
        {
            Check(name);
            Rename(name, backup);
            staged = true;
            published = false;
            Check(backup);
        }

        internal void RollbackPublish()
        {
            if (published) Withdraw();
            if (staged) Registry.CurrentUser.DeleteSubKeyTree(Key(backup), false);
        }

        internal void Restore()
        {
            if (staged) Rename(backup, name);
        }

        internal void Discard()
        {
            Check(backup);
            Registry.CurrentUser.DeleteSubKeyTree(Key(backup));
        }
    }

    private static bool HasKey(RegistryKey parentKey, string name)
    {
        using (var key = parentKey.OpenSubKey(name)) return key != null;
    }

    private static void FreeScheme()
    {
        Require(!HasKey(Registry.CurrentUser, Classes + "\\" + Scheme) &&
            !HasKey(Registry.LocalMachine, Classes + "\\" + Scheme) &&
            !HasKey(Registry.ClassesRoot, Scheme) &&
            !HasKey(Registry.CurrentUser, @"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\" + Scheme + @"\UserChoice"),
            "paymentgo-uat: 已有关联，未覆盖原设置。");
    }

    private static Registration Protocol(string title = Title)
    {
        var reg = new Registration(Classes, Scheme);
        reg.Add("", "", "URL:" + title);
        reg.Add("", "URL Protocol", "");
        reg.Add("", "PaymentGoOwner", Owner);
        reg.Add(@"\DefaultIcon", "", "\"" + exe + "\",0");
        reg.Add(@"\shell", null, null);
        reg.Add(@"\shell\open", null, null);
        reg.Add(@"\shell\open\command", "", "\"" + exe + "\" --auth-callback \"%1\"");
        return reg;
    }

    private static Registration Removal(string manifestHash, string linkHash, string toolHash, string version, string payloadHash, string title = Title)
    {
        var reg = new Registration(Programs, Product);
        string command = "\"" + uninstaller + "\" --uninstall";
        reg.Add("", "DisplayName", title);
        reg.Add("", "DisplayVersion", version);
        reg.Add("", "DisplayIcon", "\"" + exe + "\",0");
        reg.Add("", "InstallLocation", root);
        reg.Add("", "UninstallString", command);
        reg.Add("", "QuietUninstallString", command + " --silent");
        reg.Add("", "NoModify", 1);
        reg.Add("", "NoRepair", 1);
        reg.Add("", "PaymentGoOwner", Owner);
        reg.Add("", "Architecture", Bundle.Arch);
        reg.Add("", "Flavor", Flavor);
        reg.Add("", "PayloadSHA256", payloadHash);
        reg.Add("", "ManifestSHA256", manifestHash);
        reg.Add("", "ShortcutSHA256", linkHash);
        reg.Add("", "UninstallSHA256", toolHash);
        return reg;
    }

    private static void Shortcut(string path, bool create, string title = Title)
    {
        if (create) Require(!Exists(path), "SHORTCUT_STAGING");
        else RegularFile(path);
        object shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true));
        object link = null;
        try
        {
            link = shell.GetType().InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { path });
            if (create)
            {
                var values = new Dictionary<string, string> {
                    { "TargetPath", exe }, { "WorkingDirectory", root }, { "Description", title }, { "IconLocation", exe + ",0" }
                };
                foreach (var item in values)
                    link.GetType().InvokeMember(item.Key, BindingFlags.SetProperty, null, link, new object[] { item.Value });
                link.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
            }
            else
            {
                Require(Same(LinkProperty(link, "TargetPath"), exe) && Same(LinkProperty(link, "WorkingDirectory"), root) &&
                    LinkProperty(link, "Description") == title && String.IsNullOrEmpty(LinkProperty(link, "Arguments")),
                    "快捷方式已变更，已停止操作。");
            }
        }
        finally
        {
            if (link != null) Marshal.FinalReleaseComObject(link);
            Marshal.FinalReleaseComObject(shell);
        }
        RegularFile(path);
    }

    private static string LinkProperty(object link, string field)
    {
        return link.GetType().InvokeMember(field, BindingFlags.GetProperty, null, link, null) as string;
    }

    private static void CleanTree(string folder, Names approved = null, int prefix = 0)
    {
        Require((File.GetAttributes(folder) & (FileAttributes.Directory | FileAttributes.ReparsePoint)) == FileAttributes.Directory,
            "清理目录包含链接，已停止。");
        foreach (string entry in Directory.EnumerateFileSystemEntries(folder))
        {
            var attributes = File.GetAttributes(entry);
            Require((attributes & FileAttributes.ReparsePoint) == 0, "清理目录包含链接，已停止。");
            bool directory = (attributes & FileAttributes.Directory) != 0;
            if (approved != null)
                Require(approved.Known(entry.Substring(prefix).Replace('\\', '/'), directory), "备份目录出现陌生文件，未删除。");
            if (directory) CleanTree(entry, approved, prefix);
            else File.Delete(entry);
        }
        Directory.Delete(folder);
    }

    private static void VerifyTree(string folder, int prefix, Names names, Dictionary<string, string> expected, int count)
    {
        foreach (string entry in Directory.EnumerateFileSystemEntries(folder))
        {
            var attributes = File.GetAttributes(entry);
            Require((attributes & FileAttributes.ReparsePoint) == 0, "检测到链接，已停止操作。");
            string name = entry.Substring(prefix).Replace('\\', '/');
            if ((attributes & FileAttributes.Directory) != 0)
            {
                string actual;
                Require(names.Folders.TryGetValue(name, out actual) && actual == name, "安装目录内有其他数据，请先移出。");
                VerifyTree(entry, prefix, names, expected, count);
            }
            else
            {
                string hash;
                Require(expected.TryGetValue(name, out hash) && HashFile(entry) == hash,
                    "程序文件发生变更或出现其他文件，已保留原目录。");
                expected.Remove(name);
                if (expected.Count % 100 == 0) Report("正在检查已安装文件…", count - expected.Count, count);
            }
        }
    }

    private sealed class Installation
    {
        internal string Version, PayloadHash, ManifestHash, ToolHash, LinkHash;
        internal Registration Entry, Handler;
        internal string DisplayName;
        internal bool Rename { get { return DisplayName == PreviousTitle; } }
        internal string Link { get { return Rename ? previousShortcut : shortcut; } }

        internal bool SameBuild
        {
            get { return !Rename && Version == Bundle.Version && PayloadHash == Bundle.PayloadHash && ToolHash == Bundle.UninstallerHash; }
        }

        internal void CheckBindings()
        {
            Handler.CheckPublished();
            Entry.CheckPublished();
            SafeFolder(Path.GetDirectoryName(Link));
            Require(HashFile(Link) == LinkHash, "快捷方式内容发生变化。");
            Shortcut(Link, false, DisplayName);
        }
    }

    private static string Literal(Type bundle, string field)
    {
        var info = bundle.GetField(field, BindingFlags.NonPublic | BindingFlags.Static | BindingFlags.DeclaredOnly);
        Require(info != null && info.IsLiteral, "原卸载程序缺少版本信息。");
        return info.GetRawConstantValue() as string;
    }

    // Inspect the recorded binary in the reflection-only context. Do not resolve dependencies,
    // instantiate types, execute the old uninstaller or use a command from the registry.
    private static void CheckPreviousTool(Installation old)
    {
        RegularFile(uninstaller);
        using (var file = File.OpenRead(uninstaller))
        using (var reader = new BinaryReader(file))
        {
            Require(file.Length > 0 && file.Length <= 16 * MiB && Hash(file) == old.ToolHash, "原卸载程序已变更。");
            file.Position = 0;
            var image = Assembly.ReflectionOnlyLoad(reader.ReadBytes((int)file.Length));
            var bundle = image.GetType("Bundle", true, false);
            Require(image.GetName().Name == "Uninstall" && image.GetName().Version.ToString() == old.Version + ".0" &&
                Literal(bundle, "Arch") == Bundle.Arch && Literal(bundle, "Version") == old.Version &&
                Literal(bundle, "PayloadHash") == old.PayloadHash && Literal(bundle, "UninstallerHash") == "",
                "原安装包登记与卸载程序不一致，已停止更新。");
        }
    }

    private static Installation Installed(bool removing)
    {
        SafeFolder(root);
        var old = new Installation();
        using (var key = Registry.CurrentUser.OpenSubKey(Programs + "\\" + Product))
        {
            Require(key != null, "找不到本机安装登记。");
            old.DisplayName = key.GetValue("DisplayName", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
            Require(old.DisplayName == Title || old.DisplayName == PreviousTitle, "无法确认安装登记的名称。");
            old.Version = key.GetValue("DisplayVersion", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
            old.PayloadHash = key.GetValue("PayloadSHA256", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
        }
        Version version;
        Require(Version.TryParse(old.Version, out version) && version.Build >= 0 && version.Revision < 0 &&
            version.Major <= 65534 && version.Minor <= 65534 && version.Build <= 65534 &&
            version.ToString(3) == old.Version && version.CompareTo(new Version(0, 3, 0)) >= 0 &&
            version.CompareTo(new Version(Bundle.Version)) <= 0, "已安装版本无效或高于本次安装包，无法降级。");
        Require(old.PayloadHash != null && Sha.IsMatch(old.PayloadHash), "原安装包摘要无效。");
        old.ManifestHash = HashFile(Path.Combine(root, "manifest.json"));
        old.LinkHash = HashFile(old.Link);
        old.ToolHash = HashFile(uninstaller);
        old.Handler = Protocol(old.DisplayName);
        old.Entry = Removal(old.ManifestHash, old.LinkHash, old.ToolHash, old.Version, old.PayloadHash, old.DisplayName);
        old.CheckBindings();
#if UNINSTALLER
        Require(removing && Same(Assembly.GetExecutingAssembly().Location, uninstaller) &&
            old.Version == Bundle.Version && old.PayloadHash == Bundle.PayloadHash, "请使用系统设置中的当前卸载程序。");
#else
        if (removing) Require(old.SameBuild, "请使用系统设置或与已安装版本一致的原始安装包卸载。");
#endif
        return old;
    }

    private static Names VerifyImage(string folder, string version, string manifestHash, string toolHash)
    {
        SafeFolder(folder);
        string manifestPath = Path.Combine(folder, "manifest.json");
        string metadataPath = Path.Combine(folder, "metadata.json");
        RegularFile(manifestPath);
        RegularFile(metadataPath);
        var names = new Names();
        Manifest manifest;
        using (var stream = File.OpenRead(manifestPath))
        {
            Require(stream.Length > 0 && stream.Length <= MaxManifest && Hash(stream) == manifestHash, "MANIFEST_DIGEST");
            stream.Position = 0;
            manifest = ParseManifest(stream, names, version);
        }
        using (var stream = File.OpenRead(metadataPath)) CheckMetadata(stream, version);
        manifest.files.Add("manifest.json", manifestHash);
        manifest.files.Add(RemoveTool, toolHash);
        VerifyTree(folder, folder.Length + 1, names, manifest.files, manifest.files.Count);
        Require(manifest.files.Count == 0, "安装文件不完整，已停止操作。");
        return names;
    }

    // The first account build held the instance mutex but did not yet take the installer mutex.
    private static void RequireIdle()
    {
        string channel;
        using (var user = WindowsIdentity.GetCurrent())
        using (var process = Process.GetCurrentProcess())
            channel = @"Local\PaymentGo.UAT.Desktop." + user.User.Value + "." + process.SessionId;
        Mutex active;
        if (Mutex.TryOpenExisting(channel, out active))
        {
            active.Dispose();
            throw new InvalidDataException("请先退出正在运行的应用，再重试。");
        }
        RegularFile(exe);
        try
        {
            using (File.Open(exe, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) { }
        }
        catch (IOException) { throw new InvalidDataException("程序文件正在使用中。请先退出应用，再重试。"); }
    }

    private static void Upgrade()
    {
        var old = Installed(false);
        RequireIdle();
        if (old.SameBuild)
        {
            Require(Payload(null) == old.ManifestHash, "已安装清单与安装包不一致。");
            VerifyImage(root, old.Version, old.ManifestHash, old.ToolHash);
            old.CheckBindings();
            return;
        }
        CheckPreviousTool(old);
        string stage = Path.Combine(parent, ".pg-stage-" + Guid.NewGuid().ToString("N"));
        string backup = Path.Combine(parent, ".pg-previous-" + Guid.NewGuid().ToString("N"));
        string temporary = TemporaryLink(), previousLink = TemporaryLink();
        string linkHash = old.LinkHash;
        bool parked = false, linked = false, prepared = false;
        Registration replacement = old.Rename ? Protocol() : null;
        if (old.Rename) Require(!Exists(shortcut), "BotGo 开始菜单快捷方式已存在，未覆盖现有文件。");
        NewFolder(stage);
        bool staged = true, saved = false, published = false;
        Names incoming = null, previous = null;
        Registration next = null;
        try
        {
            string manifestHash = Payload(stage);
            incoming = VerifyImage(stage, Bundle.Version, manifestHash, Bundle.UninstallerHash);
            previous = VerifyImage(root, old.Version, old.ManifestHash, old.ToolHash);
            old.CheckBindings();
            RequireIdle();
            if (old.Rename)
            {
                // Keep the exact old link and scheme until the replacement is fully verified.
                Shortcut(temporary, true);
                linkHash = HashFile(temporary);
                prepared = true;
                Shortcut(temporary, false);
            }
            Report("正在更新程序和卸载登记…", 100, 100);
            next = Removal(manifestHash, linkHash, Bundle.UninstallerHash, Bundle.Version, Bundle.PayloadHash);
            Directory.Move(root, backup);
            saved = true;
            Directory.Move(stage, root);
            staged = false;
            published = true;
            if (old.Rename)
            {
                File.Move(old.Link, previousLink);
                parked = true;
                Require(HashFile(previousLink) == old.LinkHash, "旧快捷方式在更新期间发生变化。");
                File.Move(temporary, shortcut);
                linked = true;
                old.Handler.Withdraw();
                FreeScheme();
                replacement.Publish();
            }
            old.Entry.Withdraw();
            next.Publish();
            Protocol().CheckPublished();
            Require(HashFile(shortcut) == linkHash, "快捷方式在更新期间发生变化。");
            Shortcut(shortcut, false);
            Require(HashFile(Path.Combine(root, "manifest.json")) == manifestHash &&
                HashFile(uninstaller) == Bundle.UninstallerHash, "新文件发布校验失败。");
        }
        catch
        {
            Rollback(
                delegate { if (next != null) next.RollbackPublish(); },
                delegate { if (replacement != null) replacement.RollbackPublish(); },
                delegate { old.Handler.Restore(); },
                delegate { if (prepared) DeleteVerifiedLink(linked ? shortcut : temporary, linkHash); },
                delegate { if (parked) File.Move(previousLink, old.Link); },
                delegate { if (published) { Directory.Move(root, stage); staged = true; } },
                delegate { if (saved) Directory.Move(backup, root); },
                delegate { old.Entry.Restore(); },
                delegate { if (staged) CleanTree(stage, incoming, stage.Length + 1); });
            throw;
        }
        SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
        try
        {
            Rollback(
                delegate { old.Entry.Discard(); },
                delegate { if (old.Rename) old.Handler.Discard(); },
                delegate { if (parked) DeleteVerifiedLink(previousLink, old.LinkHash); },
                delegate { CleanTree(backup, previous, backup.Length + 1); });
        }
        catch (InvalidDataException)
        {
            throw new InvalidDataException("更新已生效，但旧版备份未能完全清理。请检查 " + backup + "。");
        }
    }

    private static void DeleteVerifiedLink(string path, string hash)
    {
        Require(HashFile(path) == hash, "快捷方式已变更，未删除。");
        File.Delete(path);
    }

    private static string TemporaryLink()
    {
        return Path.Combine(Path.GetDirectoryName(shortcut), "PG-UAT-" + Guid.NewGuid().ToString("N") + ".lnk");
    }

    private static void Rollback(params Action[] actions)
    {
        bool failed = false;
        foreach (var action in actions)
        {
            try { action(); }
            catch (Exception) { failed = true; }
        }
        if (failed) throw new InvalidDataException("部分更改未能恢复，请检查当前用户的安装目录、快捷方式和协议关联。");
    }

    private static void Install()
    {
        ushort guest, native;
        Require(IsWow64Process2(new IntPtr(-1), out guest, out native) &&
            (native == 0xaa64 || (native == 0x8664 && Bundle.Arch == "x64")), "当前 Windows 架构不支持此安装包。");
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
            Require(!HasKey(hive, Programs + @"\PaymentGo.UAT.Inno.v1_is1"), "请先使用原安装器卸载已有的 Inno 版本。");
        Require(!HasKey(Registry.LocalMachine, Programs + "\\" + Product), "电脑上已有其他用户范围的安装。");
        if (HasKey(Registry.CurrentUser, Programs + "\\" + Product))
        {
            Upgrade();
            return;
        }
        FreeScheme();
        Require(!Exists(root) && !Exists(shortcut) && !Exists(previousShortcut), "安装目录或开始菜单快捷方式已存在，未覆盖现有文件。");
        string stage = Path.Combine(parent, ".pg-stage-" + Guid.NewGuid().ToString("N"));
        string temporary = TemporaryLink();
        bool published = false, linked = false;
        Registration protocol = Protocol(), removal = null;
        NewFolder(stage);
        try
        {
            string manifestHash = Payload(stage);
            Report("正在创建开始菜单快捷方式和链接关联…", 100, 100);
            Directory.Move(stage, root);
            published = true;
            Shortcut(temporary, true);
            string linkHash = HashFile(temporary);
            File.Move(temporary, shortcut);
            linked = true;
            removal = Removal(manifestHash, linkHash, Bundle.UninstallerHash, Bundle.Version, Bundle.PayloadHash);
            removal.Publish();
            FreeScheme();
            protocol.Publish();
            Require(HashFile(shortcut) == linkHash, "SHORTCUT_DIGEST");
        }
        catch
        {
            Rollback(
                delegate { protocol.RollbackPublish(); },
                delegate { if (removal != null) removal.RollbackPublish(); },
                delegate { if (linked) File.Delete(shortcut); else if (Exists(temporary)) File.Delete(temporary); },
                delegate { if (published) Directory.Move(root, stage); },
                delegate { if (Exists(stage)) CleanTree(stage); });
            throw;
        }
        SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
    }

    private static void Uninstall()
    {
        var old = Installed(true);
        RequireIdle();
        var approved = VerifyImage(root, old.Version, old.ManifestHash, old.ToolHash);
        old.CheckBindings();
        var removal = old.Entry;
        var protocol = old.Handler;
        string stage = Path.Combine(parent, ".pg-remove-" + Guid.NewGuid().ToString("N"));
        string temporary = TemporaryLink();
        bool moved = false, linked = false;
        Report("正在移除程序和链接关联…", 100, 100);
        Environment.CurrentDirectory = parent;
        try
        {
#if UNINSTALLER
            string tool = "pg-remove-" + Guid.NewGuid().ToString("N") + ".exe";
            File.Move(uninstaller, Path.Combine(parent, tool));
            retiredTool = tool;
#endif
            Directory.Move(root, stage);
            moved = true;
            File.Move(old.Link, temporary);
            linked = true;
            protocol.Withdraw();
            removal.Withdraw();
        }
        catch
        {
            Rollback(
                delegate { if (moved) Directory.Move(stage, root); },
                delegate { RestoreTool(); },
                delegate { if (linked) File.Move(temporary, old.Link); },
                delegate { removal.Restore(); },
                delegate { protocol.Restore(); });
            throw;
        }
        SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
        // After commit, only private backups remain. Never republish a partially deleted program.
        try
        {
            Rollback(
                delegate { protocol.Discard(); },
                delegate { removal.Discard(); },
                delegate { File.Delete(temporary); },
                delegate { CleanTree(stage, approved, stage.Length + 1); });
        }
        catch (InvalidDataException)
        {
            throw new InvalidDataException("程序已移除，但临时文件或注册项未全部清理。请检查 " + stage + "。");
        }
    }

    private static string retiredTool;

    private static void RestoreTool()
    {
        string name = retiredTool;
        retiredTool = null;
        if (name != null) File.Move(Path.Combine(parent, name), uninstaller);
    }

    // Only a running installed Uninstall.exe needs deferred deletion. The filename contains
    // fixed ASCII plus a generated GUID. User-controlled paths never enter the command line.
    private static void RetireTool()
    {
        if (retiredTool == null) return;
        string program = Path.Combine(Environment.SystemDirectory, "cmd.exe");
        string target = @".\" + retiredTool;
        string args = "/d /q /v:off /c \"for /L %I in (1,1,1000) do @(if not exist " + target +
            " exit /b 0 & del /q " + target + " >nul 2>&1)\"";
        try
        {
            using (Process.Start(new ProcessStartInfo(program, args) {
                WorkingDirectory = parent, UseShellExecute = false, CreateNoWindow = true
            })) { }
        }
        catch (Exception)
        {
            if (!silent) MessageBox.Show("程序已卸载。关闭此窗口后可删除 " + Path.Combine(parent, retiredTool), Title);
        }
    }
}
