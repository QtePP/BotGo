using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Map = System.Collections.Generic.Dictionary<string, object>;

namespace PaymentGo
{
    // One registry per window. The main slots lease rectangles, never WebView2 objects.
    // This build has a single isolated reviewer. A real identity provider must call
    // ChangeScope on the UI thread before publishing an account or workspace change.
    internal sealed class WinPortalOwner : IDisposable
    {
        private const string Protocol = "paymentgo.native.v1";
        private const string Project = "demo-project";
        private const string Origin = "https://portal.example.invalid";
        private const string Reviewer = "local-owner", Workspace = "local-workbench";
        private readonly Form window;
        private readonly CoreWebView2 main;
        private readonly CoreWebView2Environment environment;
        private readonly ReviewPage page;
        private readonly RuntimeJob job;
        private readonly List<Tab> tabs = new List<Tab>();
        private readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 8192, RecursionLimit = 8 };
        private string owner = Reviewer, workspace = Workspace, scope = Key();
        private string selected, lease;
        private Tab visible;
        private bool disposed;
        private int created, destroyed, reads, queued, stale, bindings, releases;
        private string lastRequest, lastSession, lastInstance, lastOutcome;
        private TaskCompletionSource<bool> gate;
        private bool waiting, lastPinned;
        private readonly Queue<string> history = new Queue<string>();

        private sealed class Tab
        {
            public string Issue, Id, Instance, Scope, Owner, Workspace;
            public WinPortalPane Pane;
            public bool Human, Opening;
            public int Access;
        }

        internal WinPortalOwner(Form window, CoreWebView2 main, CoreWebView2Environment env, ReviewPage page, RuntimeJob job)
        {
            this.window = window;
            this.main = main;
            environment = env;
            this.page = page;
            this.job = job;
            main.WebMessageReceived += OnMessage;
            main.ContentLoading += OnDocument;
            job.PortalRequested += ReceiveRead;
        }

        private static string Key() { return Guid.NewGuid().ToString("N"); }
        private static string Text(Map m, string name)
        {
            object value;
            return m.TryGetValue(name, out value) ? value as string : null;
        }
        private static int Pixel(Map m, string name)
        {
            object value;
            return m.TryGetValue(name, out value) && value is int ? (int)value : -1;
        }
        private static bool Issue(string value) { return Regex.IsMatch(value ?? "", @"\APG-[1-9][0-9]{0,8}\z"); }
        private static bool Id(string value) { return Regex.IsMatch(value ?? "", @"\A[a-f0-9]{32}\z"); }
        private bool Eligible { get { return !disposed && owner == Reviewer && workspace == Workspace; } }
        private static Map Fail(string code) { return new Map { ["ok"] = false, ["code"] = code }; }
        private static Map Ok() { return new Map { ["ok"] = true }; }

        private void Record(string kind, Tab tab)
        {
            if (!Program.Checking) return;
            if (history.Count >= 48) history.Dequeue();
            history.Enqueue(kind + " " + tab.Issue + " " + tab.Instance.Substring(0, 12));
        }

        private bool Owns(Tab tab)
        {
            return tab != null && Eligible && tab.Owner == owner && tab.Workspace == workspace &&
                tab.Scope == scope && tabs.Contains(tab);
        }

        private Tab Resolve(Map m)
        {
            var tab = tabs.Find(x => x.Id == Text(m, "tabId") && x.Instance == Text(m, "instanceId"));
            return Owns(tab) ? tab : null;
        }

        private void OnDocument(object sender, CoreWebView2ContentLoadingEventArgs e)
        {
            // A real top-level reload loses trust and all outstanding leases.
            // Switching panels inside DSH does not navigate this document.
            ChangeScope(owner, workspace);
        }

        internal void ChangeScope(string identity, string root)
        {
            Volatile.Write(ref scope, Key());
            owner = identity;
            workspace = root;
            foreach (var tab in tabs.ToArray()) Close(tab);
            gate?.TrySetResult(false);
            gate = null;
        }

        private void Unbind()
        {
            var tab = visible;
            visible = null;
            lease = null;
            if (tab == null) return;
            releases++;
            tab.Pane.Hide();
            Record("HIDE", tab);
        }

        private void InvalidateView(Tab tab)
        {
            if (!Owns(tab)) return;
            if (visible == tab) Unbind();
            Record("INVALID", tab);
            try
            {
                if (page.IsHome(main.Source))
                    main.PostWebMessageAsJson(json.Serialize(new {
                        channel = Protocol, invalidated = tab.Instance, scope = tab.Scope
                    }));
            }
            catch (InvalidOperationException) { /* A closed main view needs no notification. */ }
            catch (System.Runtime.InteropServices.COMException) { /* Renderer already gone. */ }
        }

        private void Close(Tab tab)
        {
            if (!tabs.Remove(tab)) return;
            tab.Access++;
            if (visible == tab) Unbind();
            if (selected == tab.Id) selected = tabs.LastOrDefault()?.Id;
            Record("DESTROY", tab);
            tab.Pane.Dispose();
            destroyed++;
        }

        private Map State()
        {
            return new Map {
                ["ok"] = true, ["scope"] = scope, ["selected"] = selected,
                ["tabs"] = tabs.Where(Owns).Select(t => new {
                    tabId = t.Id, instanceId = t.Instance, issueId = t.Issue,
                    human = t.Human, opening = t.Opening, healthy = t.Pane.Healthy
                }).ToArray()
            };
        }

        private async Task<Map> Open(string issue, bool second)
        {
            if (!Eligible || (issue != "PG-251" && issue != "PG-252" && issue != "PG-253"))
                return Fail("SCOPE_MISMATCH");
            var existing = tabs.Find(t => t.Issue == issue && Owns(t));
            if (existing != null && !second)
            {
                selected = existing.Id;
                return State();
            }
            if (tabs.Count >= 6) return Fail("TAB_LIMIT");
            var tab = new Tab {
                Id = Key(), Instance = Key(), Scope = scope, Issue = issue,
                Owner = owner, Workspace = workspace, Opening = true
            };
            tab.Pane = new WinPortalPane(window, environment, tab.Instance, issue);
            tab.Pane.InvalidatedOnce += () => InvalidateView(tab);
            tabs.Add(tab);
            created++;
            selected = tab.Id;
            Record("CREATE", tab);
            try { await tab.Pane.InitializeAsync(); }
            catch (Exception)
            {
                if (tabs.Contains(tab)) Close(tab);
                return Fail("NOT_READY");
            }
            if (!Owns(tab)) return Fail("CLOSED");
            tab.Opening = false;
            Record("READY", tab);
            return State();
        }

        // An old cleanup or delayed observer can neither hide a fresh view nor resurrect a closed one.
        private Map Layout(Map m, Tab tab, string action)
        {
            if (tab == null || visible != tab || lease == null || Text(m, "lease") != lease)
            {
                stale++;
                return Fail("STALE");
            }
            if (action == "release") { Unbind(); return Ok(); }
            if (action == "conceal") { tab.Pane.Hide(); return Ok(); }
            int x = Pixel(m, "x"), y = Pixel(m, "y"), width = Pixel(m, "width"), height = Pixel(m, "height");
            if (!tab.Pane.Healthy) { Unbind(); return Fail("NOT_READY"); }
            if (x < 0 || y < 0 || width < 96 || height < 48 ||
                width > window.ClientSize.Width - x || height > window.ClientSize.Height - y)
            {
                tab.Pane.Hide();
                return Fail("BOUNDS");
            }
            tab.Pane.ShowAt(new Rectangle(x, y, width, height));
            return Ok();
        }

        // Web commands only come from the authenticated main window, never from a child page.
        private async void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (disposed || !page.IsHome(e.Source) || !page.IsHome(main.Source)) return;
            string id = null;
            Map result;
            try
            {
                var raw = e.WebMessageAsJson;
                if (raw.Length > 2048) return;
                var m = json.DeserializeObject(raw) as Map;
                if (m == null || Text(m, "channel") != Protocol || !Id(id = Text(m, "id"))) return;
                result = await Command(m);
            }
            catch (Exception) { result = Fail("UNAVAILABLE"); }
            if (disposed || !Id(id)) return;
            result["channel"] = Protocol;
            result["id"] = id;
            try
            {
                if (page.IsHome(main.Source)) main.PostWebMessageAsJson(json.Serialize(result));
            }
            catch (Exception) { /* Document closed or crashed. No retries against another document. */ }
        }

        private async Task<Map> Command(Map m)
        {
            string action = Text(m, "action");
            if (action == "list") return State();
            if (Program.Checking && action == "probe") return await Probe(m);
            if (!Eligible || Text(m, "scope") != scope) return Fail("SCOPE_MISMATCH");
            var tab = Resolve(m);
            switch (action)
            {
                case "open": return await Open(Text(m, "issueId"), false);
                case "select":
                    if (tab == null) return Fail("CLOSED");
                    if (visible != tab) Unbind();
                    selected = tab.Id;
                    return State();
                case "bind":
                    if (tab == null || tab.Id != selected) return Fail("STALE");
                    if (!tab.Pane.Healthy) return Fail("NOT_READY");
                    Unbind();
                    visible = tab;
                    lease = Key();
                    bindings++;
                    Record("BIND", tab);
                    return new Map { ["ok"] = true, ["lease"] = lease };
                case "layout": case "release": case "conceal": return Layout(m, tab, action);
                case "close":
                    if (tab == null) return Fail("CLOSED");
                    Close(tab);
                    return State();
                case "take": case "return":
                    if (tab == null) return Fail("CLOSED");
                    tab.Human = action == "take";
                    tab.Access++;
                    Record(tab.Human ? "TAKE" : "RETURN", tab);
                    return State();
                case "find-visible": case "find-retained":
                    if (Text(m, "origin") != Origin || Text(m, "project") != Project ||
                        Text(m, "owner") != owner || Text(m, "workspace") != workspace ||
                        !Issue(Text(m, "issueId"))) return Fail("SCOPE_MISMATCH");
                    return await Read(Text(m, "issueId"), action == "find-visible", false);
                default: return Fail("UNAVAILABLE");
            }
        }

        // The Node pipe has no command dispatcher. Even a malformed read cannot drive a user tab.
        private void ReceiveRead(string line)
        {
            if (Interlocked.Increment(ref queued) > 8) { Interlocked.Decrement(ref queued); return; }
            string receivedScope = Volatile.Read(ref scope);
            try { window.BeginInvoke(new Action(() => RunRequest(line, receivedScope))); }
            catch (InvalidOperationException) { Interlocked.Decrement(ref queued); }
        }

        private async void RunRequest(string line, string receivedScope)
        {
            try
            {
                if (disposed || !page.IsHome(main.Source)) return;
                var m = json.DeserializeObject(line) as Map;
                if (m == null || (m.Count != 5 && (m.Count != 6 || !Id(Text(m, "expectedInstance")))) ||
                    Text(m, "type") != "portal-read" || !Id(Text(m, "id")) ||
                    !Issue(Text(m, "issueId")) || !Regex.IsMatch(Text(m, "session") ?? "", @"\A[a-f0-9]{12}\z") ||
                    !Regex.IsMatch(Text(m, "request") ?? "", @"\A[a-f0-9]{12}\z")) return;
                Map result;
                string expected = Text(m, "expectedInstance");
                try
                {
                    result = receivedScope != scope ? Fail("SCOPE_MISMATCH") :
                        await Read(Text(m, "issueId"), false, true, expected);
                }
                catch (Exception) { result = Fail("UNAVAILABLE"); }
                if (disposed) return;
                if (receivedScope != scope) result = Fail("SCOPE_MISMATCH");
                lastPinned = expected != null;
                result["type"] = "portal-result";
                foreach (string key in new[] { "id", "issueId", "session", "request" }) result[key] = m[key];
                lastRequest = Text(m, "request");
                lastSession = Text(m, "session");
                lastInstance = Text(result, "instanceId");
                lastOutcome = Text(result, "source") ?? Text(result, "code");
                job.ReplyPortal(json.Serialize(result));
            }
            catch (Exception) { /* A malformed or untrusted frame cannot be answered safely. */ }
            finally { Interlocked.Decrement(ref queued); }
        }

        private string Check(Tab tab, int access, long nav)
        {
            if (!Eligible || tab.Scope != scope) return "SCOPE_MISMATCH";
            if (!Owns(tab)) return "CLOSED";
            if (tab.Human || tab.Access != access) return "HUMAN_CONTROL";
            if (!tab.Pane.Healthy || tab.Pane.Navigation != nav) return "NAV_CHANGED";
            return tabs.Count(t => t.Issue == tab.Issue && Owns(t)) == 1 ? null : "AMBIGUOUS";
        }

        private async Task<Map> Read(string issue, bool onlyVisible, bool fromTool, string expected = null)
        {
            if (!Eligible) return Fail("SCOPE_MISMATCH");
            var matches = tabs.Where(t => Owns(t) && t.Issue == issue && (!onlyVisible || t.Pane.Visible)).ToArray();
            if (expected != null && !matches.Any(t => t.Instance == expected)) return Fail("CLOSED");
            if (matches.Length == 0) return Fail("NO_TAB");
            if (matches.Length != 1) return Fail("AMBIGUOUS");
            Tab tab = matches[0];
            if (tab.Opening) return Fail("NOT_READY");
            int access = tab.Access;
            long nav = tab.Pane.Navigation;
            string error = Check(tab, access, nav);
            if (error != null) return Fail(error);
            if (fromTool) reads++;
            try
            {
                var first = await tab.Pane.SnapshotAsync();
                if ((bool)first["editing"]) return Fail("EDITING");
                if (Program.Checking && fromTool && gate != null)
                {
                    waiting = true;
                    var signal = gate.Task;
                    var ready = await Task.WhenAny(signal, Task.Delay(6500));
                    waiting = false;
                    if (ready != signal) return Fail("TIMEOUT");
                }
                error = Check(tab, access, nav);
                if (error != null) return Fail(error);
                var last = await tab.Pane.SnapshotAsync();
                error = Check(tab, access, nav);
                if (error != null) return Fail(error);
                if (onlyVisible && !tab.Pane.Visible) return Fail("NO_TAB");
                if ((bool)last["editing"]) return Fail("EDITING");
                foreach (string key in new[] { "issueId", "project", "origin", "instanceId", "marker", "pipelineId", "status" })
                    if (!Equals(first[key], last[key])) return Fail("NAV_CHANGED");
                if (!issue.Equals(last["issueId"]) || !Project.Equals(last["project"]) ||
                    !Origin.Equals(last["origin"]) || !tab.Instance.Equals(last["instanceId"])) return Fail("SCOPE_MISMATCH");
                var result = Ok();
                result["source"] = tab.Pane.Visible ? "active" : "retained";
                foreach (string key in new[] { "issueId", "project", "instanceId", "marker", "pipelineId", "status" })
                    result[key] = last[key];
                Record(fromTool ? "READ" : "LOOKUP", tab);
                return result;
            }
            catch (Exception) { return Fail(Check(tab, access, nav) ?? "UNAVAILABLE"); }
        }

        // Self-test actions are absent in normal launches. They operate only on the fixed fixture,
        // never on a general browsing target or an arbitrary script supplied by a page.
        private async Task<Map> Probe(Map m)
        {
            string op = Text(m, "op");
            var tab = Resolve(m);
            switch (op)
            {
                case "other": ChangeScope("other-reviewer", "other-workspace"); return State();
                case "restore": ChangeScope(Reviewer, Workspace); return State();
                case "hold":
                    if (gate != null) return Fail("UNAVAILABLE");
                    gate = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                    return Ok();
                case "resume":
                    gate?.TrySetResult(true);
                    gate = null;
                    return Ok();
                case "duplicate": return await Open(Text(m, "issueId"), true);
                case "stats":
                    var result = State();
                    result["created"] = created; result["destroyed"] = destroyed; result["reads"] = reads;
                    result["bindings"] = bindings; result["releases"] = releases; result["stale"] = stale;
                    result["waiting"] = waiting; result["visible"] = tabs.Count(t => t.Pane.Visible);
                    result["focused"] = tabs.Count(t => t.Pane.Focused);
                    result["lease"] = lease; result["session"] = lastSession; result["request"] = lastRequest;
                    result["instance"] = lastInstance; result["outcome"] = lastOutcome;
                    result["history"] = history.ToArray(); result["pinned"] = lastPinned;
                    return result;
                case "scroll": case "edit": case "reset": case "navigate": case "focus": case "inspect":
                    if (tab == null) return Fail("CLOSED");
                    if (op != "inspect") await tab.Pane.ProbeAsync(op);
                    if (!tab.Pane.Healthy) return Fail("NAV_CHANGED");
                    var snapshot = await tab.Pane.SnapshotAsync();
                    snapshot["ok"] = true;
                    snapshot["nav"] = tab.Pane.Navigation;
                    return snapshot;
                default: return Fail("UNAVAILABLE");
            }
        }

        // WebView2 CapturePreview on the main page excludes sibling HWNDs.
        internal async Task<byte[]> CompositeAsync(byte[] background)
        {
            var tab = visible;
            if (!Program.Checking || tab == null || !tab.Pane.Visible) return background;
            var bounds = tab.Pane.Bounds;
            byte[] child = await tab.Pane.CaptureAsync();
            if (tab != visible || !tab.Pane.Visible || bounds != tab.Pane.Bounds) throw new InvalidOperationException();
            using (var a = new MemoryStream(background))
            using (var b = new MemoryStream(child))
            using (var canvas = new Bitmap(a))
            using (var layer = new Bitmap(b))
            using (var result = new MemoryStream())
            {
                using (var graphics = Graphics.FromImage(canvas)) graphics.DrawImage(layer, bounds);
                canvas.Save(result, System.Drawing.Imaging.ImageFormat.Png);
                return result.ToArray();
            }
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            job.PortalRequested -= ReceiveRead;
            main.WebMessageReceived -= OnMessage;
            main.ContentLoading -= OnDocument;
            ChangeScope(null, null);
        }
    }
}
