// Only compiled into a separate acceptance process. No test command is compiled into the installer.
// The operating system launches the installed release EXE for every URI activation in this scenario.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;
using PaymentGo.DesktopMvp;

namespace PaymentGo
{
    internal static class DesktopFlow
    {
        internal static string Dir;
        internal static string Exe;
        internal static string Stage = "initialize";
        internal static readonly List<string> Checks = new List<string>();
        internal static readonly List<string> Views = new List<string>();
        internal static bool Complete;
        internal static int[] LaunchResults = new int[0];
        internal static bool OriginalWindow, OriginalService;

        [STAThread]
        private static int Main(string[] args)
        {
            if (args.Length != 3) return 2;
            AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
            AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
            Dir = Path.GetFullPath(args[1]);
            Exe = Path.GetFullPath(args[2]);
            if (!Directory.Exists(Dir) || Directory.GetFileSystemEntries(Dir).Length != 0 || !File.Exists(Exe)) return 2;
            var code = 1;
            using (var deadline = new System.Threading.Timer(s => {
                Console.Error.WriteLine("Timed out at " + Stage);
                Environment.Exit(124);
            }, null, 260000, -1))
            {
                try
                {
                    string expected = "\"" + Exe + "\" --auth-callback \"%1\"";
                    using (var key = Registry.ClassesRoot.OpenSubKey(@"paymentgo-uat\shell\open\command"))
                        Require(key != null && String.Equals(expected, key.GetValue("") as string,
                            StringComparison.OrdinalIgnoreCase), "registered handler belongs to installed build");
                    using (var gate = new UatInstance(Program.AccountChannel))
                    using (var provider = new FixtureApi(Int32.Parse(args[0]), Dir))
                    {
                        Require(gate.IsOwner, "owns isolated interactive channel");
                        var origin = new Uri("http://127.0.0.1:" + args[0] + "/");
                        code = Program.RunAccountOwner(gate, Dir, origin, provider, form =>
                            form.Shown += (s, e) => form.BeginInvoke(new Action(() => form.Exercise(provider))));
                        if (!Complete) throw new InvalidOperationException("stopped during exercise");
                        Require(code == 0 && provider.Failure == null, "window closed");
                        Require(provider.Logouts == 3 && Program.Service.Exited && Program.Service.JobEmpty &&
                            Program.Service.StopObserved && !Program.Service.Forced, "exit revoked the final session");
                    }
                }
                catch (Exception e)
                {
                    Console.Error.WriteLine("Stopped at " + Stage + " (" + e.GetBaseException().GetType().Name + ")");
                    code = 1;
                }
                var json = new JavaScriptSerializer().Serialize(new {
                    ok = code == 0 && Complete, stage = Stage, checks = Checks.ToArray(), pages = Views.ToArray(),
                    activationExitCodes = LaunchResults, originalWindow = OriginalWindow, originalBackend = OriginalService
                });
                File.WriteAllText(Path.Combine(Dir,"flow.json"),json,new UTF8Encoding(false));
                Console.WriteLine(json);
                return code;
            }
        }

        internal static void Require(bool ok, string what)
        {
            Stage = what;
            if (!ok) throw new InvalidOperationException(what);
            Checks.Add(what);
        }
    }

    internal sealed partial class MainWindow
    {
        private static async Task Until(Func<bool> condition, string label, int timeout = 45000)
        {
            DesktopFlow.Stage = label;
            var timer = Stopwatch.StartNew();
            while (!condition())
            {
                if (timer.ElapsedMilliseconds >= timeout) throw new TimeoutException(label);
                await Task.Delay(85);
            }
        }

        private async Task PageTrue(string expression, string label, int timeout = 22000)
        {
            DesktopFlow.Stage = label;
            var timer = Stopwatch.StartNew();
            while (await view.CoreWebView2.ExecuteScriptAsync("!!(" + expression + ")") != "true")
            {
                if (timer.ElapsedMilliseconds >= timeout) throw new TimeoutException(label);
                await Task.Delay(90);
            }
        }

        private async Task ClickAccount(string command)
        {
            string expr = "document.querySelector('[data-pg-account=\"" + command + "\"]')";
            await PageTrue(expr + "&&!" + expr + ".disabled", "enabled " + command);
            // Posting the click in a new browser task allows the IPC reply to finish before logout
            // destroys the workbench document.
            await view.CoreWebView2.ExecuteScriptAsync("setTimeout(()=>" + expr + ".click(),0);true");
        }

        private async Task CaptureEvidence(string name)
        {
            using (var file = File.Open(Path.Combine(DesktopFlow.Dir, name + ".png"),FileMode.CreateNew))
                await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
        }

        private async Task SignIn(FixtureApi provider, int sequence, string expected)
        {
            await Until(() => readyToSignIn && signIn.Visible && signIn.Continue.Enabled, "login button");
            var hwnd = Handle;
            signIn.Continue.PerformClick();
            await Until(() => identity.Phase == "signedIn" || identity.Phase == "failed" ||
                provider.Failure != null || closing, "callback and exchange");
            await provider.WaitClosedAsync();
            if (provider.Failure != null) throw new InvalidOperationException(provider.Failure);
            DesktopFlow.Require(identity.Phase == "signedIn" && identity.AccountId == expected, "confirmed subject " + sequence);
            await Until(() => Program.Loaded && WorkspaceIsCurrent && !signIn.Visible, "desktop loaded", 75000);
            DesktopFlow.Require(hwnd == Handle && provider.Opened == sequence && provider.Exchanges == sequence,
                "same window after system protocol " + sequence);
            string name = sequence % 2 == 1 ? "Fixture Alpha" : "Fixture Beta";
            await PageTrue("document.querySelector('[data-pg-account-name]')?.textContent==='" + name + "'","account badge " + sequence);
            await PageTrue("document.querySelector('.pg-ticket')", "board ready");
            DesktopFlow.Require(Program.Service.Pid > 0 && !Program.Service.HasExited && Program.InPrivate &&
                Program.Isolated && accountBridge != null, "one active isolated workbench " + sequence);
        }

        // Inspect only the synthetic binding and count. No message bodies or identifiers go to the report.
        private async Task<string> AccountSession(bool expectBound)
        {
            var core = view.CoreWebView2;
            await core.ExecuteScriptAsync(@"delete window.__qaBound; (async () => {
              const headers={'X-Pg-Local':'1'};
              const state=await (await fetch('/api/paymentgo/state',{headers})).json();
              const id=state.value?.items.find(t=>t.id==='PG-251')?.sessionId;
              const rows=(await (await fetch('/api/paymentgo/trace',{headers})).json()).trace;
              const calls=rows.filter(t=>t.type==='tool/result'&&t.tool==='paymentgo_inspect'&&t.status==='returned');
              window.__qaBound={value:id||'',count:calls.filter(t=>t.session===id).length,total:calls.length};
            })(); true");
            await PageTrue("window.__qaBound!==undefined","query isolated state");
            string pred = expectBound ? "__qaBound.value.length>0&&__qaBound.count===1&&__qaBound.total===1" :
                "__qaBound.value===''&&__qaBound.total===0";
            DesktopFlow.Require(await core.ExecuteScriptAsync(pred) == "true",
                expectBound ? "one real DSH result in original profile" : "no inherited session in other profile");
            return await core.ExecuteScriptAsync("__qaBound.value");
        }

        private async Task OpenComposer()
        {
            var core = view.CoreWebView2;
            await core.ExecuteScriptAsync(@"Array.from(document.querySelectorAll('nav button,nav [role=button],nav span,nav a'))
                .find(e=>e.textContent.trim()==='SuperAgent'||e.getAttribute('aria-label')==='SuperAgent').click()");
            await PageTrue("document.querySelector('#pg-target')", "select sample issue");
        }

        private async Task<string> CreateSession()
        {
            DesktopFlow.Stage = "submit to local DSH";
            var core = view.CoreWebView2;
            await OpenComposer();
            await core.ExecuteScriptAsync(@"(() => {
                const t=document.querySelector('#pg-target'), a=document.querySelector('#pg-ask');
                t.value='PG-251';t.dispatchEvent(new Event('change',{bubbles:true}));
                a.value='读取演练';a.dispatchEvent(new Event('input',{bubbles:true}));
                document.querySelector('[data-pg-action=submit]').click();
            })()");
            await PageTrue("document.body.innerText.includes('已读取本会话内存计数')&&window.__pgBusy===false",
                "DSH synthetic reader completed",35000);
            string initial=await AccountSession(true);
            await core.ExecuteScriptAsync(@"Array.from(document.querySelectorAll('nav button,nav [role=button],nav span,nav a'))
                .find(e=>e.textContent.trim()==='交付概览'||e.getAttribute('aria-label')==='交付概览').click()");
            await PageTrue("document.querySelector('[data-pg-app=overview] [data-pg-account-name]')?.textContent==='Fixture Alpha'","back to account");
            return initial;
        }

        private async Task EndSignIn(FixtureApi provider, int number)
        {
            await ClickAccount("details");
            await ClickAccount("logout");
            await ClickAccount("confirm-logout");
            await Until(() => !signingOut && readyToSignIn && identity.AccountId == null &&
                !Program.Loaded && provider.Logouts == number, "sign out " + number);
            DesktopFlow.Require(view == null && portals == null && Program.Service.Exited && Program.Service.StopObserved &&
                Program.Service.JobEmpty && !Program.Service.Forced && Program.Service.ExitCode == 0,
                "isolated workbench drained " + number);
        }

        internal async void Exercise(FixtureApi provider)
        {
            try
            {
                var hwnd = Handle;
                DesktopFlow.Require(Program.Service.Pid == 0 && !Program.Loaded && boundAccount == null && signIn.Visible,
                    "no backend before identity");
                using (var bitmap = new Bitmap(signIn.Width,signIn.Height))
                {
                    signIn.DrawToBitmap(bitmap,signIn.ClientRectangle);
                    bitmap.Save(Path.Combine(DesktopFlow.Dir,"login.png"),System.Drawing.Imaging.ImageFormat.Png);
                }
                await SignIn(provider,1,"fixture-a");
                var firstRoot = Program.Root;
                var firstPid = Program.Service.Pid;
                await CaptureEvidence("workspace");
                DesktopFlow.Stage = "navigation";
                string[] names = {"交付概览","SuperAgent","我的待办","快捷入口","原型工坊","案例回流","运行中心"};
                string[] ids = {"overview","agent","todos","portals","studio","cases","ops"};
                for (int i=0;i<ids.Length;i++)
                {
                    string find = "Array.from(document.querySelectorAll('nav button,nav [role=button],nav span,nav a')).find(e=>e.textContent.trim()==='" +
                        names[i] + "'||e.getAttribute('aria-label')==='" + names[i] + "')";
                    await PageTrue(find,"nav " + ids[i]);
                    await view.CoreWebView2.ExecuteScriptAsync(find + ".click()");
                    await PageTrue("document.querySelector('[data-pg-app=" + ids[i] +
                        "] [data-pg-account-name]')?.textContent==='Fixture Alpha'","same account " + ids[i]);
                    DesktopFlow.Views.Add(ids[i]);
                }
                DesktopFlow.Require(hwnd == Handle && Program.Service.Pid == firstPid && provider.MeCalls == 1,
                    "seven panels share the same account");
                await ClickAccount("details");
                await PageTrue("document.querySelector('[data-pg-account-id]')?.textContent==='fixture-a'","account id");
                var rev = await view.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-pg-account-revision]').dataset.pgAccountRevision");
                await ClickAccount("refresh");
                await PageTrue("document.querySelector('[data-pg-account-revision]').dataset.pgAccountRevision!==" + rev +
                    "&&document.querySelector('[data-pg-account-status]')?.textContent==='已核验本人'", "fresh revision");
                await CaptureEvidence("me");
                await ClickAccount("close");
                DesktopFlow.Require(provider.MeCalls == 2 && identity.AccountId == "fixture-a", "refresh revalidated same subject");
                string previous = await CreateSession();
                await OpenComposer();
                await view.CoreWebView2.ExecuteScriptAsync(@"(() => {
                    const field=document.querySelector('#pg-ask'), target=document.querySelector('#pg-target');
                    target.value='PG-251';target.dispatchEvent(new Event('change',{bubbles:true}));
                    field.value='本机验收草稿';field.dispatchEvent(new Event('input',{bubbles:true}));
                })()");
                trayMenu.Items[1].PerformClick();
                DesktopFlow.Require(!Visible && provider.Logouts == 0 && !Program.Service.HasExited,
                    "tray hide kept account and backend");
                DesktopFlow.Stage = "ten simultaneous processes";
                // The external driver starts all ten installed copies. Blocking ten workers inside
                // the owner itself could delay its I/O completions on small virtual machines.
                Console.WriteLine("PG_TEST_LAUNCH_TEN");
                Console.Out.Flush();
                var codes = await Task.Factory.StartNew(() => Console.ReadLine(),
                    System.Threading.CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default);
                DesktopFlow.LaunchResults = new JavaScriptSerializer { MaxJsonLength = 120 }.Deserialize<int[]>(codes);
                await Until(() => Visible, "tray activation",12000);
                DesktopFlow.OriginalWindow = hwnd == Handle;
                DesktopFlow.OriginalService = firstPid == Program.Service.Pid && !Program.Service.HasExited;
                DesktopFlow.Require(DesktopFlow.LaunchResults.Length == 10 && DesktopFlow.LaunchResults.All(x=>x == 0) &&
                    DesktopFlow.OriginalWindow &&
                    DesktopFlow.OriginalService, "ten concurrent starts kept one window and backend");
                string old = provider.LastCallback;
                using (var replay = new UatInstance(Program.AccountChannel,true))
                    DesktopFlow.Require(await Task.Run(()=>replay.Forward(old,5000)),"replay delivered to owner");
                await PageTrue("document.querySelector('#pg-ask')?.value==='本机验收草稿'&&document.querySelector('#pg-target')?.value==='PG-251'",
                    "draft visible after reactivation");
                DesktopFlow.Require(provider.Logouts == 0 && provider.MeCalls == 2 &&
                    await AccountSession(true) == previous, "tray activation preserved the draft and session");
                await EndSignIn(provider,1);
                DesktopFlow.Require(provider.Exchanges == 1 && signIn.Visible && hwnd == Handle,"no second exchange on replay");
                await SignIn(provider,2,"fixture-b");
#if PAYMENTGO_EDGE_TEST
                DesktopFlow.Require(provider.LastCallback == null && provider.Failure == null &&
                    provider.Exchanges == 2, "external Edge returned the second login through Windows");
#endif
                DesktopFlow.Require(hwnd == Handle && firstPid != Program.Service.Pid && firstRoot != Program.Root &&
                    provider.MeCalls == 3, "different account isolated by profile with a new backend");
                await AccountSession(false);
                await OpenComposer();
                await PageTrue("document.querySelector('#pg-ask')?.value===''", "other account has an empty composer");
                DesktopFlow.Require(identity.AccountId == "fixture-b", "no inherited draft in other profile");
                await EndSignIn(provider,2);
                DesktopFlow.Require(provider.Exchanges == 2 && provider.Logouts == 2 && provider.Failure == null,
                    "both logouts reached the service");
                await SignIn(provider,3,"fixture-a");
                var restored = await AccountSession(true);
                DesktopFlow.Require(restored == previous && Program.Root == firstRoot && Handle == hwnd,
                    "original account recovered exactly one session");
                DesktopFlow.Complete = true;
            }
            catch(Exception e)
            {
                Console.Error.WriteLine("Flow stopped at " + DesktopFlow.Stage + " " + e.GetBaseException().GetType().Name
                    + (provider.Failure == null ? "" : " " + provider.Failure));
            }
            finally { Finish(); }
        }
    }
}
