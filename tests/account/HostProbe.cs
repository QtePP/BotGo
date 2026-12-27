// Standalone Windows acceptance tool. Never compiled into PaymentGo.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Win32;

internal static class HostProbe
{
    private static string program;
    private static string progress = "arguments";
    private static string Digest(string file)
    {
        using (var stream = File.OpenRead(file))
        using (var h = SHA256.Create()) return BitConverter.ToString(h.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
    }

    private static void Expect(bool value, string label)
    {
        if (!value) throw new InvalidOperationException(label);
        progress = label;
    }

    private static Process Launch(string args)
    {
        return Process.Start(new ProcessStartInfo(program, args) {
            UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(program)
        });
    }

    private static void ExitCode(Process p, int value, string label)
    {
        using (p) Expect(p.WaitForExit(15000) && p.ExitCode == value, label);
    }

    private static bool Locked(Process p)
    {
        p.Refresh();
        return !p.HasExited && p.MainWindowHandle != IntPtr.Zero &&
            p.MainWindowTitle == "BotGo UAT · 企业登录未配置";
    }

    private static int Main(string[] args)
    {
        try
        {
            if (args.Length != 4) return 2;
            program = Path.GetFullPath(args[0]);
            var exe = Assembly.LoadFrom(program);
            string entry = exe.EntryPoint.DeclaringType.FullName;
            Expect(entry == "PaymentGo.Program" && exe.EntryPoint.Name == "Main" &&
                exe.GetName().Version.ToString() == "0.3.0.0", "entry");
            Expect(exe.GetCustomAttribute<AssemblyTitleAttribute>().Title == "BotGo" &&
                exe.GetCustomAttribute<AssemblyProductAttribute>().Product == "BotGo", "BotGo branding");
            foreach (string name in new[] {"PaymentGo.DesktopMvp.DesktopAuth","PaymentGo.DesktopMvp.HttpsDesktopApi",
                "PaymentGo.DesktopMvp.AuthWebView","PaymentGo.UatInstance","PaymentGo.MainWindow","PaymentGo.SignInView"})
                Expect(exe.GetType(name, false) != null, "account bindings");
            Expect(exe.GetManifestResourceNames().Length == 0, "no test resources");
            using (var key = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
            using (var policy = key.OpenSubKey(@"SOFTWARE\PaymentGo\UAT"))
                Expect(policy == null || policy.GetValue("Authority") == null, "use an unconfigured test machine");
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string accounts = Path.Combine(appData, "PaymentGo-UAT-Data");
            Expect(!Directory.Exists(accounts), "clean profile required");
            string callback = "--auth-callback paymentgo-uat:/auth/callback?state=" + new string('A',43) + "&nonce=" + new string('B',43);
            ExitCode(Launch("--self-test"), 2, "review mode refused");
            ExitCode(Launch("--auth-callback paymentgo-uat:/invalid"), 2, "bad URI refused");
            ExitCode(Launch(callback), 3, "orphan refused");
            using (var main = Launch(""))
            {
                try
                {
                    var timer = Stopwatch.StartNew();
                    while (!main.HasExited && !Locked(main) && timer.ElapsedMilliseconds < 25000) Thread.Sleep(80);
                    Expect(Locked(main), "login locked");
                    IntPtr hwnd = main.MainWindowHandle;
                    var children = new Process[10];
                    for (int i=0;i<children.Length;i++) children[i] = Launch("");
                    foreach (var child in children) ExitCode(child,0,"concurrent activation");
                    ExitCode(Launch(callback),0,"unsolicited callback delivered only to owner");
                    Expect(Locked(main) && hwnd == main.MainWindowHandle, "one window");
                    Expect(!Directory.Exists(accounts), "no account or backend root before sign-in");
                }
                finally
                {
                    if (!main.HasExited)
                    {
                        main.CloseMainWindow();
                        if (!main.WaitForExit(20000)) throw new TimeoutException("main close");
                    }
                }
                Expect(main.ExitCode == 0, "clean close");
            }
            var report = new {
                ok=true, exeSha256=Digest(program), overlaySha256=Digest(args[1]), runtimeSha256=Digest(args[2]),
                entryPoint=entry, testResource=false, locked=true, testArgsRejected=true,
                orphanRejected=true, additionalLaunches=10, originalWindow=true, profileBeforeLogin=false, normalExit=true
            };
            string text = new JavaScriptSerializer().Serialize(report);
            using(var file=new FileStream(args[3], FileMode.CreateNew, FileAccess.Write))
            using(var writer=new StreamWriter(file,new UTF8Encoding(false))) writer.WriteLine(text);
            Console.WriteLine(text);
            return 0;
        }
        catch(Exception error)
        {
            Console.Error.WriteLine("Probe stopped after " + progress + " (" + error.GetBaseException().GetType().Name + ")");
            return 1;
        }
    }
}
