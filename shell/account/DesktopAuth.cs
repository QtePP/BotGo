// One instance per main window. Invoke on its UI thread, including forwarded callbacks.
using System;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace PaymentGo.DesktopMvp
{
    internal sealed class Grant
    {
        public string accessToken { get; set; }
        public int expiresIn { get; set; } // remaining seconds, bounded by server policy
        public Grant() { }
    }

    internal sealed class Person
    {
        public string id { get; set; }
        public string displayName { get; set; }
        public Person() { }
    }

    internal interface IDesktopApi
    {
        void OpenLogin(string instanceId, string state, string challenge);
        Task<Grant> RedeemAsync(string instanceId, string state, string nonce, string verifier);
        Task<Person> MeAsync(string token);
        Task RevokeAsync(string token);
    }

    internal sealed class DesktopAuth
    {
        private const int MaxGrantSeconds = 900;

        private sealed class Attempt
        {
            internal string State, Verifier, Token;
            internal long Until;

            // Logout can take ownership while the initial /me call is still pending.
            internal string TakeToken()
            {
                var token = Token;
                Token = null;
                return token;
            }
        }

        // A new login always creates a different session, even for the same person.
        private sealed class Session
        {
            internal readonly string Token, Id;
            internal readonly long Until;
            internal string Name;
            internal bool Refreshing;

            internal Session(string token, Person me, long until)
            {
                Token = token;
                Id = me.id;
                Name = me.displayName;
                Until = until;
            }
        }

        // Match the original string, never a URI after canonicalisation or percent decoding.
        private static readonly Regex Callback = new Regex(
            @"\Apaymentgo-uat:/auth/callback\?state=([A-Za-z0-9_-]{43})&nonce=([A-Za-z0-9_-]{43})\z",
            RegexOptions.CultureInvariant);
        private readonly IDesktopApi api;
        private readonly Func<long> now;
        private readonly string instanceId = RandomValue();
        private Attempt attempt;
        private long revision;
        private string phase = "signedOut", reason;
        private Session session;
        // UI-thread only. A window must keep pumping messages while shutdown awaits late grants.
        private int pending, revocations;
        private bool closing, cleanupUnconfirmed;
        private TaskCompletionSource<bool> drained, revocationsDone;
        private Task<bool> closeResult;

        // Trusted host subscribers receive only the six public snapshot fields.
        internal event Action<string> Changed;

        internal string Phase { get { Tick(); return phase; } }
        internal string AccountId { get { return Phase == "signedIn" ? session.Id : null; } }

        internal DesktopAuth(IDesktopApi gateway, Func<long> elapsedMs = null)
        {
            if (gateway == null) throw new ArgumentNullException("gateway");
            api = gateway;
            var clock = Stopwatch.StartNew();
            now = elapsedMs ?? (() => clock.ElapsedMilliseconds);
        }

        private static string B64(byte[] data)
        {
            return Convert.ToBase64String(data).TrimEnd('=').Replace('+','-').Replace('/','_');
        }

        private static string RandomValue()
        {
            var bytes = new byte[32];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            return B64(bytes);
        }

        internal static string S256(string verifier)
        {
            using (var hash = SHA256.Create()) return B64(hash.ComputeHash(Encoding.ASCII.GetBytes(verifier)));
        }

        internal static bool ValidCallback(string raw)
        {
            return raw != null && raw.Length < 200 && Callback.IsMatch(raw);
        }

        internal string Snapshot()
        {
            Tick();
            return SerializeSnapshot();
        }

        private string SerializeSnapshot()
        {
            return new JavaScriptSerializer().Serialize(new {
                type = "paymentgo.auth.snapshot", revision, phase,
                accountId = session == null ? null : session.Id,
                displayName = session == null ? null : session.Name, reason
            });
        }

        private static bool ValidPerson(Person me, string token)
        {
            return me != null && !String.IsNullOrWhiteSpace(me.id) && !String.IsNullOrWhiteSpace(me.displayName)
                && me.id.Length <= 256 && me.displayName.Length <= 256
                && !me.id.Contains(token) && !me.displayName.Contains(token);
        }

        private void Set(string next, string why)
        {
            phase = next;
            reason = why;
            revision++;
            var listener = Changed;
            if (listener != null) listener(SerializeSnapshot());
        }

        private void Clear(string next, string why)
        {
            attempt = null;
            session = null;
            Set(next, why);
        }

        internal void Tick()
        {
            long t = now();
            if (attempt != null && t >= attempt.Until)
            {
                _ = ClearAndRevokeAsync(attempt.TakeToken(), "failed", "login_expired");
            }
            else if (session != null && t >= session.Until) Clear("signedOut", "session_expired");
        }

        internal void Login()
        {
            Tick();
            if (closing || attempt != null || session != null) return;
            var current = new Attempt {State = RandomValue(), Verifier = RandomValue(), Until = now() + 300000};
            attempt = current;
            Set("waiting", null);
            if (current != attempt) return;
            try { api.OpenLogin(instanceId, current.State, S256(current.Verifier)); }
            catch (Exception) { if (current == attempt) Clear("failed", "start_failed"); }
        }

        // Await on the UI thread before enabling account switching. Settlement includes failed
        // revocations. The snapshot and CloseAsync carry the outcome. Pending /me calls are independent.
        internal Task AwaitRevocationsAsync()
        {
            return revocationsDone == null ? Task.CompletedTask : revocationsDone.Task;
        }

        // Register before Clear notifies the window. A stale grant has no transition to publish.
        private async Task ClearAndRevokeAsync(string token, string next, string why)
        {
            pending++;
            if (revocations++ == 0)
                revocationsDone = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            try
            {
                long clearedRevision = revision + 1;
                if (next != null) Clear(next, why);
                if (String.IsNullOrEmpty(token)) return;
                try { await api.RevokeAsync(token); }
                catch (Exception)
                {
                    cleanupUnconfirmed = true;
                    if (next == "signedOut" && why == null && revision == clearedRevision)
                        Set("signedOut", "revoke_unconfirmed");
                }
            }
            finally
            {
                if (--revocations == 0)
                {
                    var completed = revocationsDone;
                    revocationsDone = null;
                    completed.TrySetResult(true);
                }
                EndWork();
            }
        }

        // On the UI thread the transition to "exchanging" precedes any asynchronous work.
        // The server must also perform a conditional, single-use exchange.
        internal async Task<bool> AcceptAsync(string raw)
        {
            if (closing) return false;
            pending++;
            try { return await AcceptCoreAsync(raw); }
            finally { EndWork(); }
        }

        private async Task<bool> AcceptCoreAsync(string raw)
        {
            Tick();
            if (phase != "waiting" || !ValidCallback(raw)) return false;
            var m = Callback.Match(raw);
            var original = attempt;
            if (original == null || !String.Equals(original.State, m.Groups[1].Value, StringComparison.Ordinal))
                return false;
            Set("exchanging", null);
            if (original != attempt) return false;
            Grant grant = null;
            long started = now();
            try
            {
                grant = await api.RedeemAsync(instanceId, original.State, m.Groups[2].Value, original.Verifier);
                original.Token = grant == null ? null : grant.accessToken;
                if (original != attempt) throw new OperationCanceledException();
                Tick();
                if (original != attempt || String.IsNullOrWhiteSpace(original.Token) ||
                    grant.expiresIn <= 0 || grant.expiresIn > MaxGrantSeconds)
                    throw new InvalidOperationException();
                long until = started + 1000L * grant.expiresIn;
                if (now() >= until) throw new InvalidOperationException();
                var me = await api.MeAsync(original.Token);
                if (original != attempt) throw new OperationCanceledException();
                Tick();
                if (original != attempt || now() >= until || !ValidPerson(me, original.Token))
                    throw new InvalidOperationException();
                session = new Session(original.TakeToken(), me, until);
                attempt = null;
            }
            catch (Exception)
            {
                if (grant == null || String.IsNullOrEmpty(grant.accessToken)) cleanupUnconfirmed = true;
                await ClearAndRevokeAsync(original.TakeToken(), original == attempt ? "failed" : null, "login_unconfirmed");
                return false;
            }
            var signedIn = session;
            Set("signedIn", null);
            return session == signedIn;
        }

        // Revalidate the same subject and lifetime. Never let a late reply replace another login.
        internal async Task<bool> RefreshAsync()
        {
            Tick();
            var current = session;
            if (closing || current == null || current.Refreshing) return false;
            current.Refreshing = true;
            pending++;
            try
            {
                Person me;
                try { me = await api.MeAsync(current.Token); }
                catch (UnauthorizedAccessException)
                {
                    if (session == current) Clear("signedOut", "session_revoked");
                    return false;
                }
                catch (Exception)
                {
                    if (session == current) Tick();
                    if (session == current) Set("signedIn", "refresh_unconfirmed");
                    return false;
                }
                if (session != current) return false;
                Tick();
                if (session != current) return false;
                if (!ValidPerson(me, current.Token) || !String.Equals(current.Id, me.id, StringComparison.Ordinal))
                {
                    await ClearAndRevokeAsync(current.Token, "signedOut", "account_changed");
                    return false;
                }
                current.Name = me.displayName;
                Set("signedIn", null);
                return session == current;
            }
            finally
            {
                current.Refreshing = false;
                EndWork();
            }
        }

        // For native, fixed-scope business calls only. Never register with WebView2 as a host object.
        internal async Task<T> ForCurrentUserAsync<T>(long expectedRevision, Func<string, Task<T>> trustedCall)
        {
            Tick();
            var current = session;
            if (current == null || expectedRevision != revision) throw new InvalidOperationException("signed_out");
            T result;
            try { result = await trustedCall(current.Token); }
            catch (UnauthorizedAccessException)
            {
                if (session == current) Clear("signedOut", "session_revoked");
                throw;
            }
            Tick();
            if (expectedRevision != revision) throw new OperationCanceledException("session_changed");
            return result;
        }

        internal async Task LogoutAsync()
        {
            if (closing) return;
            pending++;
            try { await LogoutCoreAsync(); }
            finally { EndWork(); }
        }

        private Task LogoutCoreAsync()
        {
            var old = session == null ? attempt?.TakeToken() : session.Token;
            return ClearAndRevokeAsync(old, "signedOut", null);
        }

        private void EndWork()
        {
            pending--;
            if (closing && pending == 0) drained.TrySetResult(!cleanupUnconfirmed);
        }

        // Start only on actual app exit, not on hide, minimize, reload or ordinary logout.
        // False means that the host must record cleanup as unconfirmed.
        internal Task<bool> CloseAsync(int timeoutMs)
        {
            if (timeoutMs < 1) throw new ArgumentOutOfRangeException("timeoutMs");
            if (closeResult != null) return closeResult;
            closing = true;
            drained = new TaskCompletionSource<bool>();
            closeResult = AwaitDrainAsync(timeoutMs);
            pending++;
            FinishLogoutAsync();
            return closeResult;
        }

        private async Task<bool> AwaitDrainAsync(int timeoutMs)
        {
            var result = drained.Task;
            var winner = await Task.WhenAny(result, Task.Delay(timeoutMs));
            return winner == result && result.Result;
        }

        private async void FinishLogoutAsync()
        {
            try { await LogoutCoreAsync(); }
            catch (Exception) { cleanupUnconfirmed = true; }
            finally { EndWork(); }
        }
    }
}
