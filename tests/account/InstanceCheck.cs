// Separate Windows executable. All channels and callback values are synthetic.
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Reflection;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace PaymentGo
{
    internal static class InstanceCheck
    {
        private const string TestChannel = "PaymentGo.SelfTest.Desktop.";
        private const int Launches = 10;
        private static readonly string[] Interrupts = { "disconnect", "idle", "half", "oversize", "extra", "nonascii" };
        private static readonly string Link = "paymentgo-uat:/auth/callback?state=" +
            new string('A', 43) + "&nonce=" + new string('B', 42) + "Q";
        private static readonly string Stale = Link.Replace("state=A", "state=C");
        private static readonly string Closed = Link.Replace("state=A", "state=D");
        private static int mainThread, activations, callbacks, refused, invalid;

        private static void Check(bool result, string label)
        {
            if (!result) throw new InvalidOperationException(label);
            Console.WriteLine("PASS " + label);
        }

        private static bool Receive(string payload)
        {
            if (Thread.CurrentThread.ManagedThreadId == mainThread) Interlocked.Increment(ref invalid);
            if (payload == "activate") Interlocked.Increment(ref activations);
            else if (payload == Link) Interlocked.Increment(ref callbacks);
            else if (payload == Stale || payload == Closed)
            {
                Interlocked.Increment(ref refused);
                if (payload == Closed) throw new InvalidOperationException("Queue closed.");
                return false;
            }
            else Interlocked.Increment(ref invalid);
            return true;
        }

        private static string EventName(string channel, string name)
        {
            return @"Local\" + channel + "." + name;
        }

        private static Process Start(string channel, string mode)
        {
            return Process.Start(new ProcessStartInfo(Assembly.GetExecutingAssembly().Location,
                channel + " " + mode) { UseShellExecute = false, CreateNoWindow = true });
        }

        private static void Stop(Process child)
        {
            if (child == null) return;
            using (child)
            {
                if (child.HasExited) return;
                child.Kill();
                if (!child.WaitForExit(5000)) throw new TimeoutException("Child shutdown.");
            }
        }

        private static void Send(string channel, string mode)
        {
            var child = Start(channel, mode);
            try { Check(child.WaitForExit(12000) && child.ExitCode == 0, mode); }
            finally { Stop(child); }
        }

        private static NamedPipeClientStream RawClient(string channel)
        {
            using (var identity = WindowsIdentity.GetCurrent())
            using (var process = Process.GetCurrentProcess())
                return new NamedPipeClientStream(".", channel + "." + identity.User.Value + "." + process.SessionId,
                    PipeAccessRights.ReadWrite | PipeAccessRights.Synchronize, PipeOptions.Asynchronous,
                    TokenImpersonationLevel.Identification, HandleInheritability.None);
        }

        private static bool PrivatePipe(NamedPipeClientStream pipe)
        {
            var acl = pipe.GetAccessControl();
            using (var identity = WindowsIdentity.GetCurrent())
            {
                if (!identity.User.Equals(acl.GetOwner(typeof(SecurityIdentifier)))) return false;
                bool localUser = false, denyNetwork = false;
                foreach (PipeAccessRule rule in acl.GetAccessRules(true, true, typeof(SecurityIdentifier)))
                {
                    var sid = (SecurityIdentifier)rule.IdentityReference;
                    if (rule.AccessControlType == AccessControlType.Allow)
                    {
                        if (!identity.User.Equals(sid)) return false;
                        localUser = true;
                    }
                    else if (sid.IsWellKnown(WellKnownSidType.NetworkSid)) denyNetwork = true;
                }
                return localUser && denyNetwork;
            }
        }

        private static int Interrupt(string channel, string mode)
        {
            using (var pipe = RawClient(channel))
            {
                pipe.Connect(3500);
                if (!PrivatePipe(pipe)) return 2;
                if (mode == "disconnect") return 0;
                var timer = Stopwatch.StartNew();
                var read = pipe.ReadAsync(new byte[1], 0, 1);
                if (mode != "idle")
                {
                    string message = mode == "half" ? Link.Substring(0, Link.Length / 2) :
                        mode == "oversize" ? Link.PadRight(300, 'x') :
                        mode == "nonascii" ? Link : Link + "&token=invalid";
                    byte[] bytes = Encoding.ASCII.GetBytes(message);
                    if (mode == "nonascii") bytes[Link.IndexOf('?')] = 255;
                    pipe.Write(bytes, 0, bytes.Length);
                }
                try
                {
                    if (!read.Wait(5000) || read.Result != 0) return 3;
                }
                catch (AggregateException error)
                {
                    if (!(error.GetBaseException() is IOException)) throw;
                }
                catch (IOException) { /* Server disconnected this unaccepted frame. */ }
                return mode != "idle" || timer.ElapsedMilliseconds >= 1000 ? 0 : 4;
            }
        }

        private static int Child(string channel, string mode)
        {
            Guid id;
            if (!channel.StartsWith(TestChannel, StringComparison.Ordinal) ||
                !Guid.TryParseExact(channel.Substring(TestChannel.Length), "N", out id)) return 2;
            if (Array.IndexOf(Interrupts, mode) >= 0) return Interrupt(channel, mode);

            if (mode == "owner")
            {
                using (var ready = EventWaitHandle.OpenExisting(EventName(channel, "owner")))
                using (var owner = new UatInstance(channel))
                {
                    if (!owner.IsOwner) return 2;
                    owner.Listen(Receive);
                    ready.Set();
                    Thread.Sleep(30000);
                    return 3;
                }
            }
            if (mode == "parallel")
            {
                using (var ready = Semaphore.OpenExisting(EventName(channel, "ready")))
                using (var start = EventWaitHandle.OpenExisting(EventName(channel, "start")))
                {
                    ready.Release();
                    if (!start.WaitOne(15000)) return 2;
                }
            }
            using (var peer = new UatInstance(channel, mode == "callback"))
                return !peer.IsOwner && peer.Forward(mode == "callback" ? Link : "activate", 4000) ? 0 : 1;
        }

        private static void ConcurrentLaunches(string channel)
        {
            var children = new Process[Launches];
            int before = activations;
            using (var ready = new Semaphore(0, Launches, EventName(channel, "ready")))
            using (var start = new EventWaitHandle(false, EventResetMode.ManualReset, EventName(channel, "start")))
            {
                try
                {
                    for (int i = 0; i < children.Length; i++) children[i] = Start(channel, "parallel");
                    for (int i = 0; i < children.Length; i++)
                        if (!ready.WaitOne(12000)) throw new TimeoutException("Launch barrier.");
                    start.Set();
                    foreach (var child in children)
                        if (!child.WaitForExit(12000) || child.ExitCode != 0)
                            throw new InvalidOperationException("Concurrent secondary.");
                    Check(activations == before + Launches, "ten simultaneous secondary launches delivered once each");
                }
                finally { foreach (var child in children) Stop(child); }
            }
        }

        private static void CrashAndRestart(string channel)
        {
            using (var ready = new EventWaitHandle(false, EventResetMode.ManualReset, EventName(channel, "owner")))
            {
                var child = Start(channel, "owner");
                try
                {
                    Check(ready.WaitOne(12000), "child owner ready");
                    using (var peer = new UatInstance(channel))
                    {
                        Check(!peer.IsOwner && peer.Forward("activate", 5000), "child owner reachable");
                        child.Kill();
                        Check(child.WaitForExit(5000), "child owner stopped without cleanup");
                        using (var replacement = new UatInstance(channel))
                        {
                            Check(replacement.IsOwner, "crashed owner replaced with previous secondary still alive");
                            replacement.Listen(Receive);
                            Send(channel, "activate");
                            Send(channel, "callback");
                        }
                    }
                }
                finally { Stop(child); }
            }
        }

        private static void Run()
        {
            mainThread = Thread.CurrentThread.ManagedThreadId;
            string channel = TestChannel + Guid.NewGuid().ToString("N");
            Check(UatInstance.IsAllowed("activate") && !UatInstance.IsCallback("activate") &&
                UatInstance.IsCallback(Link) && UatInstance.IsAllowed(Link), "strict activation and callback routes");
            var malformed = new[] {
                null, "", "ACTIVATE", "activate\n", Link + "#x", Link + "\n", Link + "&state=0",
                Link + "&token=invalid", Link + "=", Link.Substring(0, Link.Length - 1),
                Link.Replace("uat", "prod"), Link.Replace("nonce=", "nonce=%20"),
                Link.Replace("state=", "nonce="), Link.Replace("nonce=", "ticket="),
                Link.Replace("uat:/auth", "uat://login"), Link.Replace("state=A", "state=+"),
                "paymentgo-uat:/auth/callback?nonce=" + new string('A', 43) + "&state=" + new string('B', 43)
            };
            Check(!Array.Exists(malformed, UatInstance.IsAllowed), "malformed and extra fields rejected");

            using (var orphan = new UatInstance(channel, true))
            {
                Check(!orphan.IsOwner && !orphan.Forward(Link, 150), "orphan callback cannot elect itself");
                using (var owner = new UatInstance(channel))
                using (var peer = new UatInstance(channel))
                {
                    Check(owner.IsOwner && !peer.IsOwner && !owner.Forward("activate", 100),
                        "single election before listener startup");
                    Check(!peer.Forward("activate", 150), "pre-listener timeout leaves no queued frame");
                    using (var started = new ManualResetEventSlim(false))
                    {
                        var early = Task.Run(() => { started.Set(); return peer.Forward("activate", 5000); });
                        if (!started.Wait(5000)) throw new TimeoutException("Early client.");
                        Thread.Sleep(150);
                        owner.Listen(Receive);
                        Check(early.Wait(6000) && early.Result && activations == 1, "startup race");
                    }
                    ConcurrentLaunches(channel);
                    Check(!peer.Forward(Stale, 3500) && !peer.Forward(Closed, 3500) && refused == 2,
                        "receiver refusal and closed queue are never retried");
                    foreach (string mode in Interrupts)
                    {
                        int a = activations, c = callbacks;
                        Send(channel, mode);
                        Send(channel, "activate");
                        Send(channel, "callback");
                        Check(activations == a + 1 && callbacks == c + 1 && invalid == 0,
                            "off-thread delivery after " + mode);
                    }
                    using (var idle = RawClient(channel))
                    {
                        idle.Connect(3500);
                        Check(Task.Run(() => owner.Dispose()).Wait(3000) && !owner.IsOwner,
                            "bounded shutdown during pending I/O");
                    }
                }
            }
            using (var owner = new UatInstance(channel))
            {
                Check(owner.IsOwner, "clean restart");
                owner.Listen(Receive);
                Send(channel, "activate");
            }
            CrashAndRestart(channel);
            Check(activations == Launches + Interrupts.Length + 3 &&
                callbacks == Interrupts.Length + 1 && refused == 2 && invalid == 0,
                "exact delivery totals");
        }

        private static int Main(string[] args)
        {
            try
            {
                if (args.Length == 2) return Child(args[0], args[1]);
                if (args.Length != 0) return 2;
                Run();
                return 0;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine("Instance check failed: " + error.GetType().Name);
                if (error is InvalidOperationException) Console.Error.WriteLine(error.Message);
                return 1;
            }
        }
    }
}
