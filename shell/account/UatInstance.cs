using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32.SafeHandles;

namespace PaymentGo
{
    // R182 local activation protocol. Only ordinary launches participate in the election.
    internal sealed class UatInstance : IDisposable
    {
        private const string Activate = "ACTIVATE";
        private const int FrameLimit = 192;
        private static readonly Regex Callback = new Regex(
            @"\Apaymentgo-uat:/auth/callback\?state=[A-Za-z0-9_-]{43}&nonce=[A-Za-z0-9_-]{43}\z",
            RegexOptions.CultureInvariant);

        [DllImport("kernel32.dll", ExactSpelling = true)]
        private static extern bool GetNamedPipeClientSessionId(SafePipeHandle pipe, out uint id);
        [DllImport("kernel32.dll", ExactSpelling = true)]
        private static extern bool GetNamedPipeServerSessionId(SafePipeHandle pipe, out uint id);

        private readonly SecurityIdentifier user;
        private readonly uint session;
        private readonly Mutex lease;
        private readonly object pipeLock = new object();
        private readonly string pipeName;
        private readonly PipeSecurity pipeAcl;
        private NamedPipeServerStream inbox;
        private Task worker;
        private volatile bool stopped;

        internal UatInstance(string channel) : this(channel, false) { }

        internal UatInstance(string channel, bool forwardOnly)
        {
            if (channel == null || !Regex.IsMatch(channel, @"\A[A-Za-z0-9_.-]{1,80}\z"))
                throw new ArgumentException("Invalid activation channel.", "channel");
            using (var identity = WindowsIdentity.GetCurrent()) user = identity.User;
            using (var process = Process.GetCurrentProcess()) session = (uint)process.SessionId;
            pipeName = channel + "." + user.Value + "." + session;
            if (forwardOnly) return;

            var acl = new MutexSecurity();
            acl.SetAccessRuleProtection(true, false);
            acl.AddAccessRule(new MutexAccessRule(user, MutexRights.FullControl, AccessControlType.Allow));
            // Keep the named object alive without acquiring a thread-affine mutex.
            // Secondary handles must close immediately so a dead owner can be replaced.
            bool created;
            var mutex = new Mutex(false, @"Local\" + pipeName, out created, acl);
            if (!created)
            {
                mutex.Dispose();
                return;
            }
            try
            {
                pipeAcl = new PipeSecurity();
                pipeAcl.SetOwner(user);
                pipeAcl.SetAccessRuleProtection(true, false);
                pipeAcl.AddAccessRule(new PipeAccessRule(
                    new SecurityIdentifier(WellKnownSidType.NetworkSid, null),
                    PipeAccessRights.FullControl, AccessControlType.Deny));
                pipeAcl.AddAccessRule(new PipeAccessRule(user,
                    PipeAccessRights.ReadWrite | PipeAccessRights.Synchronize, AccessControlType.Allow));
                lease = mutex;
            }
            catch
            {
                mutex.Dispose();
                throw;
            }
        }

        internal bool IsOwner { get { return lease != null && !stopped; } }

        internal static bool IsCallback(string payload)
        {
            return payload != null && payload.Length <= FrameLimit && Callback.IsMatch(payload);
        }

        internal static bool IsAllowed(string payload)
        {
            return payload == "activate" || IsCallback(payload);
        }

        private NamedPipeServerStream OpenPipe()
        {
            return new NamedPipeServerStream(pipeName, PipeDirection.InOut, 1,
                PipeTransmissionMode.Message, PipeOptions.Asynchronous,
                512, 512, pipeAcl, HandleInheritability.None);
        }

        // The framework retries absent and busy pipes during Connect. Never retransmit
        // after writing, even if the original acknowledgement is lost.
        internal bool Forward(string payload, int timeoutMs)
        {
            if (stopped || IsOwner || !IsAllowed(payload) || timeoutMs <= 0) return false;
            var timer = Stopwatch.StartNew();
            try
            {
                using (var client = new NamedPipeClientStream(".", pipeName,
                    PipeAccessRights.ReadWrite | PipeAccessRights.Synchronize,
                    PipeOptions.Asynchronous, TokenImpersonationLevel.Identification, HandleInheritability.None))
                {
                    client.Connect(Math.Min(timeoutMs, 3500));
                    uint peer;
                    if (!GetNamedPipeServerSessionId(client.SafePipeHandle, out peer) || peer != session ||
                        !user.Equals(client.GetAccessControl().GetOwner(typeof(SecurityIdentifier))))
                        return false;

                    byte[] frame = Encoding.ASCII.GetBytes(payload == "activate" ? Activate : payload);
                    var ack = new byte[1];
                    // Post the read before the server can acknowledge and disconnect.
                    var pending = client.ReadAsync(ack, 0, 1);
                    ObserveFault(pending);
                    if (stopped || timer.ElapsedMilliseconds >= timeoutMs) return false;
                    var send = client.WriteAsync(frame, 0, frame.Length);
                    ObserveFault(send);
                    return send.Wait(Remaining(timer, timeoutMs, 1000)) &&
                        pending.Wait(Remaining(timer, timeoutMs, 3500)) &&
                        pending.Result == 1 && ack[0] == 1;
                }
            }
            catch (IOException) { return false; }
            catch (TimeoutException) { return false; }
            catch (UnauthorizedAccessException) { return false; }
            catch (SecurityException) { return false; }
            catch (InvalidOperationException) { return false; }
            catch (AggregateException) { return false; }
        }

        private static int Remaining(Stopwatch timer, int budget, int limit)
        {
            return (int)Math.Max(0, Math.Min(limit, budget - timer.ElapsedMilliseconds));
        }

        // Called once after the UI can queue work. No incoming frames are buffered before Listen.
        internal void Listen(Func<string, bool> receive)
        {
            if (receive == null) throw new ArgumentNullException("receive");
            lock (pipeLock)
            {
                if (!IsOwner || worker != null) throw new InvalidOperationException("Activation listener is not ready.");
                inbox = OpenPipe();
                worker = Task.Run(() => Pump(receive));
            }
        }

        private async Task Pump(Func<string, bool> receive)
        {
            bool retry = false;
            while (!stopped)
            {
                if (retry) await Task.Delay(100).ConfigureAwait(false);
                retry = true;
                bool connected = false;
                try
                {
                    lock (pipeLock)
                    {
                        if (stopped) return;
                        if (inbox == null) inbox = OpenPipe();
                    }
                    await inbox.WaitForConnectionAsync().ConfigureAwait(false);
                    connected = true;
                    uint peer;
                    if (!GetNamedPipeClientSessionId(inbox.SafePipeHandle, out peer) || peer != session)
                        continue;
                    var frame = new byte[FrameLimit];
                    var read = inbox.ReadAsync(frame, 0, frame.Length);
                    if (await Task.WhenAny(read, Task.Delay(1500)).ConfigureAwait(false) != read)
                    {
                        ObserveFault(read);
                        continue;
                    }
                    int count = await read.ConfigureAwait(false);
                    if (count == 0 || !inbox.IsMessageComplete || stopped) continue;
                    // ASCII fallback could turn a non-ASCII byte into the URI's question mark.
                    if (Array.Exists(frame, value => value > 127)) continue;
                    string raw = Encoding.ASCII.GetString(frame, 0, count);
                    if (raw != Activate && !IsCallback(raw)) continue;
                    // ACK means queued on the UI thread. The login owner validates state,
                    // expiration and consumption independently of this transport.
                    bool queued;
                    try { queued = receive(raw == Activate ? "activate" : raw); }
                    catch (Exception) { queued = false; }
                    await inbox.WriteAsync(new byte[] { queued ? (byte)1 : (byte)0 }, 0, 1).ConfigureAwait(false);
                    retry = false;
                }
                catch (IOException) { retry = true; }
                catch (UnauthorizedAccessException) { retry = true; }
                catch (SecurityException) { retry = true; }
                catch (InvalidOperationException) { if (stopped) return; }
                catch (OperationCanceledException) { if (stopped) return; }
                finally
                {
                    lock (pipeLock)
                    {
                        if (!stopped && inbox != null)
                        {
                            // Broken streams may report IsConnected=false but still need Disconnect.
                            try { if (connected) inbox.Disconnect(); }
                            catch (IOException) { retry = true; }
                            catch (InvalidOperationException) { retry = true; }
                            if (retry)
                            {
                                // Keep the election lease and recreate the pipe with its original ACL.
                                inbox.Dispose();
                                inbox = null;
                            }
                        }
                    }
                }
            }
        }

        private static void ObserveFault(Task pending)
        {
            pending.ContinueWith(t => { var ignored = t.Exception; },
                CancellationToken.None, TaskContinuationOptions.OnlyOnFaulted, TaskScheduler.Default);
        }

        public void Dispose()
        {
            lock (pipeLock)
            {
                if (stopped) return;
                stopped = true;
                try
                {
                    if (inbox != null) inbox.Dispose();
                    if (worker != null) ObserveFault(worker);
                }
                finally
                {
                    if (lease != null) lease.Dispose();
                }
            }
        }
    }
}
