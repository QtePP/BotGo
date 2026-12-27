using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace PaymentGo
{
    internal sealed class ReviewPage
    {
        private readonly Uri home;
        private readonly string origin, socket, token;
        private string credential;
        private byte[] index;
        private string headers;

        internal string Home { get { return home.AbsoluteUri; } }

        internal ReviewPage(string line)
        {
            if (String.IsNullOrEmpty(line)) throw new InvalidDataException();
            var hello = new JavaScriptSerializer().DeserializeObject(line) as Dictionary<string, object>;
            object type, value;
            if (hello == null || !hello.TryGetValue("type", out type) || !"ready".Equals(type)
                || !hello.TryGetValue("url", out value) || !(value is string)) throw new InvalidDataException();
            var match = Regex.Match((string)value, @"\Ahttp://127\.0\.0\.1:([1-9][0-9]{0,4})/\?token=([A-Za-z0-9_-]{43})\z");
            if (!match.Success) throw new InvalidDataException();
            int port = Int32.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture);
            if (port < 1024 || port > 65535) throw new InvalidDataException();
            token = match.Groups[2].Value;
            string authority = "127.0.0.1:" + match.Groups[1].Value;
            origin = "http://" + authority;
            home = new Uri(origin + "/");
            socket = "ws://" + authority;
        }

        // Exchange only our freshly spawned server's launch token. No browser receives the URL.
        // The HTTP client has an empty, per-launch cookie jar and cannot follow a redirect or use a proxy.
        internal async Task Authenticate(CoreWebView2 core)
        {
            using (var handler = new HttpClientHandler
            {
                UseProxy = false, AllowAutoRedirect = false, UseDefaultCredentials = false,
                UseCookies = true, CookieContainer = new CookieContainer()
            })
            using (var http = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(20), MaxResponseContentBufferSize = 8388608 })
            {
                http.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", core.Settings.UserAgent);
                using (var exchange = await http.GetAsync(new Uri(home, "?token=" + token)))
                {
                    var target = exchange.Headers.Location;
                    if (exchange.StatusCode != HttpStatusCode.SeeOther || target == null || new Uri(home, target).AbsoluteUri != Home)
                        throw new InvalidDataException();
                }
                Program.Stage = "检查本次启动会话";
                var cookies = handler.CookieContainer.GetCookies(home);
                if (cookies.Count != 1 || !cookies[0].HttpOnly || cookies[0].Secure || cookies[0].Expired
                    || cookies[0].Path != "/" || !Regex.IsMatch(cookies[0].Name, @"\Adsh-auth-[A-Za-z0-9_-]{43}\z"))
                    throw new InvalidDataException();
                credential = cookies[0].Value;
                if (String.IsNullOrEmpty(credential)) throw new InvalidDataException();
                Program.Stage = "建立独立浏览器会话";
                var manager = core.CookieManager;
                var session = manager.CreateCookie(cookies[0].Name, credential, home.Host, "/");
                session.IsHttpOnly = true;
                session.SameSite = CoreWebView2CookieSameSiteKind.Strict;
                manager.AddOrUpdateCookie(session);

                // Keep the original HTML bytes. Add a per-port policy to the document response,
                // including connections such as WebSockets that may not raise a resource event.
                Program.Stage = "读取本地工作台首页";
                using (var page = await http.GetAsync(home))
                {
                    if (page.StatusCode != HttpStatusCode.OK || page.Content.Headers.ContentType == null ||
                        !String.Equals(page.Content.Headers.ContentType.MediaType, "text/html", StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException();
                    index = await page.Content.ReadAsByteArrayAsync();
                    if (index.Length == 0) throw new InvalidDataException();
                    headers = "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n" +
                        "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nX-DNS-Prefetch-Control: off\r\n" +
                        "Content-Security-Policy: connect-src 'self' " + socket + " blob: data:; " +
                        "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'\r\n";
                    IEnumerable<string> policies;
                    if (page.Headers.TryGetValues("Content-Security-Policy", out policies))
                        foreach (string policy in policies) headers += "Content-Security-Policy: " + policy + "\r\n";
                }
            }
        }

        internal bool IsHome(string raw)
        {
            Uri uri;
            return IsHttp(raw) && Uri.TryCreate(raw, UriKind.Absolute, out uri)
                && (uri.AbsolutePath == "/" || uri.AbsolutePath == "/index.html")
                && raw.IndexOf("token=", StringComparison.OrdinalIgnoreCase) < 0;
        }

        private bool IsHttp(string raw)
        {
            return raw != null && raw.StartsWith(origin + "/", StringComparison.Ordinal);
        }

        private bool IsEmbedded(string raw)
        {
            return raw == "about:blank" || raw == "about:srcdoc" || (raw != null &&
                (raw.StartsWith("blob:" + origin + "/", StringComparison.Ordinal) ||
                 raw.StartsWith("data:", StringComparison.Ordinal)));
        }

        internal bool ContainsSecret(string text)
        {
            return text.Contains(token) || (!String.IsNullOrEmpty(credential) && text.Contains(credential));
        }

        internal void Configure(CoreWebView2 core, CoreWebView2Environment env)
        {
            var settings = core.Settings;
            settings.AreHostObjectsAllowed = false;
            settings.IsWebMessageEnabled = true;
            settings.AreDevToolsEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreDefaultScriptDialogsEnabled = false;
            settings.AreBrowserAcceleratorKeysEnabled = false;
            settings.IsGeneralAutofillEnabled = false;
            settings.IsPasswordAutosaveEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsBuiltInErrorPageEnabled = false;
            core.PermissionRequested += (s, e) => { e.State = CoreWebView2PermissionState.Deny; Program.Blocked++; };
            core.DownloadStarting += (s, e) => { e.Cancel = true; e.Handled = true; Program.Blocked++; };
            core.NewWindowRequested += (s, e) => { e.Handled = true; Program.Blocked++; };
            core.LaunchingExternalUriScheme += (s, e) => { e.Cancel = true; Program.Blocked++; };
            core.BasicAuthenticationRequested += (s, e) => { e.Cancel = true; Program.Blocked++; };
            core.ClientCertificateRequested += (s, e) => { e.Cancel = true; e.Handled = true; Program.Blocked++; };
            core.NavigationStarting += (s, e) =>
            {
                if (!IsHome(e.Uri)) { e.Cancel = true; Program.Blocked++; }
            };
            core.FrameNavigationStarting += (s, e) =>
            {
                if (!IsHttp(e.Uri) && !IsEmbedded(e.Uri)) { e.Cancel = true; Program.Blocked++; }
            };
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested += (s, e) =>
            {
                var raw = e.Request.Uri;
                if (e.ResourceContext == CoreWebView2WebResourceContext.Document && IsHome(raw) && e.Request.Method == "GET")
                {
                    e.Response = env.CreateWebResourceResponse(new MemoryStream(index, false), 200, "OK", headers);
                    return;
                }
                if (IsHttp(raw) || IsEmbedded(raw) || (raw != null && raw.StartsWith(socket + "/", StringComparison.Ordinal))) return;
                e.Response = env.CreateWebResourceResponse(null, 403, "Forbidden", "Cache-Control: no-store\r\n");
                Program.Blocked++;
            };
        }

        internal static void CheckOverrides()
        {
            foreach (string name in new[] { "ADDITIONAL_BROWSER_ARGUMENTS", "BROWSER_EXECUTABLE_FOLDER", "USER_DATA_FOLDER",
                "CHANNEL_SEARCH_KIND", "RELEASE_CHANNELS", "RELEASE_CHANNEL_PREFERENCE", "PIPE_FOR_SCRIPT_DEBUGGER", "WAIT_FOR_SCRIPT_DEBUGGER" })
                if (!String.IsNullOrEmpty(Environment.GetEnvironmentVariable("WEBVIEW2_" + name)))
                    throw new InvalidOperationException();
            string exe = Path.GetFileName(Assembly.GetExecutingAssembly().Location);
            foreach (var root in new[] { Registry.LocalMachine, Registry.CurrentUser })
            foreach (string option in new[] { "BrowserExecutableFolder", "AdditionalBrowserArguments", "UserDataFolder", "ReleaseChannels", "ChannelSearchKind" })
            using (var key = root.OpenSubKey(@"Software\Policies\Microsoft\Edge\WebView2\" + option))
            {
                if (key == null) continue;
                foreach (string name in new[] { "*", exe, "PaymentGo", "BotGo" })
                    if (key.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames) != null)
                        throw new InvalidOperationException();
            }
        }
    }
}
