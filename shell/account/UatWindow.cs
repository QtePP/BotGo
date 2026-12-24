using System;
using System.IO;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using PaymentGo.DesktopMvp;

namespace PaymentGo
{
    internal sealed partial class MainWindow
    {
        private UatInstance singleton;
        private DesktopAuth identity;
        private AuthWebView accountBridge;
        private SignInView signIn;
        private string localHome, boundAccount, lastNotice;
        private Uri authority;
        private FileStream accountLock;
        private readonly Timer identityTimer = new Timer { Interval = 1000 };
        private Task startup = Task.CompletedTask;
        private Task releasing = Task.CompletedTask;
        private bool signingOut, readyToSignIn;

        internal void ConfigureAccount(UatInstance gate, IDesktopApi api, string home, Uri origin)
        {
            singleton = gate;
            localHome = home;
            authority = origin;
            Text = "PaymentGo UAT · 登录";
            if (api != null && authority != null)
            {
                identity = new DesktopAuth(api);
                identity.Changed += IdentityChanged;
            }
        }

        private Task InitializeSignInAsync()
        {
            CoreWebView2Environment.SetLoaderDllFolderPath(AppDomain.CurrentDomain.BaseDirectory);
            status.Visible = false;
            signIn = new SignInView();
            Controls.Add(signIn);
            signIn.BringToFront();
            signIn.Continue.Click += (s, e) => {
                if (identity == null || !readyToSignIn || signingOut || closing) return;
                if (identity.Phase == "waiting" || identity.Phase == "exchanging") CancelLogin();
                else if (identity.Phase != "signedIn") identity.Login();
            };
            singleton.Listen(QueueActivation);
            readyToSignIn = true;
            if (identity == null)
            {
                Text = "PaymentGo UAT · 企业登录未配置";
                signIn.UpdateState("unconfigured", null);
            }
            else
            {
                identityTimer.Tick += (s, e) => { if (!closing) identity.Tick(); };
                identityTimer.Start();
                IdentityChanged(identity.Snapshot());
            }
            return Task.CompletedTask;
        }

        private async void CancelLogin()
        {
            try { await identity.LogoutAsync(); }
            catch (Exception error) { Fail(error); }
        }

        // The pipe worker hands the original URI to the UI thread without printing it.
        private bool QueueActivation(string message)
        {
            if (closing || IsDisposed || !IsHandleCreated || !UatInstance.IsAllowed(message)) return false;
            try { BeginInvoke(new Action(() => ApplyActivation(message))); return true; }
            catch (InvalidOperationException) { return false; }
        }

        private async void ApplyActivation(string message)
        {
            if (closing || IsDisposed) return;
            try
            {
                if (message == "activate") { RestoreWindow(); return; }
                if (identity == null || signingOut || identity.Phase != "waiting") return;
                if (await identity.AcceptAsync(message)) RestoreWindow();
            }
            catch (Exception error) { Fail(error); }
        }

        private bool WorkspaceIsCurrent
        {
            get
            {
                return !signingOut && identity != null && boundAccount != null &&
                    String.Equals(identity.AccountId, boundAccount, StringComparison.Ordinal);
            }
        }

        private void IdentityChanged(string snapshot)
        {
            if (closing || IsDisposed || signIn == null) return;
            try
            {
                var state = new JavaScriptSerializer().DeserializeObject(snapshot) as System.Collections.Generic.Dictionary<string,object>;
                var subject = state["accountId"] as string;
                var phase = state["phase"] as string;
                lastNotice = state["reason"] as string;
                if (signingOut) return;
                if (boundAccount != null && !String.Equals(boundAccount, subject, StringComparison.Ordinal))
                {
                    // Conceal synchronously. Release native objects outside the WebMessageReceived event.
                    signingOut = true;
                    readyToSignIn = false;
                    monitor.Stop();
                    if (view != null) view.Visible = false;
                    portals?.ChangeScope(null, null);
                    signIn.UpdateState("ending", lastNotice);
                    signIn.Visible = true;
                    signIn.BringToFront();
                    Text = "PaymentGo UAT · 正在退出";
                    releasing = ReleaseWorkspaceAsync();
                    return;
                }
                if (phase == "signedIn")
                {
                    if (boundAccount != null || String.IsNullOrWhiteSpace(subject)) return;
                    readyToSignIn = false;
                    signIn.UpdateState("loading", null);
                    accountLock = Program.BeginAccount(localHome, authority, subject);
                    boundAccount = subject;
                    startup = StartDesktopAsync();
                    return;
                }
                Text = "PaymentGo UAT · 登录";
                signIn.UpdateState(phase, lastNotice);
            }
            catch (Exception error) { Fail(error); }
        }

        private async Task BindAccountAsync(CoreWebView2 core)
        {
            await core.AddScriptToExecuteOnDocumentCreatedAsync(
                "if (window.top === window) Object.defineProperty(window,'__paymentGoAccountRequired',{value:true});");
            if (DesktopCancelled) return;
            accountBridge = new AuthWebView(core, identity, new Uri(page.Home));
        }

        private Task ShowAccountDesktopAsync(CoreWebView2 core)
        {
            if (!DesktopCancelled && view != null && ReferenceEquals(core, view.CoreWebView2))
            {
                signIn.Visible = false;
                Text = "PaymentGo UAT · 工作台";
                view.Focus();
            }
            return Task.CompletedTask;
        }

        private void DetachDesktop()
        {
            accountBridge?.Dispose();
            accountBridge = null;
            portals?.Dispose();
            portals = null;
            Program.Service.RequestStop();
            if (view != null)
            {
                view.Dispose();
                view = null;
            }
            page = null;
        }

        private async Task ReleaseWorkspaceAsync()
        {
            try
            {
                await Task.Yield();
                Program.Service.RequestStop();
                await startup;
                DetachDesktop();
                await Program.DrainAsync();
                Program.EndAccount();
                // Logout clears the visible identity first. Do not begin another login while its revoke is outstanding.
                await identity.AwaitRevocationsAsync();
                accountLock?.Dispose();
                accountLock = null;
                boundAccount = null;
                if (closing) return;
                signingOut = false;
                readyToSignIn = true;
                IdentityChanged(identity.Snapshot());
            }
            catch (Exception error) { Fail(error); }
        }

        private void BeginSystemExit()
        {
            Program.systemEnding = true;
            closing = true;
            monitor.Stop();
            identityTimer.Stop();
            accountBridge?.Dispose();
            accountBridge = null;
            if (identity != null)
            {
                identity.Changed -= IdentityChanged;
                var ended = identity.CloseAsync(1500);
                if (ended.Status != TaskStatus.RanToCompletion || !ended.Result)
                    Program.Failure = "系统结束会话，账号撤销结果未确认。";
            }
            Program.Service.RequestStop();
        }

        private async Task FinishAccountAsync()
        {
            identityTimer.Stop();
            readyToSignIn = false;
            if (view != null) view.Visible = false;
            accountBridge?.Dispose();
            accountBridge = null;
            if (identity != null) identity.Changed -= IdentityChanged;
            var cleanup = identity == null ? Task.FromResult(true) : identity.CloseAsync(20000);
            if (signingOut) await releasing;
            else
            {
                Program.Service.RequestStop();
                await startup;
                DetachDesktop();
            }
            if (!await cleanup) Program.Failure = Program.Failure ?? "账号已从本机清除，服务器注销状态未确认。";
        }

        private void DisposeAccountViews()
        {
            identityTimer.Dispose();
            if (identity != null) identity.Changed -= IdentityChanged;
            accountBridge?.Dispose();
            accountBridge = null;
            accountLock?.Dispose();
            accountLock = null;
        }
    }
}
