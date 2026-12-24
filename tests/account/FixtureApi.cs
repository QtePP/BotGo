// Compiled only into the Windows integration check. No alternate origin in the UAT build.
using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using PaymentGo.DesktopMvp;

namespace PaymentGo.DesktopMvp
{
    // Use the shipped request builders, DTOs, response checks and authorization headers.
    internal sealed partial class HttpsDesktopApi
    {
        internal HttpsDesktopApi(int port)
        {
            if (port < 1024 || port > 65535) throw new ArgumentOutOfRangeException("port");
            authRoot = new Uri("http://127.0.0.1:" + port.ToString(CultureInfo.InvariantCulture) + "/paymentgo/auth/");
            http = new HttpClient(new HttpClientHandler {
                AllowAutoRedirect = false, UseCookies = false, UseDefaultCredentials = false, UseProxy = false
            }) { Timeout = TimeSpan.FromSeconds(15), MaxResponseContentBufferSize = 65536 };
        }

        internal Uri FixtureStart(string instanceId, string state, string challenge)
        {
            return StartUri(authRoot, instanceId, state, challenge);
        }
    }
}

namespace PaymentGo
{
    internal sealed partial class FixtureApi : IDesktopApi, IDisposable
    {
        private readonly HttpsDesktopApi api;
        private readonly string root;
        private readonly int owner = Thread.CurrentThread.ManagedThreadId;
        private readonly CancellationTokenSource stop = new CancellationTokenSource();
        private Task closed = Task.CompletedTask;
        private bool disposed;

        internal string LastCallback { get; private set; }
        internal string Failure { get; private set; }
        internal int Opened { get; private set; }
        private int exchanges;
        internal int Exchanges { get { return Volatile.Read(ref exchanges); } }
        internal int MeCalls { get; private set; }
        internal int Logouts { get; private set; }

        internal FixtureApi(int port, string tempRoot)
        {
            root = Path.GetFullPath(tempRoot);
            if (root.StartsWith(@"\\", StringComparison.Ordinal)) throw new ArgumentException("local_directory_required");
            api = new HttpsDesktopApi(port);
        }

        public void OpenLogin(string instanceId, string state, string challenge)
        {
            if (disposed || Thread.CurrentThread.ManagedThreadId != owner || !Application.MessageLoop)
                throw new InvalidOperationException("fixture_ui_required");
            var start = api.FixtureStart(instanceId, state, challenge);
            LastCallback = null;
            Opened++;
#if PAYMENTGO_EDGE_TEST
            if (Opened == 2)
            {
                closed = Task.WhenAll(closed, OpenEdge(start,Opened));
                return;
            }
#endif
            closed = Task.WhenAll(closed, LoginAsync(start, state, stop.Token));
        }

        // Await while pumping the STA, then check Failure before removing the caller's temporary root.
        internal Task WaitClosedAsync() { return closed; }

        private static async Task Within(Task work, Task deadline)
        {
            if (await Task.WhenAny(work, deadline) != work || deadline.IsCompleted) throw new TimeoutException();
            await work;
        }

        private async Task LoginAsync(Uri start, string state, CancellationToken stopping)
        {
            // Leave the workbench's WebMessageReceived callback before opening another native window.
            await Task.Yield();
            if (stopping.IsCancellationRequested) return;
            string stage = "fixture_environment";
            CoreWebView2Environment environment = null;
            Task<bool> exited = null;
            try
            {
                using (var lifetime = CancellationTokenSource.CreateLinkedTokenSource(stopping))
                using (var window = new Form { Text = "PaymentGo local authorization", Width = 560, Height = 380 })
                using (var view = new WebView2 { Dock = DockStyle.Fill })
                {
                    var deadline = Task.Delay(30000, lifetime.Token);
                    window.FormClosed += (s, e) => lifetime.Cancel();
                    window.Controls.Add(view);
                    window.Show();
                    var profile = Path.Combine(root, "Login-" + Guid.NewGuid().ToString("N"));
                    var options = new CoreWebView2EnvironmentOptions {
                        ReleaseChannels = CoreWebView2ReleaseChannels.Stable,
                        ExclusiveUserDataFolderAccess = true, AreBrowserExtensionsEnabled = false,
                        AllowSingleSignOnUsingOSPrimaryAccount = false, IsCustomCrashReportingEnabled = true,
                        AdditionalBrowserArguments = "--no-proxy-server --disable-background-networking " +
                            "--disable-component-update --disable-sync --host-resolver-rules=\"MAP * ~NOTFOUND, EXCLUDE 127.0.0.1\""
                    };
                    var creating = CoreWebView2Environment.CreateAsync(null, profile, options);
                    await Within(creating, deadline);
                    environment = await creating;
                    if (!String.Equals(Path.GetFullPath(environment.UserDataFolder).TrimEnd('\\'), profile,
                        StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException();
                    var exit = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                    environment.BrowserProcessExited += (s, e) =>
                        exit.TrySetResult(e.BrowserProcessExitKind == CoreWebView2BrowserProcessExitKind.Normal);
                    var controller = environment.CreateCoreWebView2ControllerOptions();
                    controller.IsInPrivateModeEnabled = true;
                    stage = "fixture_view";
                    exited = exit.Task;
                    await Within(view.EnsureCoreWebView2Async(environment, controller), deadline);
                    var core = view.CoreWebView2;
                    if (!core.Profile.IsInPrivateModeEnabled) throw new InvalidOperationException();
                    view.AllowExternalDrop = false;
                    var confirm = new Uri(start, "confirm").AbsoluteUri;
                    Restrict(core, environment, start.AbsoluteUri, confirm, lifetime);

                    stage = "fixture_start";
                    await LoadAsync(core, start.AbsoluteUri, deadline, () =>
                    {
                        core.Navigate(start.AbsoluteUri);
                        return Task.CompletedTask;
                    });
                    stage = "fixture_approve";
                    await LoadAsync(core, confirm, deadline,
                        () => core.ExecuteScriptAsync("document.querySelector('button#approve').click()"));
                    stage = "fixture_link";
                    var read = core.ExecuteScriptAsync("document.querySelector('a#complete').getAttribute('href')");
                    await Within(read, deadline);
                    string raw = new JavaScriptSerializer { MaxJsonLength = 512 }.Deserialize<string>(await read);
                    if (core.Source != confirm || !DesktopAuth.ValidCallback(raw) ||
                        !raw.StartsWith("paymentgo-uat:/auth/callback?state=" + state + "&nonce=", StringComparison.Ordinal))
                        throw new InvalidOperationException();
                    stage = "fixture_shell";
                    LastCallback = raw;
                    using (var launched = Process.Start(new ProcessStartInfo(raw) { UseShellExecute = true })) { }
                    stage = "fixture_close";
                }
            }
            catch (Exception) { Failure = Failure ?? stage; }
            finally
            {
                if (exited != null && (await Task.WhenAny(exited, Task.Delay(10000)) != exited || !await exited))
                    Failure = Failure ?? "fixture_browser_exit";
                GC.KeepAlive(environment);
            }
        }

        private static async Task LoadAsync(CoreWebView2 core, string target, Task deadline, Func<Task> navigate)
        {
            var done = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            EventHandler<CoreWebView2NavigationCompletedEventArgs> onLoad = (s, e) =>
                done.TrySetResult(e.IsSuccess && e.HttpStatusCode == 200 && core.Source == target);
            core.NavigationCompleted += onLoad;
            try
            {
                await Within(navigate(), deadline);
                await Within(done.Task, deadline);
                if (!await done.Task) throw new InvalidOperationException();
            }
            finally { core.NavigationCompleted -= onLoad; }
        }

        private static void Restrict(CoreWebView2 core, CoreWebView2Environment env,
            string start, string confirm, CancellationTokenSource lifetime)
        {
            var settings = core.Settings;
            settings.AreHostObjectsAllowed = settings.IsWebMessageEnabled = false;
            settings.AreDevToolsEnabled = settings.AreDefaultContextMenusEnabled = false;
            settings.AreBrowserAcceleratorKeysEnabled = settings.AreDefaultScriptDialogsEnabled = false;
            settings.IsGeneralAutofillEnabled = settings.IsPasswordAutosaveEnabled = false;
            settings.IsStatusBarEnabled = settings.IsBuiltInErrorPageEnabled = false;
            core.ProcessFailed += (s, e) => lifetime.Cancel();
            core.PermissionRequested += (s, e) => { e.State = CoreWebView2PermissionState.Deny; };
            core.BasicAuthenticationRequested += (s, e) => { e.Cancel = true; };
            core.ClientCertificateRequested += (s, e) => { e.Cancel = true; e.Handled = true; };
            core.DownloadStarting += (s, e) => { e.Cancel = true; e.Handled = true; };
            core.NewWindowRequested += (s, e) => { e.Handled = true; };
            core.LaunchingExternalUriScheme += (s, e) => { e.Cancel = true; };
            core.FrameNavigationStarting += (s, e) => { e.Cancel = true; };
            core.NavigationStarting += (s, e) =>
            {
                if (e.IsRedirected || (e.Uri != start && e.Uri != confirm)) e.Cancel = true;
            };
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested += (s, e) =>
            {
                if (e.ResourceContext == CoreWebView2WebResourceContext.Document &&
                    ((e.Request.Uri == start && e.Request.Method == "GET") ||
                     (e.Request.Uri == confirm && e.Request.Method == "POST"))) return;
                e.Response = env.CreateWebResourceResponse(null, 403, "Forbidden", "Cache-Control: no-store\r\n");
            };
        }

        public Task<Grant> RedeemAsync(string instanceId, string state, string nonce, string verifier)
        {
            Interlocked.Increment(ref exchanges);
            return api.RedeemAsync(instanceId, state, nonce, verifier);
        }

        public Task<Person> MeAsync(string token)
        {
            MeCalls++;
            return api.MeAsync(token);
        }

        public Task RevokeAsync(string token)
        {
            Logouts++;
            return api.RevokeAsync(token);
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            stop.Cancel();
            stop.Dispose();
            LastCallback = null;
            api.Dispose();
        }
    }
}
