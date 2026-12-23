using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Niika")]
[assembly: AssemblyProduct("Niika")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

namespace Niika
{
    internal static class Program
    {
        internal static bool Checking;
        internal static string ProfilePath;
        internal static string ScreenPath;
        internal static string Failure;
        internal static string Result;
        internal static bool Passed;
        internal static Process TestBrowser;
        internal static volatile string Stage = "启动";

        private static string reportPath;
        internal static string HtmlDigest;
        internal static string RuntimeVersion;

        internal static string FileDigest(string path)
        {
            using (var file = File.OpenRead(path))
            using (var sha = SHA256.Create())
                return BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "").ToLowerInvariant();
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MachineInfo
        {
            public ushort Machine;
            public ushort Reserved;
            public uint Attributes;
        }

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetProcessInformation(IntPtr process, int kind, out MachineInfo information, uint bytes);

        // On Windows 11, ProcessMachineTypeInfo identifies the running process, including emulation.
        internal static string Machine()
        {
            MachineInfo info;
            using (var process = Process.GetCurrentProcess())
            {
                if (Environment.OSVersion.Version.Build < 22000 ||
                    !GetProcessInformation(process.Handle, 9, out info, (uint)Marshal.SizeOf(typeof(MachineInfo))))
                    return "unknown";
            }
            switch (info.Machine)
            {
                case 0xaa64: return "arm64";
                case 0x8664: return "x64";
                case 0x014c: return "x86";
                default: return "unknown";
            }
        }

        [STAThread]
        private static int Main(string[] args)
        {
            Checking = args.Length == 1 && args[0] == "--self-test";
            using (var timeout = Checking ? new System.Threading.Timer(OnTimeout, null, 40000, -1) : null)
            {
                try
                {
                    if (Checking)
                    {
                        reportPath = Path.GetFullPath("niika-check.json");
                        ScreenPath = Path.GetFullPath("niika-screen.png");
                        if (File.Exists(reportPath) || File.Exists(ScreenPath))
                        {
                            Console.Error.WriteLine("请从新的空目录运行自测，已有记录将保留。");
                            return 2;
                        }
                        File.WriteAllText(reportPath, "{\"ok\":false,\"error\":\"检查尚未完成\"}");
                        ProfilePath = Path.Combine(Path.GetTempPath(), "Niika-" + Guid.NewGuid().ToString("N"));
                    }
                    else
                    {
                        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                        if (String.IsNullOrEmpty(local)) throw new IOException("无法定位当前用户的本地应用目录。");
                        ProfilePath = Path.Combine(local, "Niika", "WebView2");
                    }

                    RunWindow();
                }
                catch (Exception error)
                {
                    Failure = error.GetBaseException().Message;
                }

                if (!Checking)
                {
                    if (Failure == null) return 0;
                    MessageBox.Show(Stage + "失败。\n" + Failure +
                        "\n\n请确认应用文件完整，且已安装 Microsoft Edge WebView2 Evergreen 运行时。",
                        "Niika", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return 1;
                }

                RemoveTestProfile();
                if (Failure != null || Result == null)
                    return ReportError(Failure ?? "自测完成前窗口已关闭。");
                try
                {
                    File.WriteAllText(reportPath, Result, new UTF8Encoding(false));
                    return Passed ? 0 : 1;
                }
                catch (Exception error)
                {
                    return ReportError(error.Message);
                }
            }
        }

        // Keep WebView2 assembly resolution inside the startup error handler.
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        private static void RunWindow()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
            using (var window = new MainWindow()) Application.Run(window);
        }

        private static int ReportError(string error)
        {
            try
            {
                string json = new JavaScriptSerializer().Serialize(new { ok = false, stage = Stage, process = Machine(), error = error });
                File.WriteAllText(reportPath, json, new UTF8Encoding(false));
                return 1;
            }
            catch (Exception outputError)
            {
                Console.Error.WriteLine(outputError.Message);
                return 2;
            }
        }

        private static void OnTimeout(object state)
        {
            // The UI thread itself may be blocked during runtime initialization.
            ReportError("自测超过 40 秒。");
            Environment.Exit(124);
        }

        private static void RemoveTestProfile()
        {
            try
            {
                using (TestBrowser)
                {
                    if (TestBrowser != null && !TestBrowser.WaitForExit(2000)) return;
                }
                if (Directory.Exists(ProfilePath)) Directory.Delete(ProfilePath, true);
            }
            catch (IOException error) { Console.Error.WriteLine(error.Message); }
            catch (UnauthorizedAccessException error) { Console.Error.WriteLine(error.Message); }
        }
    }

    internal sealed class MainWindow : Form
    {
        private const string Home = "https://niika.invalid/";
        private const string Headers =
            "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n" +
            "X-Content-Type-Options: nosniff\r\nX-DNS-Prefetch-Control: off\r\nReferrer-Policy: no-referrer\r\n" +
            "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
            "img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\r\n";
        private WebView2 view;
        private ulong? navigation;
        private bool served;
        private bool closing;

        internal MainWindow()
        {
            Text = "Niika";
            AutoScaleMode = AutoScaleMode.None;
            StartPosition = FormStartPosition.Manual;
            Rectangle area = Screen.PrimaryScreen.WorkingArea;
            using (Graphics graphics = CreateGraphics())
            {
                float scale = graphics.DpiX / 96f;
                Size = new Size(Math.Min(area.Width, (int)(1240 * scale)), Math.Min(area.Height, (int)(820 * scale)));
                MinimumSize = new Size(Math.Min(Width, (int)(720 * scale)), Math.Min(Height, (int)(480 * scale)));
            }
            Location = new Point(area.Left + (area.Width - Width) / 2, area.Top + (area.Height - Height) / 2);
        }

        protected override async void OnShown(EventArgs e)
        {
            base.OnShown(e);
            try
            {
                Program.Stage = "加载 WebView2";
                var flags = Environment.GetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS") ?? "";
                if (flags.IndexOf("remote-debugging", StringComparison.OrdinalIgnoreCase) >= 0 ||
                    !String.IsNullOrEmpty(Environment.GetEnvironmentVariable("WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER")))
                    throw new InvalidOperationException("请关闭 WebView2 外部调试配置后重试。");
                if (!String.IsNullOrEmpty(Environment.GetEnvironmentVariable("WEBVIEW2_USER_DATA_FOLDER")) ||
                    !String.IsNullOrEmpty(Environment.GetEnvironmentVariable("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER")))
                    throw new InvalidOperationException("请取消对 WebView2 运行时或用户目录的外部指定。");
                CoreWebView2Environment.SetLoaderDllFolderPath(AppDomain.CurrentDomain.BaseDirectory);
                var options = new CoreWebView2EnvironmentOptions { ReleaseChannels = CoreWebView2ReleaseChannels.Stable };
                var env = await CoreWebView2Environment.CreateAsync(null, Program.ProfilePath, options);
                if (IsDisposed) return;
                if (!String.Equals(Path.GetFullPath(env.UserDataFolder).TrimEnd('\\'), Path.GetFullPath(Program.ProfilePath).TrimEnd('\\'),
                    StringComparison.OrdinalIgnoreCase))
                    throw new InvalidOperationException("WebView2 的用户目录被外部配置改写。");

                var controller = env.CreateCoreWebView2ControllerOptions();
                controller.IsInPrivateModeEnabled = true;
                view = new WebView2 { Dock = DockStyle.Fill };
                Controls.Add(view);
                await view.EnsureCoreWebView2Async(env, controller);
                if (IsDisposed) return;
                Program.RuntimeVersion = env.BrowserVersionString;
                CoreWebView2 core = view.CoreWebView2;
                if (Program.Checking) Program.TestBrowser = Process.GetProcessById((int)core.BrowserProcessId);
                if (!core.Profile.IsInPrivateModeEnabled) throw new InvalidOperationException("无法启用 InPrivate 模式。");
                Program.Stage = "设置本地页面";
                view.AllowExternalDrop = false;
                Configure(core, env);
                Program.Stage = "加载内嵌页面";
                core.Navigate(Home);
                view.Focus();
            }
            catch (Exception error) { Fail(error.GetBaseException().Message); }
        }

        private void Configure(CoreWebView2 core, CoreWebView2Environment env)
        {
            var settings = core.Settings;
            settings.AreHostObjectsAllowed = false;
            settings.IsWebMessageEnabled = false;
            settings.AreDevToolsEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreDefaultScriptDialogsEnabled = false;
            settings.AreBrowserAcceleratorKeysEnabled = false;
            settings.IsGeneralAutofillEnabled = false;
            settings.IsPasswordAutosaveEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsBuiltInErrorPageEnabled = false;
            core.PermissionRequested += (s, e) => e.State = CoreWebView2PermissionState.Deny;
            core.DownloadStarting += (s, e) => { e.Cancel = true; e.Handled = true; };
            core.NewWindowRequested += (s, e) => { e.Handled = true; Blocked("新窗口"); };
            core.LaunchingExternalUriScheme += (s, e) => { e.Cancel = true; Blocked("外部应用"); };
            core.FrameNavigationStarting += (s, e) => { e.Cancel = true; Blocked("子页面"); };
            core.ProcessFailed += (s, e) => Fail("WebView2 进程异常。" + e.ProcessFailedKind);
            core.NavigationStarting += (s, e) =>
            {
                if (!navigation.HasValue && e.Uri == Home && !e.IsRedirected)
                    navigation = e.NavigationId;
                else
                {
                    e.Cancel = true;
                    Blocked("其他页面");
                }
            };

            Stream html = Assembly.GetExecutingAssembly().GetManifestResourceStream("Niika.html");
            if (html == null || html.Length == 0) throw new InvalidDataException("缺少内嵌资源 Niika.html。");
            if (Program.Checking)
            {
                using (var sha = SHA256.Create())
                    Program.HtmlDigest = BitConverter.ToString(sha.ComputeHash(html)).Replace("-", "").ToLowerInvariant();
                html.Position = 0;
            }
            // WebView2 reads the stream asynchronously after the request handler returns.
            var page = env.CreateWebResourceResponse(html, 200, "OK", Headers);
            var denied = env.CreateWebResourceResponse(null, 403, "Forbidden", "Cache-Control: no-store\r\n");
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested += (s, e) =>
            {
                if (!served && e.ResourceContext == CoreWebView2WebResourceContext.Document &&
                    e.Request.Method == "GET" && e.Request.Uri == Home)
                {
                    e.Response = page;
                    served = true;
                    return;
                }
                e.Response = denied;
                if (e.Request.Uri != Home + "favicon.ico") Blocked("额外资源请求");
            };
            core.NavigationCompleted += OnLoaded;
        }

        private void Blocked(string reason)
        {
            if (Program.Checking) Fail("已阻止" + reason + "。");
        }

        private void Fail(string message)
        {
            if (closing || IsDisposed) return;
            Program.Failure = message;
            Finish();
        }

        private void Finish()
        {
            closing = true;
            // Leave the current WebView2 callback before tearing down its controller.
            BeginInvoke(new Action(Close));
        }

        private async void OnLoaded(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (closing || e.NavigationId != navigation) return;
            try
            {
                var core = view.CoreWebView2;
                if (!served || !e.IsSuccess || e.HttpStatusCode != 200 || core.Source != Home)
                    throw new InvalidDataException("内嵌页面加载失败。HTTP " + e.HttpStatusCode + "，" + e.WebErrorStatus);
                if (!Program.Checking) return;
                Program.Stage = "获取初始页面截图";
                await Task.Delay(350);
                if (closing || IsDisposed) return;
                if (core.Source != Home) throw new InvalidOperationException("截图前页面地址已改变。");
                using (var image = new MemoryStream())
                {
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, image);
                    if (closing || IsDisposed) return;
                    if (image.Length == 0) throw new InvalidDataException("WebView2 未返回截图。");
                    File.WriteAllBytes(Program.ScreenPath, image.ToArray());
                }

                Program.Stage = "运行页面自测";
                if (core.Source != Home) throw new InvalidOperationException("自测前页面地址已改变。");
                string json = await core.ExecuteScriptAsync(
                    "(function(){try{return window.niikaSelfTest();}catch(e){return {ok:false,error:String(e)};}})()");
                if (closing || IsDisposed) return;
                if (core.Source != Home) throw new InvalidOperationException("自测期间页面地址已改变。");
                var result = new JavaScriptSerializer().DeserializeObject(json) as Dictionary<string, object>;
                object ok;
                if (result == null || !result.TryGetValue("ok", out ok) || !(ok is bool))
                    throw new InvalidDataException("niikaSelfTest() 未返回包含布尔值 ok 的对象。");
                result["process"] = Program.Machine();
                result["runtime"] = Program.RuntimeVersion;
                result["inPrivate"] = core.Profile.IsInPrivateModeEnabled;
                result["htmlSha256"] = Program.HtmlDigest;
                result["exeSha256"] = Program.FileDigest(Assembly.GetExecutingAssembly().Location);
                result["screenshotSha256"] = Program.FileDigest(Program.ScreenPath);
                Program.Result = new JavaScriptSerializer().Serialize(result);
                Program.Passed = (bool)ok;
                Finish();
            }
            catch (Exception error) { Fail(error.GetBaseException().Message); }
        }
    }
}
