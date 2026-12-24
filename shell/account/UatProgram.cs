using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;
using PaymentGo.DesktopMvp;

namespace PaymentGo
{
    internal static partial class Program
    {
        internal static bool systemEnding;
        internal const string AccountChannel = "PaymentGo.UAT.Desktop";
        internal const string PolicyKey = @"SOFTWARE\PaymentGo\UAT";

        // Enter before resolving any profile, creating a form, or launching Node.
        // Callback invocations never become owners, including after the original window exits.
        private static int RunUat(string[] args)
        {
            bool callback = args.Length == 2 && args[0] == "--auth-callback" && UatInstance.IsCallback(args[1]);
            if (args.Length != 0 && !callback) return 2;
            try
            {
                using (var instance = new UatInstance(AccountChannel, callback))
                {
                    if (!instance.IsOwner)
                        return instance.Forward(callback ? args[1] : "activate", 4000) ? 0 : 3;
                    if (callback) return 3;
                    using (var maintenance = new Mutex(false, @"Local\PaymentGo-UAT-Install-Interop"))
                    {
                        bool acquired;
                        try { acquired = maintenance.WaitOne(0); }
                        catch (AbandonedMutexException) { acquired = true; }
                        if (!acquired) return 4;
                        try
                        {
                            Uri authority;
                            using (var gateway = ReadPolicy(out authority))
                            {
                                var home = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                                if (String.IsNullOrEmpty(home)) throw new InvalidOperationException();
                                return RunAccountOwner(instance, home, authority, gateway, null);
                            }
                        }
                        finally { maintenance.ReleaseMutex(); }
                    }
                }
            }
            catch (Exception error)
            {
                RecordFailure(error);
                if (!callback)
                    MessageBox.Show(Failure, "PaymentGo UAT", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }

        // The deployment supplies a fixed, machine-administered HTTPS origin. User-writable
        // settings, web content and protocol parameters have no control over the endpoint.
        private static HttpsDesktopApi ReadPolicy(out Uri authority)
        {
            authority = null;
            using (var hklm = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
            using (var key = hklm.OpenSubKey(PolicyKey, false))
            {
                if (key == null) return null;
                var value = key.GetValue("Authority", null, RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
                Uri approved;
                if (String.IsNullOrEmpty(value) || !Uri.TryCreate(value, UriKind.Absolute, out approved)) return null;
                try
                {
                    var api = new HttpsDesktopApi(approved);
                    authority = approved;
                    return api;
                }
                catch (ArgumentException) { return null; }
            }
        }

        // A single UI thread owns the session and the top-level window across identity changes.
        internal static int RunAccountOwner(UatInstance gate, string home, Uri origin, IDesktopApi gateway,
            Action<MainWindow> configure)
        {
            if (gate == null || !gate.IsOwner) return 3;
            Architecture = Machine();
            if (Architecture != "x64" && Architecture != "arm64") return 2;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
            using (var main = new MainWindow())
            {
                main.ConfigureAccount(gate, gateway, home, origin);
                configure?.Invoke(main);
                try { Application.Run(main); }
                finally { DrainAsync().GetAwaiter().GetResult(); }
            }
            if (Failure == null) return 0;
            if (configure == null && !systemEnding)
                MessageBox.Show(Failure, "PaymentGo UAT", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }

        internal static FileStream BeginAccount(string home, Uri origin, string accountId)
        {
            if (origin == null || String.IsNullOrWhiteSpace(accountId) || (shutdown != null && !shutdown.IsCompleted))
                throw new InvalidOperationException("Account workspace not ready.");
            string key;
            using (var hash = SHA256.Create())
            {
                byte[] binding = Encoding.UTF8.GetBytes(origin.GetLeftPart(UriPartial.Authority) + "\n" + accountId);
                key = BitConverter.ToString(hash.ComputeHash(binding)).Replace("-", "").ToLowerInvariant();
            }
            var data = Folder(Folder(home, "PaymentGo-UAT-Data"), "Accounts");
            var root = Folder(data, key);
            var owned = new FileStream(Path.Combine(root, ".owner"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
            try
            {
                Root = root;
                ProfilePath = Folder(root, "WebView2");
                Service = new RuntimeJob();
                shutdown = null;
                Browser = null;
                BrowserPid = 0;
                Runtime = null;
                Loaded = InPrivate = Isolated = browserExited = false;
                return owned;
            }
            catch { owned.Dispose(); throw; }
        }

        internal static void EndAccount()
        {
            if (Service.Pid != 0 && (!Service.Exited || !Service.JobEmpty || Service.Forced ||
                !Service.StopObserved || Service.ExitCode != 0))
                throw new InvalidOperationException("Backend exit unconfirmed.");
            if (Browser != null && !browserExited) throw new InvalidOperationException("WebView2 exit unconfirmed.");
            Loaded = false;
            Root = ProfilePath = null;
        }
    }
}
