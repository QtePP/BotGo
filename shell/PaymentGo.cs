using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("PaymentGo")]
[assembly: AssemblyProduct("PaymentGo")]
#if PAYMENTGO_UAT
[assembly: AssemblyVersion("0.3.0.0")]
[assembly: AssemblyFileVersion("0.3.0.0")]
#else
[assembly: AssemblyVersion("0.2.1.0")]
[assembly: AssemblyFileVersion("0.2.1.0")]
#endif

namespace PaymentGo
{
    internal static partial class Program
    {
#if PAYMENTGO_UAT
        internal static bool Checking { get { return false; } }
        internal static bool NearDeadline { get { return false; } }
#else
        internal static bool Checking;
        internal static bool RecoveryTest { get; private set; }
        internal static PairTest Pair;
        internal static int CssWidth, CssHeight;
        internal static string OutputFolder;
#endif
        internal static double ZoomFactor;
        internal static string Architecture, Root, ProfilePath, Runtime;
        internal static int BrowserPid;
        internal static Process Browser;
        internal static bool InPrivate, Loaded, Isolated;
        internal static RuntimeJob Service { get; private set; } = new RuntimeJob();
#if !PAYMENTGO_UAT
        internal static bool Restarted { get; private set; }
        internal static readonly List<string> Screenshots = new List<string>();
        internal static Dictionary<string, object> Result;
#endif
        internal static volatile string Stage = "启动", Failure;
        internal static int Blocked;
        private static bool browserExited;
        private static Task shutdown;
#if !PAYMENTGO_UAT
        internal static EventWaitHandle Reopen;
        private static bool removed, ownsTestRoot;
        private static long nodeWaitMs, browserWaitMs;
        private static bool standardTest, guardRejected, guardClean, recoveryJobReaped;
        private static RuntimeJob guardProbe;
        private static bool restartRequested;
        private static int firstNodePid, firstBrowserPid;
        private static Dictionary<string, object> firstCheck;
        private static object firstCleanup;
        private static FileStream report;
        private static readonly object reportLock = new object();
        private static readonly Stopwatch elapsed = Stopwatch.StartNew();
        internal static bool NearDeadline { get { return Checking && elapsed.ElapsedMilliseconds >= 155000; } }

#endif
        [STAThread]
        private static int Main(string[] args)
        {
            // DSH encodes the absolute workspace in a session path. Use the .NET 4.8
            // path implementation for this process, including cleanup of deep test roots.
            AppContext.SetSwitch("Switch.System.IO.UseLegacyPathHandling", false);
            AppContext.SetSwitch("Switch.System.IO.BlockLongPaths", false);
#if PAYMENTGO_UAT
            return RunUat(args);
#else
            string role = args.Length == 1 && args[0] == "--pair-test-a" ? "A" :
                args.Length == 1 && args[0] == "--pair-test-b" ? "B" : null;
            standardTest = args.Length == 1 && args[0] == "--self-test";
            RecoveryTest = args.Length == 1 && args[0] == "--recovery-test";
            Checking = role != null || standardTest || RecoveryTest;
            if (!Checking && args.Length != 0) return 2;
            if (Checking)
            {
                try
                {
                    OutputFolder = Directory.GetCurrentDirectory();
                    if (role != null) Pair = new PairTest(role, OutputFolder);
                    report = new FileStream(Path.Combine(OutputFolder, "desktop-report.json"),
                        FileMode.CreateNew, FileAccess.Write, FileShare.Read);
                    WriteReport(new { ok = false, stage = Stage, pending = true });
                }
                catch (Exception) { return 2; }
            }
            using (var deadline = Checking ? new System.Threading.Timer(TimedOut, null, 180000, -1) : null)
            {
                try
                {
                    if (Pair != null)
                    {
                        Stage = "检查双实例交接目录";
                        Pair.Open();
                    }
                    Architecture = Machine();
                    if (Architecture != "x64" && Architecture != "arm64") throw new PlatformNotSupportedException();
                    Stage = "建立独立运行目录";
                    string parent = Checking ? Path.GetTempPath() : Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                    if (String.IsNullOrEmpty(parent)) throw new DirectoryNotFoundException();
                    string name = Checking ? "PaymentGo-Test-" + Guid.NewGuid().ToString("N") : "PaymentGoReview";
                    if (Checking && Directory.Exists(Path.Combine(parent, name))) throw new IOException();
                    Root = Folder(parent, name);
                    ownsTestRoot = Checking;
                    RunOwner();
                }
                catch (Exception error) { RecordFailure(error); }
                finally
                {
                    if (Pair != null) Pair.Dispose();
                    Cleanup();
                }

                if (!Checking)
                {
                    if (Failure == null) return 0;
                    MessageBox.Show(Failure + "\n\n请检查应用文件、目录权限、WebView2 Evergreen 运行时及外部调试配置。",
                        "PaymentGo", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return 1;
                }
                try
                {
                    if (Failure == null && Result == null) Failure = "窗口在自测完成前关闭。";
                    if (Pair != null && Passed(Result) && !Pair.Complete) Failure = "双实例交接未完成。";
                    if (standardTest && (!guardRejected || !guardClean)) Failure = Failure ?? "未验证重复启动拦截。";
                    if (RecoveryTest && (!Restarted || !recoveryJobReaped)) Failure = Failure ?? "未完成异常退出恢复检查。";
                    bool passed = RoundPassed() && removed && (!restartRequested || Restarted);
                    var cleanup = CleanupStatus();
                    WriteReport(new {
                        ok = passed, stage = Stage, error = Failure, runtime = Runtime, process = Architecture,
                        architecture = Architecture, shellPid = Process.GetCurrentProcess().Id,
                        nodePid = Service.Pid, nodeArchitecture = Service.Architecture, nodeVersion = Service.Version,
                        browserPid = BrowserPid, cleanup, inPrivate = InPrivate,
                        cssWidth = CssWidth, cssHeight = CssHeight, zoomFactor = ZoomFactor,
                        pairRole = role, pairComplete = Pair?.Complete,
                        peerDone = Pair?.PeerDone, offerDone = Pair?.OfferDone, receiptDone = Pair?.ReceiptDone,
                        isolated = Isolated, loaded = Loaded, blocked = Blocked, elapsedMs = elapsed.ElapsedMilliseconds,
                        screenshots = Screenshots, result = Result, check = Result, firstCheck,
                        guardTest = standardTest, guardRejected, guardClean, guardPid = guardProbe?.Pid,
                        guardExitCode = guardProbe?.ExitCode, guardJobEmpty = guardProbe?.JobEmpty,
                        recoveryTest = RecoveryTest, recoveryJobReaped, recoveryPassed = RecoveryTest && passed,
                        restartRequested, restarted = Restarted, restartPassed = Restarted && passed,
                        firstNodePid, firstBrowserPid, firstCleanup,
                        newNodePid = Restarted && Service.Pid > 0 && Service.Pid != firstNodePid,
                        newBrowserPid = Restarted && BrowserPid > 0 && BrowserPid != firstBrowserPid
                    });
                    report.Dispose();
                    return passed ? 0 : 1;
                }
                catch (Exception) { return 2; }
            }
#endif
        }

        internal static string Folder(string parent, string name)
        {
            var folder = Directory.CreateDirectory(Path.Combine(parent, name));
            if ((folder.Attributes & FileAttributes.ReparsePoint) != 0) throw new IOException();
            return folder.FullName;
        }

#if !PAYMENTGO_UAT
        private static void RunOwner()
        {
            string key;
            using (var sha = SHA256.Create())
                key = @"Local\PaymentGo-" + BitConverter.ToString(sha.ComputeHash(Encoding.Unicode.GetBytes(Root.ToUpperInvariant())));
            using (Reopen = new EventWaitHandle(false, EventResetMode.AutoReset, key + "-activate"))
            using (var owner = new Mutex(false, key))
            {
                bool acquired;
                try { acquired = owner.WaitOne(0); }
                catch (AbandonedMutexException) { acquired = true; }
                if (!acquired) { Reopen.Set(); return; }
                try
                {
                    // The exclusive file guards the same root across Windows sessions.
                    using (new FileStream(Path.Combine(Root, ".owner"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None))
                    {
                        ProfilePath = Folder(Root, "WebView2");
                        RunRound();
                        if (Checking && Pair == null && ownsTestRoot && Passed(Result) && WantsRestart(Result))
                            RestartTest();
                    }
                }
                finally { owner.ReleaseMutex(); }
            }
        }

        private static bool RoundPassed()
        {
            return Failure == null && Loaded && InPrivate && Isolated && Passed(Result)
                && Service.StopSent && Service.StopObserved && Service.Exited && Service.ExitCode == 0 && Service.JobEmpty && !Service.Forced
                && browserExited;
        }

        internal static void VerifyInstanceGuard()
        {
            if (!standardTest || Restarted) return;
            Stage = "验证同一临时目录的重复启动拦截";
            if (!Checking || !ownsTestRoot || RecoveryTest || Pair != null || guardProbe != null ||
                !Service.Ready.IsCompleted || Service.HasExited) throw new InvalidOperationException();
            guardProbe = new RuntimeJob();
            try
            {
                guardProbe.Start();
                if (!guardProbe.Ready.Wait(10000)) throw new TimeoutException();
                var line = guardProbe.Ready.Result;
                if (String.IsNullOrEmpty(line)) throw new InvalidDataException();
                var answer = new JavaScriptSerializer().DeserializeObject(line) as Dictionary<string, object>;
                object type, code;
                guardRejected = answer != null && answer.Count == 2 && answer.TryGetValue("type", out type) &&
                    "error".Equals(type) && answer.TryGetValue("code", out code) && "ALREADY_RUNNING".Equals(code);
            }
            finally
            {
                guardProbe.Dispose();
                guardClean = guardProbe.Exited && guardProbe.ExitCode == 1 && guardProbe.JobEmpty && !guardProbe.Forced;
            }
            if (!guardRejected || !guardClean || Service.HasExited) throw new InvalidOperationException();
        }

        internal static bool CanInterrupt(RuntimeJob candidate)
        {
            return Checking && ownsTestRoot && RecoveryTest && !standardTest && Pair == null && !Restarted &&
                ReferenceEquals(candidate, Service) && Failure == null && Loaded && InPrivate && Isolated &&
                Passed(Result) && WantsRestart(Result);
        }

        private static object CleanupStatus()
        {
            return new {
                stopSent = Service.StopSent, stopObserved = Service.StopObserved,
                nodeWaitMs, browserWaitMs, nodeExited = Service.Exited, nodeExitCode = Service.ExitCode,
                forced = Service.Forced, interrupted = Service.Interrupted, jobEmpty = Service.JobEmpty, browserExited = browserExited,
                rootRemoved = removed
            };
        }

        private static bool WantsRestart(Dictionary<string, object> data)
        {
            object value;
            return data != null && data.TryGetValue("restart", out value) && true.Equals(value);
        }

#endif
        // One shutdown task per owned round. Normal closing awaits it while the STA is pumping.
        // Startup failures and system shutdowns also join it before releasing the root lock.
        internal static Task DrainAsync()
        {
            return shutdown ?? (shutdown = Task.Run((Action)StopOwnedProcesses));
        }

#if !PAYMENTGO_UAT
        private static void RunRound()
        {
            shutdown = null;
            nodeWaitMs = browserWaitMs = 0;
            try { RunWindow(); }
            finally { DrainAsync().GetAwaiter().GetResult(); }
        }

        // The mutex and exclusive owner file remain held. Only the test's workspace and
        // service data survive into the next session; the browser gets a fresh profile.
        private static void RestartTest()
        {
            restartRequested = true;
            firstCheck = Result;
            firstNodePid = Service.Pid;
            firstBrowserPid = BrowserPid;
            firstCleanup = CleanupStatus();
            recoveryJobReaped = CanInterrupt(Service) && Service.Interrupted && Service.Forced && !Service.StopSent &&
                Service.Exited && Service.ExitCode == RuntimeJob.RecoveryExitCode && Service.JobEmpty;
            if (RecoveryTest ? !recoveryJobReaped || !browserExited : !RoundPassed())
            {
                Failure = Failure ?? "首轮进程退出状态未通过检查，已取消重启。";
                return;
            }
            Stage = "重新打开同一临时工作台";
            if ((File.GetAttributes(Root) & FileAttributes.ReparsePoint) != 0) throw new IOException();
            ProfilePath = Folder(Root, "WebView2-Restart");
            Service = new RuntimeJob();
            Browser = null;
            BrowserPid = 0;
            Runtime = null;
            Result = null;
            browserExited = Loaded = InPrivate = Isolated = false;
            Restarted = true;
            RunRound();
            if (WantsRestart(Result)) Failure = Failure ?? "自测仅支持一次重启。";
        }

        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        private static void RunWindow()
        {
            if (!Restarted)
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
            }
            using (var window = new MainWindow()) Application.Run(window);
        }

#endif
        private static void StopOwnedProcesses()
        {
#if !PAYMENTGO_UAT
            var elapsed = Stopwatch.StartNew();
#endif
            try
            {
                Service.Dispose();
                if (!Checking && Service.Pid != 0 && (!Service.Exited || !Service.JobEmpty || Service.Forced || Service.ExitCode != 0))
                    Failure = Failure ?? "本地服务未正常退出。重新打开后请检查最后一项任务的状态。";
            }
            catch (Exception error) { RecordFailure(error); }
#if !PAYMENTGO_UAT
            nodeWaitMs = elapsed.ElapsedMilliseconds;
            elapsed.Restart();
#endif
            if (Browser == null) return;
            using (Browser) browserExited = Browser.WaitForExit(6000);
#if !PAYMENTGO_UAT
            browserWaitMs = elapsed.ElapsedMilliseconds;
#endif
            if (!Checking && !browserExited) Failure = Failure ?? "浏览器退出尚未确认，请先检查正在运行的窗口。";
        }

#if !PAYMENTGO_UAT
        private static void Cleanup()
        {
            if (!Checking || !ownsTestRoot || (Browser != null && !browserExited) || (Service.Pid != 0 && !Service.JobEmpty)
                || (guardProbe != null && guardProbe.Pid != 0 && !guardProbe.JobEmpty)) return;
            for (int attempt = 0; attempt < 8; attempt++)
            {
                try
                {
                    if ((File.GetAttributes(Root) & FileAttributes.ReparsePoint) != 0) return;
                    string absolute = Path.GetFullPath(Root);
                    string extended = absolute.StartsWith(@"\\", StringComparison.Ordinal)
                        ? @"\\?\UNC\" + absolute.Substring(2) : @"\\?\" + absolute;
                    Directory.Delete(extended, true);
                    removed = !Directory.Exists(Root);
                    return;
                }
                catch (IOException) { /* WebView2 may still be releasing files. */ }
                catch (UnauthorizedAccessException) { /* Retry only inside the temporary test root. */ }
                Thread.Sleep(150);
            }
        }

        private static bool Passed(Dictionary<string, object> data)
        {
            object value;
            return data != null && data.TryGetValue("ok", out value) && true.Equals(value);
        }

#endif
        internal static void RecordFailure(Exception exception)
        {
            var error = exception.GetBaseException();
            var native = error as Win32Exception;
            string code = native == null ? "0x" + error.HResult.ToString("X8") : native.NativeErrorCode.ToString();
            // Raw exceptions may contain a token URL, paths or child output.
            Failure = Failure ?? Stage + "失败（" + error.GetType().Name + " " + code + "）。";
        }

#if !PAYMENTGO_UAT
        private static void WriteReport(object value)
        {
            lock (reportLock)
            {
                var bytes = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(value));
                report.Position = 0;
                report.Write(bytes, 0, bytes.Length);
                report.SetLength(bytes.Length);
                report.Flush(true);
            }
        }

        private static void TimedOut(object state)
        {
            // Even a blocked STA must terminate. Windows closes this host's non-inherited job handle.
            try
            {
                WriteReport(new { ok = false, stage = Stage, error = "自测超过 180 秒。", process = Architecture,
                    runtime = Runtime, nodePid = Service.Pid, browserPid = BrowserPid, cleanup = new { verified = false },
                    guardTest = standardTest, guardRejected, guardClean, recoveryTest = RecoveryTest, recoveryJobReaped,
                    restartRequested, restarted = Restarted, firstNodePid, firstBrowserPid, firstCleanup, firstCheck });
            }
            finally { Environment.Exit(124); }
        }

#endif
        [StructLayout(LayoutKind.Sequential)]
        private struct MachineInfo { public ushort Machine, Reserved; public uint Attributes; }
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetProcessInformation(IntPtr process, int kind, out MachineInfo info, uint bytes);

        private static string Machine()
        {
            MachineInfo info;
            using (var current = Process.GetCurrentProcess())
            {
                if (Environment.OSVersion.Version.Build >= 22000 &&
                    GetProcessInformation(current.Handle, 9, out info, (uint)Marshal.SizeOf(typeof(MachineInfo))))
                    return MachineName(info.Machine);
            }
            return FileMachine(Assembly.GetExecutingAssembly().Location);
        }

        internal static string FileMachine(string file)
        {
            using (var reader = new BinaryReader(File.OpenRead(file)))
            {
                if (reader.ReadUInt16() != 0x5a4d) throw new BadImageFormatException();
                reader.BaseStream.Position = 0x3c;
                reader.BaseStream.Position = reader.ReadUInt32();
                if (reader.ReadUInt32() != 0x4550) throw new BadImageFormatException();
                return MachineName(reader.ReadUInt16());
            }
        }

        private static string MachineName(ushort machine)
        {
            return machine == 0xaa64 ? "arm64" : machine == 0x8664 ? "x64" : "unknown";
        }
    }
}
