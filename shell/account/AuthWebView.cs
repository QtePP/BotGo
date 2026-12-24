using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace PaymentGo.DesktopMvp
{
    // Attach exactly once to the trusted, local workbench view. Never attach to a portal.
    internal sealed class AuthWebView : IDisposable
    {
        private readonly CoreWebView2 core;
        private readonly DesktopAuth auth;
        private readonly string trusted;
        private readonly Timer timer;
        private bool disposed;

        // Supply the canonical post-bootstrap app document, from the authenticated backend launcher.
        // Do not use the first URL supplied by a document, a command line or a redirect.
        internal AuthWebView(CoreWebView2 view, DesktopAuth session, Uri document)
        {
            if (view == null) throw new ArgumentNullException("view");
            if (session == null) throw new ArgumentNullException("session");
            if (document == null || !document.IsAbsoluteUri || document.Scheme != "http" ||
                document.Host != "127.0.0.1" || document.Port < 1024 || document.Port == 7399 ||
                document.UserInfo != "" || document.AbsolutePath != "/" ||
                document.Query != "" || document.Fragment != "" ||
                document.OriginalString != document.AbsoluteUri)
                throw new ArgumentException("isolated_workbench_required");
            core = view;
            trusted = document.AbsoluteUri;
            auth = session;
            core.WebMessageReceived += Receive;
            auth.Changed += Publish;
            timer = new Timer { Interval = 1000 };
            timer.Tick += Poll;
            timer.Start();
            // A document already loaded before binding may have sent its first read.
            Publish(auth.Snapshot());
        }

        private void Poll(object sender, EventArgs e) { if (!disposed) auth.Tick(); }

        private bool Allowed(string source)
        {
            // Compare the actual document string. Do not normalize other paths to the home page.
            return !disposed && source != null &&
                (source == trusted || source.StartsWith(trusted + "#", StringComparison.Ordinal));
        }

        private void Publish(string json)
        {
            if (disposed) return;
            try { if (Allowed(core.Source)) core.PostWebMessageAsJson(json); }
            catch (InvalidOperationException) { /* Navigation/teardown. The next document explicitly reads. */ }
            catch (COMException) { /* The view has already closed. */ }
        }

        private async void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (disposed || !Object.ReferenceEquals(sender, core)) return;
            string command;
            try
            {
                if (!Allowed(e.Source) || !Allowed(core.Source)) return;
                command = e.TryGetWebMessageAsString();
            }
            catch (ArgumentException) { return; }
            catch (InvalidOperationException) { return; }
            catch (COMException) { return; }
            switch (command)
            {
                case "paymentgo.auth.read": Publish(auth.Snapshot()); break;
                case "paymentgo.auth.login": auth.Login(); break;
                case "paymentgo.auth.refresh": await auth.RefreshAsync(); break;
                case "paymentgo.auth.logout":
                case "paymentgo.auth.cancel": await auth.LogoutAsync(); break;
            }
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            timer.Stop();
            timer.Dispose();
            auth.Changed -= Publish;
            try { core.WebMessageReceived -= Receive; }
            catch (InvalidOperationException) { /* The view has already closed. */ }
            catch (COMException) { /* The native view has disconnected. */ }
        }
    }
}
