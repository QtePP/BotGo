using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PaymentGo
{
    internal sealed partial class MainWindow : Form
    {
        private readonly Timer monitor = new Timer { Interval = 350 };
        private readonly Stopwatch clock = Stopwatch.StartNew();
        private readonly Label status;
        private WebView2 view;
        private ReviewPage page;
        private WinPortalOwner portals;
        private NotifyIcon tray;
        private ContextMenuStrip trayMenu;
        private Icon trayImage;
        private bool closing, confirming, draining;

        protected override bool ShowWithoutActivation { get { return Program.Checking; } }

        internal MainWindow()
        {
            Text = "PaymentGo · 本地工作台";
            AutoScaleMode = AutoScaleMode.None;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.White;
            if (Program.Checking)
            {
                ShowInTaskbar = false;
                ClientSize = new Size(1440, 960);
                var bounds = SystemInformation.VirtualScreen;
                Location = new Point(bounds.Left - Width - 20, bounds.Top);
            }
            else
            {
                Rectangle area = Screen.PrimaryScreen.WorkingArea;
                using (Graphics graphics = CreateGraphics())
                {
                    float scale = graphics.DpiX / 96f;
                    Size = new Size(Math.Min(area.Width, (int)(1340 * scale)), Math.Min(area.Height, (int)(880 * scale)));
                    MinimumSize = new Size(Math.Min(Width, (int)(800 * scale)), Math.Min(Height, (int)(520 * scale)));
                }
                Location = new Point(area.Left + (area.Width - Width) / 2, area.Top + (area.Height - Height) / 2);
            }
            status = new Label { Text = "正在启动本地工作台…", Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter };
            Controls.Add(status);
            monitor.Tick += MonitorHost;
        }

        protected override async void OnShown(EventArgs e)
        {
            base.OnShown(e);
            try
            {
                if (!Program.Checking) CreateTray();
                Program.Stage = "检查 WebView2 配置";
                ReviewPage.CheckOverrides();
#if PAYMENTGO_UAT
                await InitializeSignInAsync();
#else
                await StartDesktopAsync();
#endif
            }
            catch (Exception error) { Fail(error); }
        }

        private bool DesktopCancelled
        {
            get
            {
#if PAYMENTGO_UAT
                return closing || !WorkspaceIsCurrent;
#else
                return closing;
#endif
            }
        }

        private async Task StartDesktopAsync()
        {
            try
            {
                clock.Restart();
                Program.Stage = "启动独立本地服务";
                Program.Service.Start();
                monitor.Start();
                Program.Stage = "等待本地服务";
                page = new ReviewPage(await Program.Service.Ready);
                if (DesktopCancelled) return;
#if !PAYMENTGO_UAT
                Program.VerifyInstanceGuard();
#endif
                Program.Stage = "初始化 WebView2";
#if !PAYMENTGO_UAT
                if (!Program.Restarted) CoreWebView2Environment.SetLoaderDllFolderPath(AppDomain.CurrentDomain.BaseDirectory);
#endif
                var options = new CoreWebView2EnvironmentOptions
                {
                    ReleaseChannels = CoreWebView2ReleaseChannels.Stable,
                    ExclusiveUserDataFolderAccess = true,
                    AreBrowserExtensionsEnabled = false,
                    AllowSingleSignOnUsingOSPrimaryAccount = false,
                    IsCustomCrashReportingEnabled = true,
                    Language = "zh-CN",
                    AdditionalBrowserArguments = "--no-proxy-server --disable-background-networking --disable-component-update --disable-sync" +
                        (Program.Checking ? " --disable-background-timer-throttling --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-features=CalculateNativeWinOcclusion" : "")
                };
                var env = await CoreWebView2Environment.CreateAsync(null, Program.ProfilePath, options);
                if (DesktopCancelled) return;
                Program.Isolated = String.Equals(Path.GetFullPath(env.UserDataFolder).TrimEnd('\\'),
                    Path.GetFullPath(Program.ProfilePath).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);
                if (!Program.Isolated) throw new InvalidOperationException();
                Program.Runtime = env.BrowserVersionString;
                var controller = env.CreateCoreWebView2ControllerOptions();
                controller.IsInPrivateModeEnabled = true;
                view = new WebView2 { Dock = DockStyle.Fill };
                Controls.Add(view);
                await view.EnsureCoreWebView2Async(env, controller);
                if (DesktopCancelled) return;
                var core = view.CoreWebView2;
                Program.BrowserPid = (int)core.BrowserProcessId;
                Program.Browser = Process.GetProcessById(Program.BrowserPid);
                Program.InPrivate = core.Profile.IsInPrivateModeEnabled;
                if (!Program.InPrivate) throw new InvalidOperationException();
                view.AllowExternalDrop = false;
                if (Program.Checking)
                {
                    using (var graphics = view.CreateGraphics()) Program.ZoomFactor = 96.0 / graphics.DpiX;
                    view.ZoomFactor = Program.ZoomFactor;
                }
                core.ProcessFailed += (sender, failure) =>
                {
                    if (!DesktopCancelled && view != null && ReferenceEquals(sender, view.CoreWebView2))
                        Fail("WebView2 进程异常（" + failure.ProcessFailedKind + "）。");
                };
                Program.Stage = "配置本地页面";
                page.Configure(core, env);
                portals = new WinPortalOwner(this, core, env, page, Program.Service);
                Program.Stage = "验证本地服务";
                await page.Authenticate(core);
                if (DesktopCancelled) return;
#if PAYMENTGO_UAT
                await BindAccountAsync(core);
                if (DesktopCancelled) return;
#endif
                Program.Stage = "打开本地工作台";
                core.NavigationCompleted += OnLoaded;
                core.Navigate(page.Home);
            }
            catch (Exception error) { if (!DesktopCancelled) Fail(error); }
        }

        private void MonitorHost(object sender, EventArgs e)
        {
            if (closing) return;
            if (Program.Service.HasExited) { Fail("本地服务意外退出，请检查运行目录及应用文件。"); return; }
            if (Program.NearDeadline) { Fail("页面自测未按时完成。"); return; }
            if (!Program.Checking && !Program.Loaded && clock.ElapsedMilliseconds > 120000)
            {
                Fail("本地工作台启动超时。");
                return;
            }
#if !PAYMENTGO_UAT
            if (Program.Reopen != null && Program.Reopen.WaitOne(0) && !Program.Checking) RestoreWindow();
#endif
        }

        private void CreateTray()
        {
            trayMenu = new ContextMenuStrip();
            var restore = trayMenu.Items.Add("恢复窗口", null, (s, e) => RestoreWindow());
            var hide = trayMenu.Items.Add("隐藏到托盘", null, (s, e) =>
            {
                if (!closing && !confirming) Hide();
            });
            trayMenu.Items.Add(new ToolStripSeparator());
            var exit = trayMenu.Items.Add("退出 PaymentGo", null, (s, e) => Close());
            trayMenu.Opening += (s, e) =>
            {
                restore.Enabled = exit.Enabled = !closing && !confirming;
                hide.Enabled = Visible && !closing && !confirming;
            };
            trayImage = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            tray = new NotifyIcon { Icon = trayImage ?? Icon, ContextMenuStrip = trayMenu, Text = Text };
            tray.DoubleClick += (s, e) => RestoreWindow();
            tray.Visible = true;
        }

        private void RestoreWindow()
        {
            if (closing || Program.Checking) return;
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            if (!Visible) Show();
            Activate();
            BringToFront();
            if (Program.Loaded && view != null && !confirming) view.Focus();
        }

        private async void OnLoaded(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (DesktopCancelled || Program.Loaded || view == null || !ReferenceEquals(sender, view.CoreWebView2)) return;
            try
            {
                var core = view.CoreWebView2;
                if (!e.IsSuccess || e.HttpStatusCode != 200 || !page.IsHome(core.Source))
                {
                    Fail("工作台加载失败（HTTP " + e.HttpStatusCode + "，" + e.WebErrorStatus + "）。");
                    return;
                }
                Program.Loaded = true;
                status.Visible = false;
                view.BringToFront();
#if PAYMENTGO_UAT
                await ShowAccountDesktopAsync(core);
#else
                if (!Program.Checking) { view.Focus(); return; }
                Program.Stage = "核对测试视口";
                view.ZoomFactor = Program.ZoomFactor;
                await Task.Delay(150);
                if (closing) return;
                var size = new JavaScriptSerializer().Deserialize<int[]>(await core.ExecuteScriptAsync("[innerWidth,innerHeight]"));
                if (size == null || size.Length != 2) throw new InvalidDataException();
                Program.CssWidth = size[0];
                Program.CssHeight = size[1];
                Program.Stage = "执行页面自测";
                string script;
                using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("PaymentGo.Test.js"))
                {
                    if (stream == null || stream.Length == 0) throw new InvalidDataException();
                    using (var reader = new StreamReader(stream, Encoding.UTF8, true)) script = reader.ReadToEnd();
                }
                string setup = Program.Restarted ? "window.__pgRestarted=true;\n" : "";
                if (Program.RecoveryTest) setup += "window.__pgRecovery=true;\n";
                if (Program.Pair != null) setup += "window.__pgPairRole='" + Program.Pair.Role + "';\n";
                string start = await core.ExecuteScriptAsync(setup + "(async()=>{\n" + script +
                    "\n})().catch(()=>{window.__pgCheckResult={done:true,ok:false,error:'test script rejected'}});true");
                if (closing) return;
                if (start != "true") throw new InvalidDataException();
                await ObserveTest(core);
#endif
            }
            catch (Exception error) { Fail(error); }
        }

#if !PAYMENTGO_UAT
        private async Task ObserveTest(CoreWebView2 core)
        {
            var json = new JavaScriptSerializer { MaxJsonLength = 262144 };
            string pairFields = Program.Pair == null ? "" : "out:window.__pgPairOut??null,request:window.__pgPairRequest??null,";
            string poll = "(()=>{const r=window.__pgCheckResult;return {" + pairFields +
                "shot:window.__pgShot||null,result:r&&r.done===true?r:null}})()";
            while (!closing)
            {
                await Task.Delay(125);
                if (closing) return;
                if (!page.IsHome(core.Source)) throw new InvalidOperationException();
                string raw = await core.ExecuteScriptAsync(poll);
                if (closing) return;
                var state = json.DeserializeObject(raw) as Dictionary<string, object>;
                if (state == null || page.ContainsSecret(json.Serialize(state))) throw new InvalidDataException();
                object shot, data;
                if (state.TryGetValue("shot", out shot) && shot != null)
                {
                    Program.Stage = "保存工作台截图";
                    await CapturePage(core, shot as string);
                    Program.Stage = "执行页面自测";
                    continue;
                }
                if (Program.Pair != null && await ExchangePairCode(core, state, json)) continue;
                if (!state.TryGetValue("result", out data) || data == null) continue;
                var result = data as Dictionary<string, object>;
                object ok;
                if (result == null || !result.TryGetValue("ok", out ok) || !(ok is bool)) throw new InvalidDataException();
                var safe = (Dictionary<string, object>)ReportValue(result);
                if (Program.Pair != null && PairTest.ContainsCode(json.Serialize(safe))) throw new InvalidDataException();
                Program.Result = safe;
                if (Program.CanInterrupt(Program.Service))
                {
                    Program.Stage = "模拟临时测试服务异常退出";
                    Program.Service.InterruptForRecovery();
                }
                Program.Stage = "页面自测完成";
                Finish();
            }
        }

        private async Task<bool> ExchangePairCode(CoreWebView2 core, Dictionary<string, object> state, JavaScriptSerializer json)
        {
            object output, request;
            if (state.TryGetValue("out", out output) && output != null)
            {
                var message = output as Dictionary<string, object>;
                object kind, value;
                if (message == null || message.Count != 2 || !message.TryGetValue("kind", out kind) ||
                    !message.TryGetValue("value", out value)) throw new InvalidDataException();
                if (!Program.Pair.Publish(kind as string, value as string)) return false;
                string reset = "window.__pgPairOut?.kind===" + json.Serialize(kind) +
                    "&&window.__pgPairOut?.value===" + json.Serialize(value) + "&&(window.__pgPairOut=null,true)";
                if (await core.ExecuteScriptAsync(reset) != "true") throw new InvalidOperationException();
                return true;
            }
            if (state.TryGetValue("request", out request) && request != null)
            {
                string kind = request as string;
                string value = Program.Pair.Receive(kind);
                if (value == null) return false;
                string deliver = "window.__pgPairRequest===" + json.Serialize(kind) + "&&(window.__pgPairIn=" +
                    json.Serialize(new { kind, value }) + ",window.__pgPairRequest=null,true)";
                if (await core.ExecuteScriptAsync(deliver) != "true") throw new InvalidOperationException();
                return true;
            }
            return false;
        }

        // Preserve test counters and short labels. Web content, paths, addresses and
        // credential-bearing fields do not belong in a portable report.
        private static object ReportValue(object value)
        {
            var fields = value as Dictionary<string, object>;
            if (fields != null)
            {
                var safe = new Dictionary<string, object>();
                foreach (var field in fields)
                {
                    if (Program.Pair != null && PairTest.ContainsCode(field.Key)) continue;
                    if (!Regex.IsMatch(field.Key, @"\A[\p{L}\p{N}_.-]{1,64}\z") ||
                        Regex.IsMatch(field.Key, @"[A-Za-z0-9_-]{42,}")) continue;
                    if (!(field.Value is bool) && Regex.IsMatch(field.Key,
                        @"token|secret|password|cookie|authorization|credential|api.?key|url|path", RegexOptions.IgnoreCase)) continue;
                    safe[field.Key] = ReportValue(field.Value);
                }
                return safe;
            }
            var values = value as object[];
            if (values != null) return Array.ConvertAll(values, ReportValue);
            var text = value as string;
            if (Program.Pair != null && text != null && PairTest.ContainsCode(text)) return "[redacted]";
            if (text != null && (!Regex.IsMatch(text, @"\A[\p{L}\p{M}\p{N} _().,!?，。！？·-]{0,160}\z")
                || Regex.IsMatch(text, @"[A-Za-z0-9_-]{32,}|bearer |password |token |secret ", RegexOptions.IgnoreCase)))
                return "[redacted]";
            return value;
        }

        private async Task CapturePage(CoreWebView2 core, string name)
        {
            if (name == null || !Regex.IsMatch(name, @"\A[A-Za-z0-9_-]{1,80}\z") ||
                Regex.IsMatch(name, @"\A(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])\z", RegexOptions.IgnoreCase)
                || (Program.Pair != null && PairTest.ContainsCode(name))
                || Program.Screenshots.Count >= 32) throw new InvalidDataException();
            await Task.Delay(150);
            if (closing || !page.IsHome(core.Source)) return;
            using (var image = new MemoryStream())
            {
                await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, image);
                if (closing) return;
                if (image.Length < 64 || !page.IsHome(core.Source)) throw new InvalidDataException();
                string filename = name + ".png";
                var captured = await portals.CompositeAsync(image.ToArray());
                using (var file = new FileStream(Path.Combine(Program.OutputFolder, filename), FileMode.CreateNew, FileAccess.Write))
                    file.Write(captured, 0, captured.Length);
                Program.Screenshots.Add(filename);
            }
            string reset = await core.ExecuteScriptAsync("window.__pgShot==='" + name + "'&&(window.__pgShot=null,true)");
            if (!closing && reset != "true") throw new InvalidOperationException();
        }

#endif

        private void Fail(Exception error)
        {
            if (closing) return;
            Program.RecordFailure(error);
            Finish();
        }

        private void Fail(string message)
        {
            if (closing) return;
            Program.Failure = message;
            Finish();
        }

        private void Finish()
        {
            if (closing || IsDisposed) return;
            closing = true;
            monitor.Stop();
            draining = true;
            BeginInvoke(new Action(DrainAndClose));
        }

        private async void DrainAndClose()
        {
            try
            {
                // Shutdown must not wait on a WebView2 callback after Application.Run has returned.
                // Stop admitting reads, seal the pipe, then release both controllers on their STA.
                string previousStage = Program.Stage;
                Program.Stage = "等待本机服务和窗口退出";
#if PAYMENTGO_UAT
                await FinishAccountAsync();
#endif
                if (portals != null) { portals.Dispose(); portals = null; }
                Program.Service.RequestStop();
                if (view != null) { view.Dispose(); view = null; }
                status.Text = "正在关闭工作台…";
                status.Visible = true;
                await Program.DrainAsync();
                Program.Stage = previousStage;
            }
            catch (Exception error) { Program.RecordFailure(error); }
            finally
            {
                draining = false;
                if (!IsDisposed) Close();
            }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
#if PAYMENTGO_UAT
            if (e.CloseReason == CloseReason.WindowsShutDown || e.CloseReason == CloseReason.TaskManagerClosing)
            {
                // Windows can terminate the process before an async revocation returns.
                // Never block system shutdown. Clear local access first and request revocation.
                if (!closing) BeginSystemExit();
            }
            else if (draining) { e.Cancel = true; return; }
            else if (!closing && e.CloseReason != CloseReason.UserClosing)
            {
                e.Cancel = true;
                Finish();
                return;
            }
#else
            if (draining && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; return; }
#endif
            if (!closing && !Program.Checking && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                if (!confirming)
                {
                    confirming = true;
                    BeginInvoke(new Action(ConfirmClose));
                }
                return;
            }
            closing = true;
            base.OnFormClosing(e);
        }

        private async void ConfirmClose()
        {
            bool idle = false;
            if (closing) return;
#if PAYMENTGO_UAT
            if (!Program.Loaded) { Finish(); return; }
#endif
            try
            {
                if (Program.Loaded && page.IsHome(view.CoreWebView2.Source))
                {
                    var check = view.CoreWebView2.ExecuteScriptAsync("window.__pgBusy===false");
                    idle = await Task.WhenAny(check, Task.Delay(800)) == check && await check == "true";
                }
            }
            catch (Exception) { /* Missing status requires explicit confirmation. */ }
            if (closing) return;
            if (!idle && (!Visible || WindowState == FormWindowState.Minimized)) RestoreWindow();
            if (idle || MessageBox.Show(this, "关闭工作台会停止本地服务，正在执行的任务可能中断。确定退出吗？",
                "PaymentGo", MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.Yes)
                Finish();
            confirming = false;
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                closing = true;
                monitor.Dispose();
#if PAYMENTGO_UAT
                DisposeAccountViews();
#endif
                if (portals != null) { portals.Dispose(); portals = null; }
                if (tray != null)
                {
                    tray.Visible = false;
                    tray.Dispose();
                    tray = null;
                }
                if (trayMenu != null) { trayMenu.Dispose(); trayMenu = null; }
                if (trayImage != null) { trayImage.Dispose(); trayImage = null; }
            }
            base.Dispose(disposing);
        }
    }
}
