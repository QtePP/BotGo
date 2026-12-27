// Optional Windows-only test. Only the dedicated Edge process can receive UI Automation actions.
#if PAYMENTGO_EDGE_TEST
using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Automation;

namespace PaymentGo
{
    internal sealed partial class FixtureApi
    {
        // Windows may retain an earlier application name for the same protocol.
        private static readonly string[] ProtocolPrompts = {
            "打开 BotGo UAT", "打开 BotGo", "Open BotGo UAT", "Open BotGo",
            "打开 PaymentGo UAT", "打开 PaymentGo", "Open PaymentGo UAT", "Open PaymentGo", "打开", "Open"
        };

        private static bool IsApplication(string label)
        {
            return label != null && (label.Contains("BotGo") || label.Contains("PaymentGo"));
        }

        private static AutomationElement Match(AutomationElement root, ControlType type, params string[] labels)
        {
            foreach (string name in labels)
            {
                var item = root.FindFirst(TreeScope.Descendants, new AndCondition(
                    new PropertyCondition(AutomationElement.ControlTypeProperty,type),
                    new PropertyCondition(AutomationElement.NameProperty,name)));
                if (item != null && item.Current.IsEnabled && !item.Current.IsOffscreen) return item;
            }
            return null;
        }

        private static bool Click(AutomationElement item)
        {
            object invoke;
            if (item == null || !item.TryGetCurrentPattern(InvokePattern.Pattern, out invoke)) return false;
            ((InvokePattern)invoke).Invoke();
            return true;
        }

        // Keep UI Automation off the UI thread. The only address comes from the local fixture.
        private Task OpenEdge(Uri address, int sequence)
        {
            return Task.Factory.StartNew(() => RunEdge(address,sequence), CancellationToken.None,
                TaskCreationOptions.LongRunning, TaskScheduler.Default);
        }

        private void RunEdge(Uri address, int sequence)
        {
            string stage = "edge_start";
            try
            {
                if (address.Scheme != "http" || address.Host != "127.0.0.1" ||
                    address.AbsolutePath != "/paymentgo/auth/desktop/start" || address.UserInfo != "" ||
                    address.Fragment != "" || address.AbsoluteUri.Contains("\"")) throw new InvalidOperationException();
                var program = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                    @"Microsoft\Edge\Application\msedge.exe");
                var profile = Path.Combine(root,"Edge-" + Guid.NewGuid().ToString("N"));
                if (!File.Exists(program) || Directory.Exists(profile)) throw new InvalidOperationException();
                Directory.CreateDirectory(profile);
                var args = "--user-data-dir=\"" + profile + "\" --inprivate --no-first-run --no-default-browser-check " +
                    "--disable-background-networking --disable-component-update --disable-sync --disable-extensions " +
                    "--disable-background-mode --no-proxy-server --force-renderer-accessibility " +
                    "--host-resolver-rules=\"MAP * ~NOTFOUND, EXCLUDE 127.0.0.1\" --app=\"" + address.AbsoluteUri + "\"";
                using (var process = Process.Start(new ProcessStartInfo(program,args) {UseShellExecute=false}))
                {
                    try
                    {
                        var clock = Stopwatch.StartNew();
                        stage = "edge_window";
                        bool approved = false, followed = false, consented = false;
                        while (!stop.IsCancellationRequested && clock.ElapsedMilliseconds < 36500)
                        {
                            if (Exchanges == sequence && approved && followed) return;
                            Thread.Sleep(160);
                            process.Refresh();
                            if (process.HasExited) throw new InvalidOperationException();
                            var handle = process.MainWindowHandle;
                            if (handle == IntPtr.Zero) continue;
                            try
                            {
                                var window = AutomationElement.FromHandle(handle);
                                if (window.Current.ProcessId != process.Id) throw new InvalidOperationException();
                                if (!approved)
                                {
                                    stage = "edge_approve";
                                    approved = Click(Match(window,ControlType.Button,"确认授权"));
                                }
                                else if (!followed)
                                {
                                    stage = "edge_return";
                                    followed = Click(Match(window,ControlType.Hyperlink,"返回 BotGo","返回 PaymentGo"));
                                    // Edge shows the external-app confirmation before it accepts user input.
                                    if (followed) Thread.Sleep(1750);
                                }
                                else if (!consented)
                                {
                                    stage = "edge_protocol_prompt";
                                    var button = Match(window,ControlType.Button,ProtocolPrompts);
                                    if (button != null)
                                    {
                                        var texts = window.FindAll(TreeScope.Descendants,
                                            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Text));
                                        bool named = IsApplication(button.Current.Name);
                                        foreach (AutomationElement text in texts)
                                            if (IsApplication(text.Current.Name)) named = true;
                                        if (named) consented = Click(button);
                                    }
                                }
                                else stage = Match(window,ControlType.Button,ProtocolPrompts) == null
                                    ? "edge_exchange" : "edge_prompt_remains";
                            }
                            catch (ElementNotAvailableException) { /* The local document is navigating. */ }
                        }
                        throw new TimeoutException();
                    }
                    finally
                    {
                        if (!process.HasExited)
                        {
                            process.CloseMainWindow();
                            if (!process.WaitForExit(6000)) Failure = stage + "_close";
                        }
                    }
                }
            }
            catch (Exception) { Failure = Failure ?? stage; }
        }
    }
}
#endif
