using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32.SafeHandles;

namespace PaymentGo
{
    // Only Node and its descendants belong to this job. Windows assigns the job at
    // process creation, before any launch code can execute or create another process.
    internal sealed class RuntimeJob : IDisposable
    {
        private IntPtr job;
        private IntPtr process;
        private string testRoot;
        private FileStream input;
        private Task output;
        private readonly object gate = new object();
        private Task sending = Task.CompletedTask;
        private int outstanding;
        private volatile bool stopping;
        private volatile bool stopObserved;
        internal bool StopObserved { get { return stopObserved; } }
        internal event Action<string> PortalRequested;
        private readonly TaskCompletionSource<string> greeting =
            new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        internal Task<string> Ready { get { return greeting.Task; } }
        internal string Architecture { get; private set; }
        internal string Version { get; private set; }
        internal int Pid { get; private set; }
        internal bool StopSent { get; private set; }
        internal bool Forced { get; private set; }
        internal const int RecoveryExitCode = 125;
        internal bool Interrupted { get; private set; }
        internal bool Exited { get; private set; }
        internal bool JobEmpty { get; private set; }
        internal int? ExitCode { get; private set; }
        internal bool HasExited { get { return process != IntPtr.Zero && WaitForSingleObject(process, 0) == 0; } }

        internal void Start()
        {
            if (job != IntPtr.Zero || Pid != 0) throw new InvalidOperationException();
            string root = Program.Root;
            bool checking = Program.Checking;
            if (checking) testRoot = root;
            string runtime = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "runtime");
            string node = Path.Combine(runtime, "node.exe");
            string script = Path.Combine(runtime, "launch.mjs");
            if (!File.Exists(node) || !File.Exists(script)) throw new FileNotFoundException();
            if (runtime.IndexOf(';') >= 0) throw new InvalidDataException();
            Architecture = Program.FileMachine(node);
            if (Architecture != Program.Architecture) throw new BadImageFormatException();
            if (checking) Version = FileVersionInfo.GetVersionInfo(node).ProductVersion;
            string workspace = Program.Folder(root, "workspace");
            string environment = BuildEnvironment(root, runtime, checking);
            job = CreateJobObject(IntPtr.Zero, null);
            Check(job != IntPtr.Zero);
            var limits = new JobLimits { Basic = new BasicLimits { Flags = 0x2000 } }; // KILL_ON_JOB_CLOSE
            Check(SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(typeof(JobLimits))));

            SafeFileHandle childIn = null, childOut = null, childError = null, parentIn = null, parentOut = null;
            try
            {
                Check(CreatePipe(out childIn, out parentIn, IntPtr.Zero, 0));
                Check(CreatePipe(out parentOut, out childOut, IntPtr.Zero, 0));
                childError = CreateFile("NUL", 0x40000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
                Check(!childError.IsInvalid);
                foreach (var handle in new[] { childIn, childOut, childError })
                    Check(SetHandleInformation(handle, 1, 1));
                var start = new StartupInfoEx
                {
                    Info = new StartupInfo
                    {
                        Size = Marshal.SizeOf(typeof(StartupInfoEx)),
                        Flags = 0x100, // STARTF_USESTDHANDLES
                        Input = childIn.DangerousGetHandle(),
                        Output = childOut.DangerousGetHandle(),
                        Error = childError.DangerousGetHandle()
                    }
                };
                Spawn(ref start, node, script, workspace, environment);
                input = new FileStream(parentIn, FileAccess.Write);
                parentIn = null;
                var stream = new FileStream(parentOut, FileAccess.Read);
                parentOut = null;
                output = Task.Run(() => ReadOutput(stream));
            }
            finally
            {
                if (childIn != null) childIn.Dispose();
                if (childOut != null) childOut.Dispose();
                if (childError != null) childError.Dispose();
                if (parentIn != null) parentIn.Dispose();
                if (parentOut != null) parentOut.Dispose();
            }
        }

        private static string BuildEnvironment(string root, string runtime, bool checking)
        {
            var system = Environment.SystemDirectory;
            var windows = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            var home = Program.Folder(root, "home");
            var appData = Program.Folder(home, "AppData");
            var temp = Program.Folder(root, "tmp");
            string drive = Path.GetPathRoot(home).TrimEnd('\\');
            var values = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { "SystemRoot", windows }, { "WINDIR", windows }, { "ComSpec", Path.Combine(system, "cmd.exe") },
                { "SystemDrive", Path.GetPathRoot(windows).TrimEnd('\\') }, { "OS", "Windows_NT" },
                { "PATH", runtime + ";" + system + ";" + windows }, { "PATHEXT", ".COM;.EXE;.BAT;.CMD" },
                { "PROCESSOR_ARCHITECTURE", Program.Architecture == "arm64" ? "ARM64" : "AMD64" },
                { "HOME", home }, { "USERPROFILE", home }, { "HOMEDRIVE", drive },
                { "HOMEPATH", home.Substring(drive.Length) }, { "USERNAME", "PaymentGo" },
                { "APPDATA", Program.Folder(appData, "Roaming") }, { "LOCALAPPDATA", Program.Folder(appData, "Local") },
                { "TEMP", temp }, { "TMP", temp }, { "TMPDIR", temp },
                { "DSH_HOME", Program.Folder(root, "dsh") }, { "PG_REVIEW_ROOT", root },
                { "PG_REVIEW_SELF_TEST", checking ? "1" : "0" }
            };
            var block = new StringBuilder();
            foreach (var item in values) block.Append(item.Key).Append('=').Append(item.Value).Append('\0');
            // Marshal.StringToHGlobalUni adds the second terminating NUL.
            return block.ToString();
        }

        private void Spawn(ref StartupInfoEx startup, string node, string script, string workspace, string environment)
        {
            IntPtr bytes = IntPtr.Zero, values = IntPtr.Zero, block = IntPtr.Zero;
            bool initialized = false;
            InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref bytes);
            Check(bytes != IntPtr.Zero);
            startup.Attributes = Marshal.AllocHGlobal(bytes);
            try
            {
                Check(InitializeProcThreadAttributeList(startup.Attributes, 2, 0, ref bytes));
                initialized = true;
                values = Marshal.AllocHGlobal(4 * IntPtr.Size);
                Marshal.Copy(new[] { startup.Info.Input, startup.Info.Output, startup.Info.Error, job }, 0, values, 4);
                // HANDLE_LIST permits only these three inherited handles. JOB_LIST never gives Node our job handle.
                Check(UpdateProcThreadAttribute(startup.Attributes, 0, new IntPtr(0x20002), values,
                    new IntPtr(3 * IntPtr.Size), IntPtr.Zero, IntPtr.Zero));
                Check(UpdateProcThreadAttribute(startup.Attributes, 0, new IntPtr(0x2000D), IntPtr.Add(values, 3 * IntPtr.Size),
                    new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero));
                block = Marshal.StringToHGlobalUni(environment);
                var command = new StringBuilder("\"" + node + "\" \"" + script + "\"");
                ProcessInfo info;
                const uint flags = 0x08000000 | 0x00080000 | 0x00000400; // NO_WINDOW, EXTENDED_STARTUPINFO, UNICODE_ENVIRONMENT
                Check(CreateProcess(node, command, IntPtr.Zero, IntPtr.Zero, true, flags, block, workspace, ref startup, out info));
                process = info.Process;
                Pid = info.ProcessId;
                CloseHandle(info.Thread);
            }
            finally
            {
                if (initialized) DeleteProcThreadAttributeList(startup.Attributes);
                Marshal.FreeHGlobal(startup.Attributes);
                if (values != IntPtr.Zero) Marshal.FreeHGlobal(values);
                if (block != IntPtr.Zero) Marshal.FreeHGlobal(block);
            }
        }

        // The first frame is the private greeting. Following lines can request
        // metadata only. Drop a whole oversized frame including its tail.
        private void ReadOutput(Stream pipe)
        {
            using (pipe)
            using (var line = new MemoryStream())
            {
                try
                {
                    bool discard = false;
                    var data = new byte[4096];
                    int count;
                    while ((count = pipe.Read(data, 0, data.Length)) > 0)
                    {
                        for (int i = 0; i < count; i++)
                        {
                            if (data[i] != 10)
                            {
                                if (line.Length >= 4096) discard = true;
                                if (!discard) line.WriteByte(data[i]);
                                continue;
                            }
                            string frame = discard ? null : Encoding.UTF8.GetString(line.ToArray()).TrimEnd('\r');
                            line.SetLength(0);
                            discard = false;
                            if (greeting.TrySetResult(frame)) continue;
                            if (stopping && frame == "{\"type\":\"stopping\"}") { stopObserved = true; continue; }
                            if (frame != null && frame.StartsWith("{\"type\":\"portal-read\",", StringComparison.Ordinal))
                                PortalRequested?.Invoke(frame);
                        }
                    }
                }
                catch (IOException) { /* The other pipe end closed during startup or shutdown. */ }
                finally { greeting.TrySetResult(null); }
            }
        }

        // FIFO writes use a worker, never the WinForms thread. Closing seals
        // the queue and terminates only this job if the reader stopped draining.
        internal void ReplyPortal(string json)
        {
            if (String.IsNullOrEmpty(json) || json.Length > 2048 || json.IndexOfAny(new[] { '\r', '\n' }) >= 0) return;
            SendFrame(json, false);
        }

        private Task SendFrame(string line, bool last)
        {
            lock (gate)
            {
                if (stopping || input == null || (!last && outstanding >= 16)) return sending;
                if (last) stopping = true;
                outstanding++;
                sending = sending.ContinueWith(previous =>
                {
                    try
                    {
                        if (!Interrupted)
                        {
                            byte[] bytes = Encoding.UTF8.GetBytes(line + "\n");
                            input.Write(bytes, 0, bytes.Length);
                            input.Flush();
                            if (last) StopSent = true;
                        }
                    }
                    catch (IOException) { /* A failed pipe is terminal. The request expires at the reader. */ }
                    finally
                    {
                        lock (gate) outstanding--;
                        if (last)
                        {
                            try { input.Dispose(); }
                            catch (IOException) { /* The child already exited. */ }
                        }
                    }
                }, TaskScheduler.Default);
                return sending;
            }
        }

        // Seal the command stream while WinForms can still dispatch the browser's final callbacks.
        internal void RequestStop()
        {
            if (input != null && !Interrupted && process != IntPtr.Zero) SendFrame("stop", true);
        }

        private bool Empty()
        {
            JobAccounting info;
            return QueryInformationJobObject(job, 1, out info, Marshal.SizeOf(typeof(JobAccounting)), IntPtr.Zero)
                && info.ActiveProcesses == 0;
        }

#if !PAYMENTGO_UAT
        // The only target is this launch's anonymous job. No PID lookup or
        // process-name matching is involved in the recovery exercise.
        internal void InterruptForRecovery()
        {
            if (!Program.CanInterrupt(this) || testRoot == null || testRoot != Program.Root ||
                job == IntPtr.Zero || process == IntPtr.Zero || HasExited || StopSent || Forced)
                throw new InvalidOperationException();
            Check(TerminateJobObject(job, RecoveryExitCode));
            Interrupted = Forced = true;
        }

#endif
        public void Dispose()
        {
            if (job == IntPtr.Zero) return;
            try
            {
                if (process == IntPtr.Zero) return;
                if (input != null) SendFrame("stop", true).Wait(1200);
                WaitForSingleObject(process, 10000);
                if (!Empty())
                {
                    var grace = Stopwatch.StartNew();
                    while (!Empty() && grace.ElapsedMilliseconds < 1000) Thread.Sleep(50);
                    if (!Empty())
                    {
                        Forced = true;
                        Check(TerminateJobObject(job, 1));
                        WaitForSingleObject(process, 2500);
                    }
                }
                int code;
                Exited = HasExited;
                if (Exited && GetExitCodeProcess(process, out code)) ExitCode = code;
                if (output != null) output.Wait(1500);
                JobEmpty = Empty();
            }
            finally
            {
                if (process != IntPtr.Zero) CloseHandle(process);
                CloseHandle(job);
                process = job = IntPtr.Zero;
            }
        }

        private static void Check(bool ok)
        {
            if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error());
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct StartupInfo
        {
            public int Size;
            public IntPtr Reserved, Desktop, Title;
            public int X, Y, Width, Height, XChars, YChars, Fill, Flags;
            public short Show, ReservedLength;
            public IntPtr ReservedBytes, Input, Output, Error;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct StartupInfoEx { public StartupInfo Info; public IntPtr Attributes; }
        [StructLayout(LayoutKind.Sequential)]
        private struct ProcessInfo { public IntPtr Process, Thread; public int ProcessId, ThreadId; }
        [StructLayout(LayoutKind.Sequential)]
        private struct BasicLimits
        {
            public long ProcessTime, JobTime;
            public uint Flags;
            public UIntPtr MinimumWorkingSet, MaximumWorkingSet;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass, SchedulingClass;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct JobLimits
        {
            public BasicLimits Basic;
            public ulong ReadOps, WriteOps, OtherOps, BytesRead, BytesWritten, OtherBytes;
            public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct JobAccounting
        {
            public long UserTime, KernelTime, PeriodUserTime, PeriodKernelTime;
            public uint PageFaults, TotalProcesses, ActiveProcesses, TerminatedProcesses;
        }

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr security, string name);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool SetInformationJobObject(IntPtr handle, int kind, ref JobLimits limits, int size);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool QueryInformationJobObject(IntPtr handle, int kind, out JobAccounting info, int size, IntPtr length);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool TerminateJobObject(IntPtr handle, uint code);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CreatePipe(out SafeFileHandle read, out SafeFileHandle write, IntPtr security, uint size);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool SetHandleInformation(SafeFileHandle handle, uint mask, uint flags);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr security, uint mode, uint flags, IntPtr template);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr bytes);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool UpdateProcThreadAttribute(IntPtr list, int flags, IntPtr attribute, IntPtr value, IntPtr bytes, IntPtr previous, IntPtr size);
        [DllImport("kernel32.dll")]
        private static extern void DeleteProcThreadAttributeList(IntPtr list);
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern bool CreateProcess(string application, StringBuilder command, IntPtr processSecurity, IntPtr threadSecurity,
            bool inheritHandles, uint flags, IntPtr environment, string cwd, ref StartupInfoEx startup, out ProcessInfo info);
        [DllImport("kernel32.dll")]
        private static extern bool CloseHandle(IntPtr handle);
        [DllImport("kernel32.dll")]
        private static extern uint WaitForSingleObject(IntPtr handle, int timeout);
        [DllImport("kernel32.dll")]
        private static extern bool GetExitCodeProcess(IntPtr handle, out int exitCode);
    }
}
