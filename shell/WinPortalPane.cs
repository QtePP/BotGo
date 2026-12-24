using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PaymentGo
{
    // One UI-thread-owned native view, one in-memory document. Hiding keeps the DOM alive.
    // The host supplies an isolated environment after ReviewPage.CheckOverrides().
    internal sealed class WinPortalPane : IDisposable
    {
        private const string Origin = "https://portal.example.invalid";
        private readonly Form owner;
        private readonly CoreWebView2Environment environment;
        private readonly WebView2 view;
        private readonly string address, instanceId, issueId, pipelineId, repository, startedAt, status;
        private readonly TaskCompletionSource<bool> loaded =
            new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        private bool initializing, requested, served, ready, failed, disposed, capturing;
        private ulong navigationId;
        private string marker;

        internal WinPortalPane(Form owner, CoreWebView2Environment environment, string instanceId, string issueId)
        {
            if (owner == null || environment == null || !owner.IsHandleCreated || owner.InvokeRequired)
                throw new InvalidOperationException("Portal owner unavailable.");
            if (String.IsNullOrEmpty(instanceId) || instanceId.Length > 128 ||
                !Regex.IsMatch(issueId ?? "", @"\APG-[0-9]{1,9}\z"))
                throw new ArgumentException("Invalid portal identity.");
            this.owner = owner;
            this.environment = environment;
            this.instanceId = instanceId;
            this.issueId = issueId;
            // Mirror the latest visible run in runtime/rehearsal/pipeline.mjs, including non-success outcomes.
            switch (issueId)
            {
                case "PG-251":
                    repository = "game-card"; pipelineId = "DEMO-25102"; startedAt = "09:10"; status = "success";
                    break;
                case "PG-252":
                    repository = "transit-service"; pipelineId = "DEMO-25202"; startedAt = "09:20"; status = "failed";
                    break;
                case "PG-253":
                    repository = "event-tracker"; pipelineId = "DEMO-25302"; startedAt = "09:30"; status = "running";
                    break;
                default: throw new ArgumentException("Unknown portal sample.");
            }
            address = Origin + "/demo-project/issues/" + issueId + "/pipeline";
            view = new WebView2 { Visible = false, TabStop = false, Bounds = owner.ClientRectangle };
            owner.Controls.Add(view);
        }

        internal Rectangle Bounds { get { return view.Bounds; } }
        internal bool Visible { get { return !view.IsDisposed && view.Visible; } }
        internal bool Focused { get { return !view.IsDisposed && (view.ContainsFocus || view.Focused); } }
        internal bool Healthy { get { return ready && !failed && !disposed && !view.IsDisposed; } }
        internal long Navigation { get; private set; }
        internal event Action InvalidatedOnce;

        // Never re-navigate a retained view. Any failed initialization requires disposal.
        internal async Task InitializeAsync()
        {
            if (initializing || disposed) throw new InvalidOperationException("Portal already initialized or closed.");
            initializing = true;
            try
            {
                // A hidden child may not have received CreateControl from its parent.
                if (view.Handle == IntPtr.Zero) throw new InvalidOperationException("No portal handle.");
                var options = environment.CreateCoreWebView2ControllerOptions();
                options.ProfileName = "Portal" + Guid.NewGuid().ToString("N");
                options.IsInPrivateModeEnabled = true;
                await WithinDeadline(view.EnsureCoreWebView2Async(environment, options));
                var core = view.CoreWebView2;
                if (!core.Profile.IsInPrivateModeEnabled) throw new InvalidOperationException("Private profile unavailable.");
                view.AllowExternalDrop = false;
                if (Program.Checking && Program.ZoomFactor > 0) view.ZoomFactor = Program.ZoomFactor;
                Configure(core);
                core.Navigate(address);
                await WithinDeadline(loaded.Task);
                if (!ready) throw new InvalidOperationException("Portal document unavailable.");
                await SnapshotAsync();
            }
            catch
            {
                Invalidate();
                throw;
            }
        }

        private async Task WithinDeadline(Task work)
        {
            if (await Task.WhenAny(work, Task.Delay(15000)) != work)
                throw new TimeoutException("Portal did not respond.");
            await work;
            if (disposed || view.IsDisposed) throw new ObjectDisposedException(nameof(WinPortalPane));
        }

        private void Invalidate()
        {
            if (failed) return;
            Navigation++;
            failed = true;
            loaded.TrySetResult(false);
            Hide();
            if (!disposed && ready) InvalidatedOnce?.Invoke();
        }

        private void Configure(CoreWebView2 core)
        {
            var settings = core.Settings;
            settings.AreHostObjectsAllowed = false;
            settings.IsWebMessageEnabled = false;
            settings.AreDevToolsEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreDefaultScriptDialogsEnabled = false;
            settings.AreBrowserAcceleratorKeysEnabled = false;
            settings.IsGeneralAutofillEnabled = false;
            settings.IsPasswordAutosaveEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsBuiltInErrorPageEnabled = false;
            core.ProcessFailed += (s, e) => Invalidate();
            core.PermissionRequested += (s, e) => { e.State = CoreWebView2PermissionState.Deny; };
            core.BasicAuthenticationRequested += (s, e) => { e.Cancel = true; };
            core.ClientCertificateRequested += (s, e) => { e.Cancel = true; e.Handled = true; };
            core.DownloadStarting += (s, e) => { e.Cancel = true; e.Handled = true; };
            core.NewWindowRequested += (s, e) => { e.Handled = true; Invalidate(); };
            core.LaunchingExternalUriScheme += (s, e) => { e.Cancel = true; Invalidate(); };
            core.FrameNavigationStarting += (s, e) => { e.Cancel = true; Invalidate(); };
            core.NavigationStarting += (s, e) =>
            {
                if (disposed || failed || requested || e.IsRedirected || e.Uri != address)
                {
                    e.Cancel = true;
                    Invalidate();
                    return;
                }
                requested = true;
                navigationId = e.NavigationId;
                Navigation++;
            };
            core.SourceChanged += (s, e) =>
            {
                if (!disposed && requested && core.Source != address) Invalidate();
            };
            core.NavigationCompleted += (s, e) =>
            {
                if (disposed || failed) return;
                if (!requested || !served || ready || navigationId != e.NavigationId ||
                    !e.IsSuccess || e.HttpStatusCode != 200 || core.Source != address)
                {
                    Invalidate();
                    return;
                }
                ready = true;
                loaded.TrySetResult(true);
            };

            var nonce = Guid.NewGuid().ToString("N");
            var bytes = Encoding.UTF8.GetBytes(RenderDocument(nonce));
            string headers = "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n" +
                "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\nX-DNS-Prefetch-Control: off\r\n" +
                "Content-Security-Policy: default-src 'none'; connect-src 'none'; frame-ancestors 'none'; " +
                "base-uri 'none'; form-action 'none'; script-src 'nonce-" + nonce +
                "'; style-src 'nonce-" + nonce + "'\r\n";
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All,
                CoreWebView2WebResourceRequestSourceKinds.All);
            core.WebResourceRequested += (s, e) =>
            {
                if (!disposed && !failed && requested && !served && e.Request.Uri == address &&
                    e.ResourceContext == CoreWebView2WebResourceContext.Document && e.Request.Method == "GET")
                {
                    e.Response = environment.CreateWebResourceResponse(new MemoryStream(bytes, false), 200, "OK", headers);
                    served = true;
                    return;
                }
                e.Response = environment.CreateWebResourceResponse(null, 403, "Forbidden", "Cache-Control: no-store\r\n");
            };
        }

        private string RenderDocument(string nonce)
        {
            bool success = status == "success", error = status == "failed";
            return Document.Replace("@nonce", nonce).Replace("@issue", issueId)
                .Replace("@pipeline", pipelineId).Replace("@repository", repository)
                .Replace("@startedAt", startedAt).Replace("@evidence", "EVID-" + pipelineId.Substring(5))
                .Replace("@status", status)
                .Replace("@result", success ? "✓ 运行成功" : error ? "重试用例未通过" : "正在运行")
                .Replace("@progress", success ? "4 / 4 阶段通过" : error ? "测试未通过 · 已停止" : "2 / 4 阶段通过 · 测试中")
                .Replace("@testTime", success ? "65 秒" : error ? "失败" : "进行中")
                .Replace("@testEnd", success || error ? "02:06" : "进行中")
                .Replace("@tests", success ? "18 项合成检查通过，覆盖主流程、重试及异常恢复。" :
                    error ? "重试用例未通过。17 项通过，1 项失败。" : "正在核对合成事件上报顺序，尚无最终结果。")
                .Replace("@archiveTime", success ? "12 秒" : error ? "已跳过" : "等待中")
                .Replace("@archiveSpan", success ? "02:06 → 02:18" : "—")
                .Replace("@archive", success ? "已生成演示摘要。未提交到真实平台。" :
                    error ? "回归测试失败，本次未执行归档。" : "等待回归测试完成。")
                .Replace("@instance", WebUtility.HtmlEncode(instanceId));
        }

        internal void ShowAt(Rectangle bounds)
        {
            if (!Healthy || bounds.Width <= 0 || bounds.Height <= 0 || !owner.ClientRectangle.Contains(bounds))
            {
                Hide();
                throw new InvalidOperationException("Portal unavailable or outside client area.");
            }
            view.Bounds = bounds;
            view.BringToFront();
            view.Visible = true;
        }

        internal void Hide()
        {
            if (view.IsDisposed) return;
            bool release = Focused || owner.ActiveControl == view;
            view.Visible = false;
            if (release && !owner.IsDisposed && (Focused || owner.ActiveControl == view)) owner.ActiveControl = null;
        }

        // Always compare the current document and navigation epoch on both sides of the async read.
        private async Task<string> EvaluateAsync(string script)
        {
            try
            {
                if (!Healthy || view.CoreWebView2.Source != address) throw new InvalidOperationException("Portal not ready.");
                long epoch = Navigation;
                var work = view.CoreWebView2.ExecuteScriptAsync(script);
                await WithinDeadline(work);
                if (!Healthy || epoch != Navigation || view.CoreWebView2.Source != address)
                    throw new InvalidOperationException("Portal navigation changed.");
                return await work;
            }
            catch
            {
                Invalidate();
                throw;
            }
        }

        // Only fixed metadata leaves the view. The caller must refuse business reads when editing is true.
        internal async Task<Dictionary<string, object>> SnapshotAsync()
        {
            var raw = await EvaluateAsync(@"(() => {
                const run = document.getElementById('run'), note = document.getElementById('note');
                if (window.top !== window || document.readyState !== 'complete' || !run || !note) return null;
                const d = run.dataset;
                return {issueId:d.issue, project:d.project, origin:location.origin, instanceId:d.instance,
                    editing:document.activeElement === note || note.dataset.dirty === '1',
                    scrollY:Math.round(window.scrollY), marker:d.marker, pipelineId:d.pipeline, status:d.status};
            })()");
            var data = new JavaScriptSerializer().DeserializeObject(raw) as Dictionary<string, object>;
            object key, scroll, editing;
            if (data == null || data.Count != 9 || !data.TryGetValue("marker", out key) ||
                !Regex.IsMatch(key as string ?? "", @"\A[0-9a-f]{32}\z") || (marker != null && marker != (string)key) ||
                !data.TryGetValue("scrollY", out scroll) || !(scroll is int) || (int)scroll < 0 ||
                !data.TryGetValue("editing", out editing) || !(editing is bool) ||
                !issueId.Equals(data["issueId"]) || !instanceId.Equals(data["instanceId"]) ||
                !Origin.Equals(data["origin"]) || !"demo-project".Equals(data["project"]) ||
                !pipelineId.Equals(data["pipelineId"]) || !status.Equals(data["status"]))
            {
                Invalidate();
                throw new InvalidDataException("Portal object changed.");
            }
            marker = (string)key;
            return data;
        }

        // Visible synthetic checks only. Refuse editing before and after, and hide the entire input while rendering.
        internal async Task<byte[]> CaptureAsync()
        {
            if (!Program.Checking || !Visible || capturing)
                throw new InvalidOperationException("Portal capture unavailable.");
            capturing = true;
            bool mask = false;
            try
            {
                if ((bool)(await SnapshotAsync())["editing"]) throw new InvalidOperationException("Portal is being edited.");
                mask = true;
                var masked = await EvaluateAsync(@"(() => {
                    const run = document.getElementById('run'), note = document.getElementById('note');
                    run.dataset.mask = '1';
                    return getComputedStyle(note).visibility === 'hidden';
                })()");
                if (masked != "true" || !Visible) throw new InvalidOperationException("Portal capture refused.");
                await Task.Delay(100);
                if (!Healthy || !Visible) throw new InvalidOperationException("Portal no longer visible.");
                using (var png = new MemoryStream())
                {
                    await WithinDeadline(view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, png));
                    if (!Visible || (bool)(await SnapshotAsync())["editing"] || png.Length < 8)
                        throw new InvalidOperationException("Portal changed during capture.");
                    return png.ToArray();
                }
            }
            finally
            {
                try
                {
                    if (mask && Healthy) await EvaluateAsync("delete document.getElementById('run').dataset.mask");
                }
                finally { capturing = false; }
            }
        }

        // Test-only fixed operations. No caller-supplied source code, URLs, or form contents.
        internal async Task ProbeAsync(string operation)
        {
            if (!Program.Checking) throw new InvalidOperationException("Portal probes disabled.");
            string script;
            switch (operation)
            {
                case "scroll":
                    script = "window.scrollTo(0, 320); return window.scrollY > 0;";
                    break;
                case "edit":
                    script = "note.focus({preventScroll:true}); note.value='DEMO'; note.dispatchEvent(new Event('input')); return note.dataset.dirty==='1';";
                    break;
                case "reset":
                    script = "document.getElementById('clear').click(); note.blur(); return note.dataset.dirty==='0';";
                    break;
                case "focus":
                    if (Visible) view.Focus();
                    script = "run.focus({preventScroll:true}); return document.activeElement===run;";
                    break;
                case "navigate":
                    // Same-origin SPA change. It must retire the old object even without a fresh HTTP navigation.
                    script = "run.dataset.issue = run.dataset.issue==='PG-0'?'PG-1':'PG-0'; document.getElementById('issue').textContent=run.dataset.issue; return true;";
                    break;
                default:
                    throw new ArgumentException("Unknown portal probe.");
            }
            string result = await EvaluateAsync("(() => {const run=document.getElementById('run'),note=document.getElementById('note');" + script + "})()");
            if (result != "true") throw new InvalidOperationException("Portal probe failed.");
            if (operation != "navigate")
            {
                await SnapshotAsync();
                return;
            }
            // Exercise the production object check, without marking the test change as a failure by hand.
            long previous = Navigation;
            try { await SnapshotAsync(); }
            catch (InvalidDataException) when (!Healthy && Navigation != previous) { return; }
            throw new InvalidOperationException("Portal accepted a different issue.");
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            Invalidate();
            view.Dispose();
        }

        private const string Document = @"<!doctype html>
<html lang='zh-CN'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>
<title>演示流水线 · @issue</title>
<style nonce='@nonce'>
*{box-sizing:border-box}body{margin:0;background:#f6f8fc;color:#1a304b;font:14px/1.6 'Segoe UI','Microsoft YaHei UI',sans-serif}
main{max-width:1060px;margin:auto;padding:24px clamp(16px,4vw,48px) 48px;min-height:calc(100vh + 430px);outline:none}
header,section{margin-bottom:18px}nav,.line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
nav{color:#526886;font-size:13px;border-bottom:1px solid #dce4f0;padding-bottom:14px}nav b{color:#2454a7}
h1{margin:18px 0 2px;font-size:24px;letter-spacing:.02em}h2{margin:0;font-size:16px}p{margin:4px 0;color:#566b85}
em{color:#04785d;background:#e2f6ef;font-size:13px;font-style:normal;border-radius:20px;padding:4px 12px;font-weight:600}
section{padding:18px 22px;border-radius:13px;border:1px solid #dae3ef;background:white;box-shadow:0 2px 5px #13345305}
ol{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:0;margin:20px 0 0;list-style:none}
li{position:relative;display:grid;gap:5px;text-align:center}li:before{content:'✓';color:white;background:#088365;z-index:1;border-radius:50%;line-height:26px;width:26px;margin:auto}
li:not(:last-child):after{content:'';background:#a8dacb;height:2px;width:100%;left:50%;top:12px;position:absolute}
main[data-status=failed] em{background:#fff0e9;color:#ad4020}main[data-status=failed] li:nth-child(3):before{content:'×';background:#c24c2b}
main[data-status=running] em{background:#e7f1ff;color:#205eb0}main[data-status=running] li:nth-child(3):before{content:'…';background:#2669c1}
main:not([data-status=success]) li:last-child:before{content:'–';background:#dce5f0;color:#647d9a}
main:not([data-status=success]) li:nth-child(3):after{background:#dce5f0}
small{font-size:12px;color:#59708e}button{font:inherit;color:#2454a7;background:white;padding:4px 12px;border:1px solid #d5dfec;border-radius:7px;cursor:pointer}
button:hover{background:#f0f5fc}textarea{background:#fafbfd;width:100%;resize:vertical;min-height:84px;margin:12px 0 4px;color:inherit;border-radius:8px;border:1px solid #c5d2e3;font:inherit;padding:10px}
textarea:focus,button:focus-visible{outline:2px solid #2960b4;outline-offset:2px}
main[data-mask] textarea{visibility:hidden}main[data-mask] .notes{position:relative}
main[data-mask] .notes:after{content:'备注区域已隐藏';position:absolute;left:22px;top:76px;color:#647d9a}
article{padding:16px 0;border-top:1px solid #e4eaf3;margin-top:12px}article:last-child{padding-bottom:2px}
code{font:13px Consolas,monospace;color:#33517d}strong{font-weight:600}footer{text-align:center;color:#59708e}
@media(max-width:570px){h1{font-size:19px}section{padding:14px}li{font-size:12px}}
</style></head>
<body><main id='run' tabindex='-1' data-project='demo-project' data-issue='@issue' data-instance='@instance' data-pipeline='@pipeline' data-status='@status'>
<header>
<nav><span><b>demo-project</b>　/　@repository　/　<span id='issue'>@issue</span></span><span>离线演示 · 合成数据</span></nav>
<div class='line'><h1>集成流水线 · @pipeline</h1><em>@result</em></div>
<p class='line'><span>分支　<code>feature/@issue</code></span><span>2026-12-23 @startedAt UTC</span><code>@evidence</code></p>
</header>
<section><div class='line'><h2>运行进度</h2><small>@progress</small></div>
<ol><li>检查<small>12 秒</small></li><li>构建<small>49 秒</small></li><li>测试<small>@testTime</small></li><li>归档<small>@archiveTime</small></li></ol></section>
<section class='notes'><div class='line'><h2><label for='note'>临时备注</label></h2><button id='clear' type='button'>清空备注</button></div>
<textarea id='note' data-dirty='0' autocomplete='off' spellcheck='false' maxlength='1000' placeholder='可输入演示文字，再切换标签查看保留效果。请勿输入真实信息。'></textarea>
<small id='hint' aria-live='polite'>仅保留在当前页面，关闭标签后清除。</small></section>
<section><h2>阶段记录</h2>
<article><div class='line'><strong>01　源代码检查</strong><code>00:00 → 00:12</code></div><p>检查分支与需求编号的一致性，静态规则通过。</p></article>
<article><div class='line'><strong>02　编译与构建</strong><code>00:12 → 01:01</code></div><p>生成端侧演示包与服务端演示包。</p></article>
<article><div class='line'><strong>03　回归测试</strong><code>01:01 → @testEnd</code></div><p>@tests</p></article>
<article><div class='line'><strong>04　归档结果</strong><code>@archiveSpan</code></div><p>@archive</p></article>
</section><footer>@issue · @pipeline</footer></main>
<script nonce='@nonce'>
(() => {
    const run = document.getElementById('run'), note = document.getElementById('note'), hint = document.getElementById('hint');
    run.dataset.marker = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    const idle = hint.textContent;
    note.addEventListener('input', () => {
        note.dataset.dirty = '1';
        hint.textContent = '已编辑，暂停助手读取。清空备注后可继续。';
    });
    document.getElementById('clear').addEventListener('click', () => {
        note.value = '';
        note.dataset.dirty = '0';
        hint.textContent = idle;
    });
})();
</script></body></html>";
    }
}
