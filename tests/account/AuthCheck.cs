// Offline, synthetic identities only. Never include in the app assembly.
using System;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using PaymentGo.DesktopMvp;

internal sealed class AuthCheck : IDesktopApi
{
    string state, instance, challenge, proof;
    string account = "test-a", name = "Demo A";
    int launches, exchanges, meCalls, revocations, oldRevocations, checkedCount, snapshots;
    bool publicSnapshots = true;
    long ms;
    bool denyMe, failRevoke, offline, failStart, failExchange;
    TaskCompletionSource<Grant> hold;
    TaskCompletionSource<Person> holdMe;
    TaskCompletionSource<bool> holdRevoke;
    const string Secret = "synthetic-app-secret";
    const string OldSecret = "synthetic-previous-grant";
    readonly string nonce = new string('N',43);

    public void OpenLogin(string id, string s, string c)
    {
        if (failStart) throw new InvalidOperationException(Secret);
        instance = id; state = s; challenge = c; launches++;
    }
    static Grant TestGrant() { return new Grant { accessToken = Secret, expiresIn = 60 }; }
    public Task<Grant> RedeemAsync(string id, string s, string n, string verifier)
    {
        if (instance != id || state != s || n != nonce || DesktopAuth.S256(verifier) != challenge)
            throw new InvalidOperationException();
        proof = verifier;
        exchanges++;
        if (failExchange) throw new InvalidOperationException(Secret);
        return hold == null ? Task.FromResult(TestGrant()) : hold.Task;
    }
    public Task<Person> MeAsync(string token)
    {
        meCalls++;
        if (denyMe || token != Secret) throw new UnauthorizedAccessException(Secret);
        if (offline) throw new TimeoutException(Secret);
        if (holdMe != null) return holdMe.Task;
        return Task.FromResult(new Person { id = account, displayName = name });
    }
    public Task RevokeAsync(string token)
    {
        if (failRevoke || (token != Secret && token != OldSecret)) throw new InvalidOperationException(Secret);
        revocations++;
        if (token == OldSecret) oldRevocations++;
        return holdRevoke == null ? Task.FromResult(true) : holdRevoke.Task;
    }

    string Link() { return "paymentgo-uat:/auth/callback?state=" + state + "&nonce=" + nonce; }
    void Check(bool ok, string label)
    {
        if (!ok) throw new InvalidOperationException(label);
        checkedCount++;
    }
    static Dictionary<string, object> Parse(string json)
    {
        return new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(json);
    }
    static string Phase(DesktopAuth flow) { return Parse(flow.Snapshot())["phase"].ToString(); }
    static long Revision(DesktopAuth flow) { return Convert.ToInt64(Parse(flow.Snapshot())["revision"]); }
    static string Reason(DesktopAuth flow) { return Parse(flow.Snapshot())["reason"] as string; }

    void CheckOrigins()
    {
        foreach (var raw in new[] { null, "relative", "http://uat.invalid", "https://localhost",
            "https://127.0.0.1", "https://[::1]", "https://user@uat.invalid", "https://uat.invalid:0",
            "https://uat.invalid/auth", "https://uat.invalid/auth/..", "https://uat.invalid/?extra",
            "https://uat.invalid/#extra" })
        {
            bool rejected = false;
            try
            {
                var origin = raw == null ? null : new Uri(raw, UriKind.RelativeOrAbsolute);
                using (new HttpsDesktopApi(origin)) { }
            }
            catch (ArgumentException) { rejected = true; }
            Check(rejected, "reject_untrusted_origin");
        }
        using (new HttpsDesktopApi(new Uri("https://uat.invalid:8443/"))) { }
    }

    DesktopAuth Flow()
    {
        var flow = new DesktopAuth(this, () => ms);
        long last = -1;
        flow.Changed += json => {
            var fields = Parse(json);
            var rev = Convert.ToInt64(fields["revision"]);
            snapshots++;
            publicSnapshots &= fields.Count == 6 && "paymentgo.auth.snapshot".Equals(fields["type"]) &&
                rev > last && flow.Phase.Equals(fields["phase"]) && fields.ContainsKey("reason") &&
                Object.Equals(flow.AccountId, fields["accountId"]) &&
                (flow.Phase == "signedIn" ? fields["displayName"] is string : fields["displayName"] == null);
            last = rev;
            foreach (var privateValue in new[] { Secret, OldSecret, nonce, state, challenge, instance, proof })
                publicSnapshots &= privateValue == null || !json.Contains(privateValue);
        };
        return flow;
    }

    async Task SignIn(DesktopAuth flow)
    {
        flow.Login();
        Check(flow.Phase == "waiting" && flow.AccountId == null, "no_identity_while_waiting");
        Check(await flow.AcceptAsync(Link()) && flow.AccountId == account && flow.Phase == "signedIn", "confirmed_identity");
    }

    async Task CheckFailures()
    {
        var flow = Flow();
        failStart = true;
        flow.Login();
        failStart = false;
        Check(flow.Phase == "failed" && Reason(flow) == "start_failed", "browser_launch_failure");
        flow.Login();
        failExchange = true;
        string used = Link();
        Check(!await flow.AcceptAsync(used) && flow.Phase == "failed" && Reason(flow) == "login_unconfirmed",
            "exchange_failure");
        failExchange = false;
        Check(!await flow.AcceptAsync(used), "no_auto_retry");
        int before = revocations;
        flow.Login();
        hold = new TaskCompletionSource<Grant>();
        var invalid = flow.AcceptAsync(Link());
        hold.SetResult(new Grant { accessToken = Secret, expiresIn = 0 });
        hold = null;
        Check(!await invalid && flow.AccountId == null && revocations == before + 1, "invalid_lifetime_revoked");
        flow.Login();
        name = "echo " + Secret;
        Check(!await flow.AcceptAsync(Link()) && flow.AccountId == null && revocations == before + 2,
            "credential_echo_rejected");
        name = "Demo A";
        await SignIn(flow);
        Check(!await flow.CloseAsync(1000), "unknown_exchange_does_not_claim_cleanup");
    }

    async Task CheckGrantLimit()
    {
        var flow = Flow();
        int before = meCalls, revoked = revocations;
        flow.Login();
        hold = new TaskCompletionSource<Grant>();
        var accepted = flow.AcceptAsync(Link());
        hold.SetResult(new Grant { accessToken = Secret, expiresIn = 900 });
        hold = null;
        Check(await accepted && meCalls == before + 1, "accept_900_second_session");
        ms += 899999;
        Check(flow.AccountId == account, "valid_immediately_before_deadline");
        ms++;
        Check(flow.AccountId == null && Reason(flow) == "session_expired", "expire_at_900_seconds");

        flow.Login();
        hold = new TaskCompletionSource<Grant>();
        var rejected = flow.AcceptAsync(Link());
        hold.SetResult(new Grant { accessToken = Secret, expiresIn = 901 });
        hold = null;
        Check(!await rejected && flow.AccountId == null && Reason(flow) == "login_unconfirmed" &&
            meCalls == before + 1 && revocations == revoked + 1, "reject_and_revoke_901_before_me");
        Check(await flow.CloseAsync(1000), "overlong_grant_revoked_once");
    }

    async Task Settle(Task wait, string label)
    {
        Check(wait != null && await Task.WhenAny(wait, Task.Delay(2000)) == wait, label);
        await wait;
    }

    async Task CheckRevocationWait()
    {
        var flow = Flow();
        Check(flow.AwaitRevocationsAsync().IsCompleted, "no_revocation_to_wait_for");
        await SignIn(flow);
        Task observed = null;
        bool registered = false;
        flow.Changed += json => {
            if (flow.Phase != "signedOut" || observed != null) return;
            observed = flow.AwaitRevocationsAsync();
            registered = !observed.IsCompleted;
        };
        var oldMe = holdMe = new TaskCompletionSource<Person>();
        var refresh = flow.RefreshAsync();
        holdMe = null;
        var slow = holdRevoke = new TaskCompletionSource<bool>();
        var logout = flow.LogoutAsync();
        holdRevoke = null;
        var afterLocalExit = flow.AwaitRevocationsAsync();
        Check(registered && !afterLocalExit.IsCompleted && !logout.IsCompleted && flow.AccountId == null,
            "revocation_visible_inside_signed_out_listener");
        slow.SetResult(true);
        await Settle(observed, "listener_resumes_after_revoke");
        await Settle(afterLocalExit, "workspace_release_resumes_after_revoke");
        await logout;
        Check(!refresh.IsCompleted && flow.AwaitRevocationsAsync().IsCompleted,
            "account_switch_does_not_wait_for_old_me");
        account = "test-b";
        await SignIn(flow);
        string fresh = flow.Snapshot();
        oldMe.SetException(new UnauthorizedAccessException(Secret));
        Check(!await refresh && flow.Snapshot() == fresh, "old_401_after_wait_cannot_clear_new_user");

        observed = null;
        registered = false;
        slow = holdRevoke = new TaskCompletionSource<bool>();
        logout = flow.LogoutAsync();
        holdRevoke = null;
        Check(registered && !observed.IsCompleted && !logout.IsCompleted, "new_batch_waits_independently");
        slow.SetException(new TimeoutException(Secret));
        await Settle(observed, "revoke_failure_releases_waiter");
        Check(flow.AccountId == null && Reason(flow) == "revoke_unconfirmed", "failure_published_before_waiter");
        await logout;
        account = "test-a";
        await SignIn(flow);
        Check(!await flow.CloseAsync(1000), "failed_revoke_remains_unconfirmed_after_switch");
    }

    async Task CheckOverlappingRevocations()
    {
        var flow = Flow();
        flow.Login();
        var exchange = hold = new TaskCompletionSource<Grant>();
        var late = flow.AcceptAsync(Link());
        hold = null;
        await flow.LogoutAsync();
        Check(flow.AwaitRevocationsAsync().IsCompleted, "no_wait_for_unreturned_grant");
        await SignIn(flow);
        var slow = holdRevoke = new TaskCompletionSource<bool>();
        var logout = flow.LogoutAsync();
        holdRevoke = null;
        var wait = flow.AwaitRevocationsAsync();
        int before = oldRevocations;
        string signedOut = flow.Snapshot();
        exchange.SetResult(new Grant { accessToken = OldSecret, expiresIn = 60 });
        Check(!await late && oldRevocations == before + 1 && flow.Snapshot() == signedOut,
            "late_grant_revokes_its_own_token");
        Check(!wait.IsCompleted && !flow.AwaitRevocationsAsync().IsCompleted,
            "late_revocation_does_not_release_slow_logout");
        slow.SetResult(true);
        await Settle(wait, "overlapping_revocations_settle");
        await logout;
        Check(await flow.CloseAsync(1000), "overlapping_revocations_confirmed");
    }

    async Task CheckRefresh()
    {
        var flow = Flow();
        int before = meCalls;
        Check(!await flow.RefreshAsync() && meCalls == before, "signed_out_refresh");
        await SignIn(flow);
        var start = ms;
        var rev = Revision(flow);
        ms += 20000;
        name = "Updated";
        Check(await flow.RefreshAsync() && Revision(flow) > rev &&
            "Updated".Equals(Parse(flow.Snapshot())["displayName"]), "refresh_same_subject");
        offline = true;
        Check(!await flow.RefreshAsync() && Reason(flow) == "refresh_unconfirmed" && flow.AccountId == account,
            "offline_retains_unexpired_session");
        offline = false;
        Check(await flow.RefreshAsync() && Reason(flow) == null, "refresh_recovers");
        ms = start + 60000;
        Check(flow.AccountId == null && flow.Phase == "signedOut" && Reason(flow) == "session_expired",
            "refresh_never_extends_expiry");
        await SignIn(flow);
        denyMe = true;
        Check(!await flow.RefreshAsync() && flow.AccountId == null && Reason(flow) == "session_revoked",
            "refresh_unauthorized_signs_out");
        denyMe = false;
        await SignIn(flow);
        before = revocations;
        account = "test-b";
        Check(!await flow.RefreshAsync() && flow.AccountId == null && Reason(flow) == "account_changed" &&
            revocations == before + 1, "refresh_cannot_switch_subject");
        account = "test-a";
        await SignIn(flow);
        holdMe = new TaskCompletionSource<Person>();
        var work = flow.RefreshAsync();
        ms += 60000;
        holdMe.SetResult(new Person { id = account, displayName = name });
        holdMe = null;
        Check(!await work && flow.AccountId == null && Reason(flow) == "session_expired",
            "refresh_reply_after_deadline");
        Check(await flow.CloseAsync(1000), "refresh_cleanup");
    }

    async Task CheckPendingIdentity()
    {
        var flow = Flow();
        flow.Login();
        int before = revocations;
        var reply = holdMe = new TaskCompletionSource<Person>();
        var login = flow.AcceptAsync(Link());
        holdMe = null;
        await flow.LogoutAsync();
        Check(flow.AccountId == null && revocations == before + 1, "cancel_revokes_before_me");
        await SignIn(flow);
        var snapshot = flow.Snapshot();
        reply.SetResult(new Person { id = "test-b", displayName = "Stale B" });
        Check(!await login && flow.Snapshot() == snapshot && revocations == before + 1,
            "canceled_login_cannot_replace_identity_or_revoke_twice");
        await flow.LogoutAsync();
        flow.Login();
        ms += 299000;
        before = revocations;
        holdMe = new TaskCompletionSource<Person>();
        holdRevoke = new TaskCompletionSource<bool>();
        login = flow.AcceptAsync(Link());
        ms += 1000;
        flow.Tick();
        Check(Reason(flow) == "login_expired" && revocations == before + 1, "expiration_revokes_before_me");
        holdMe.SetResult(new Person { id = account, displayName = name });
        holdMe = null;
        Check(!await login && revocations == before + 1, "expired_me_cannot_revoke_twice");
        var drain = flow.CloseAsync(2000);
        Check(!drain.IsCompleted, "drain_waits_for_expired_grant_revocation");
        holdRevoke.SetResult(true);
        holdRevoke = null;
        Check(await drain, "expired_grant_revoked");
    }

    async Task CheckLateReplies()
    {
        var flow = Flow();
        await SignIn(flow);
        foreach (var response in new[] { "success", "unauthorized", "offline" })
        {
            var delayed = holdMe = new TaskCompletionSource<Person>();
            int before = meCalls;
            var work = flow.RefreshAsync();
            Check(!await flow.RefreshAsync() && meCalls == before + 1, "single_refresh");
            holdMe = null;
            await flow.LogoutAsync();
            account = response == "success" ? "test-b" : "test-a";
            await SignIn(flow);
            string snapshot = flow.Snapshot();
            if (response == "success") delayed.SetResult(new Person { id = "test-a", displayName = "Stale" });
            else if (response == "unauthorized") delayed.SetException(new UnauthorizedAccessException(Secret));
            else delayed.SetException(new TimeoutException(Secret));
            Check(!await work && flow.Snapshot() == snapshot, "stale_refresh_ignored");
        }
        var stalled = holdRevoke = new TaskCompletionSource<bool>();
        var logout = flow.LogoutAsync();
        holdRevoke = null;
        Check(flow.AccountId == null && !logout.IsCompleted, "logout_clears_before_revoke");
        await SignIn(flow);
        stalled.SetException(new TimeoutException(Secret));
        await logout;
        Check(flow.AccountId == account && Reason(flow) == null, "old_revoke_failure_ignored");
        Check(!await flow.CloseAsync(1000), "old_revoke_failure_remembered");

        flow = Flow();
        await SignIn(flow);
        holdMe = new TaskCompletionSource<Person>();
        var refresh = flow.RefreshAsync();
        int revoked = revocations;
        var drain = flow.CloseAsync(1000);
        Check(!drain.IsCompleted && flow.AccountId == null && revocations == revoked + 1, "exit_during_refresh");
        holdMe.SetResult(new Person { id = account, displayName = name });
        holdMe = null;
        Check(!await refresh && await drain && flow.AccountId == null && !await flow.RefreshAsync(),
            "expired_owner_cannot_refresh");
    }

    async Task CheckBusinessCalls()
    {
        var flow = Flow();
        await SignIn(flow);
        var delayed = new TaskCompletionSource<string>();
        var response = flow.ForCurrentUserAsync(Revision(flow), token => delayed.Task);
        await flow.LogoutAsync();
        await SignIn(flow);
        delayed.SetResult("stale");
        bool canceled = false;
        try { await response; }
        catch (OperationCanceledException) { canceled = true; }
        Check(canceled && flow.AccountId == account, "late_native_data_rejected");

        foreach (bool sameSession in new[] { false, true })
        {
            delayed = new TaskCompletionSource<string>();
            response = flow.ForCurrentUserAsync(Revision(flow), token => delayed.Task);
            if (sameSession) Check(await flow.RefreshAsync(), "current_session_new_revision");
            else { await flow.LogoutAsync(); await SignIn(flow); }
            delayed.SetException(new UnauthorizedAccessException());
            bool denied = false;
            try { await response; }
            catch (UnauthorizedAccessException) { denied = true; }
            Check(denied && (sameSession ? flow.AccountId == null : flow.AccountId == account),
                "native_401_only_revokes_issuing_session");
        }
        Check(await flow.CloseAsync(1000), "business_cleanup");
    }
    async Task Run()
    {
        CheckOrigins();
        var auth = Flow();
        Check(Phase(auth) == "signedOut", "initial");
        auth.Login(); auth.Login();
        string first = Link();
        Check(launches == 1 && Phase(auth) == "waiting", "one_browser");
        foreach (var bad in new[] { first + "&nonce=other", first + "#end", first + "\n",
            first.Replace("paymentgo-uat:", "paymentgo:"), first.Replace("callback", "other"),
            first.Replace("state=", "state=%20"), first.Replace(state, new string('Y',43)),
            first.Replace("nonce=", "token=") })
            Check(!await auth.AcceptAsync(bad), "reject_malformed_or_unbound");
        Check(exchanges == 0 && meCalls == 0, "no_exchange");
        hold = new TaskCompletionSource<Grant>();
        var one = auth.AcceptAsync(first);
        Check(Phase(auth) == "exchanging" && !await auth.AcceptAsync(first), "concurrent_duplicate");
        hold.SetResult(TestGrant()); hold = null;
        Check(await one && Phase(auth) == "signedIn" && exchanges == 1 && meCalls == 1, "me_success");
        Check(!await auth.AcceptAsync(first), "consumed");
        await auth.LogoutAsync();
        Check(revocations == 1 && Phase(auth) == "signedOut", "logout");
        auth.Login();
        Check(!await auth.AcceptAsync(first), "old_attempt");
        ms += 300001;
        Check(!await auth.AcceptAsync(Link()) && Phase(auth) == "failed", "expired");
        auth.Login(); denyMe = true;
        Check(!await auth.AcceptAsync(Link()) && Phase(auth) == "failed" && revocations == 2, "reject_and_revoke");
        denyMe = false;
        auth.Login(); hold = new TaskCompletionSource<Grant>();
        var late = auth.AcceptAsync(Link());
        await auth.LogoutAsync();
        auth.Login();
        hold.SetResult(TestGrant()); hold = null;
        Check(!await late && Phase(auth) == "waiting" && revocations == 3, "ignore_late_token");
        Check(await auth.AcceptAsync(Link()), "new_attempt");
        ms += 60001; auth.Tick();
        Check(Phase(auth) == "signedOut", "session_expired");
        auth.Login();
        Check(await auth.AcceptAsync(Link()), "login_again");
        failRevoke = true;
        await auth.LogoutAsync();
        Check(Phase(auth) == "signedOut" && auth.Snapshot().Contains("revoke_unconfirmed"), "unconfirmed_logout");
        Check(!await auth.CloseAsync(1000), "do_not_erase_previous_revoke_failure");
        failRevoke = false;
        var shutdown = Flow();
        shutdown.Login();
        int baseline = revocations;
        hold = new TaskCompletionSource<Grant>();
        var delayed = shutdown.AcceptAsync(Link());
        var drain = shutdown.CloseAsync(2000);
        Check(!drain.IsCompleted && Phase(shutdown) == "signedOut", "drain_waits_for_exchange");
        int opened = launches;
        shutdown.Login();
        Check(launches == opened && !await shutdown.AcceptAsync(Link()), "no_login_when_closing");
        hold.SetResult(TestGrant()); hold = null;
        Check(!await delayed && await drain && revocations == baseline + 1, "late_grant_revoked");
        Check(Object.ReferenceEquals(drain, shutdown.CloseAsync(2000)), "single_close");
        var mePending = Flow();
        mePending.Login();
        holdMe = new TaskCompletionSource<Person>();
        var loading = mePending.AcceptAsync(Link());
        var exit = mePending.CloseAsync(2000);
        Check(!exit.IsCompleted && Phase(mePending) == "signedOut" && revocations == baseline + 2,
            "revoke_immediately_while_draining_me");
        holdMe.SetResult(new Person {id="test-b", displayName="Demo B"}); holdMe = null;
        Check(!await loading && await exit && revocations == baseline + 2, "do_not_publish_late_me");
        var timeout = Flow();
        timeout.Login();
        hold = new TaskCompletionSource<Grant>();
        var abandoned = timeout.AcceptAsync(Link());
        Check(!await timeout.CloseAsync(50), "shutdown_timeout_unconfirmed");
        hold.SetResult(TestGrant()); hold = null;
        Check(!await abandoned && Phase(timeout) == "signedOut", "no_revival_after_timeout");
        await CheckFailures();
        await CheckGrantLimit();
        await CheckRevocationWait();
        await CheckOverlappingRevocations();
        await CheckRefresh();
        await CheckPendingIdentity();
        await CheckLateReplies();
        await CheckBusinessCalls();
        Check(publicSnapshots && snapshots > 0, "monotonic_public_snapshots_without_secrets");
        Console.WriteLine("Synthetic auth checks passed: " + checkedCount + ", snapshots inspected: " + snapshots);
    }
    static void Main() { new AuthCheck().Run().GetAwaiter().GetResult(); }
}
